import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit as fbLimit,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { OrderStatus, OrderType, PaymentStatus } from './src/constants/roles';
import type { MenuItem, PublicRestaurant, PublicTableToken } from './src/types/models';
import {
  generateHumanOrderNumber,
  generateOrderAccessToken,
  recalculateAndValidateOrderItems,
  sanitizeOrderText,
  validateCustomerName,
  validateIndianPhone,
  type RequestedOrderItemInput,
} from './src/utils/orderUtils';
import { isValidQrTokenFormat } from './src/utils/tableUtils';
import {
  getRestaurantOperatingStatus,
  normalizeOrderingSettings,
} from './src/services/restaurantStatusService';
import {
  deriveDeterministicOrderId,
  FixedWindowRateLimiter,
  sanitizeErrorForLogs,
} from './src/utils/serverSecurity';
import {
  extractJsonFromAiResponse,
  hasExtractedMenuItems,
} from './src/utils/menuScannerParser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_SCAN_BYTES = 12 * 1024 * 1024; // 12 MB per image
const MAX_SCAN_FILES = 6;
const RESTAURANT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ORDER_FIRESTORE_TIMEOUT_MS = 15000;

interface FirebaseAppletConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

function normalizeServerDatabaseId(value: string | undefined): string | undefined {
  const trimmed = (value || '').trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (
    lower === 'blank' ||
    lower === 'none' ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'default' ||
    lower === '(default)'
  ) {
    return undefined;
  }
  return trimmed;
}

function isPlaceholderServerProjectId(projectId: string | undefined): boolean {
  const trimmed = (projectId || '').trim().toLowerCase();
  return !trimmed || trimmed === 'remixed-project-id' || trimmed.includes('your_');
}

function loadServerFirebaseConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    const projectId = (parsed.projectId || '').trim();
    if (parsed.apiKey && parsed.appId && !isPlaceholderServerProjectId(projectId)) {
      return {
        ...parsed,
        projectId,
        firestoreDatabaseId: normalizeServerDatabaseId(parsed.firestoreDatabaseId),
      };
    }
  } catch {
    // Fall back to environment variables if firebase-applet-config.json is unavailable.
  }

  if (
    process.env.VITE_FIREBASE_API_KEY &&
    process.env.VITE_FIREBASE_PROJECT_ID &&
    process.env.VITE_FIREBASE_APP_ID
  ) {
    return {
      apiKey: process.env.VITE_FIREBASE_API_KEY.trim(),
      authDomain: (process.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
      projectId: process.env.VITE_FIREBASE_PROJECT_ID.trim(),
      storageBucket: (process.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
      messagingSenderId: (process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
      appId: process.env.VITE_FIREBASE_APP_ID.trim(),
      firestoreDatabaseId: normalizeServerDatabaseId(process.env.VITE_FIREBASE_DATABASE_ID),
    };
  }

  return {};
}

const SERVER_FIREBASE_CONFIG = loadServerFirebaseConfig();
const FIREBASE_PROJECT_ID = SERVER_FIREBASE_CONFIG.projectId || '';

let cachedServerFirestore: Firestore | null = null;

function getServerFirestore(): Firestore {
  if (cachedServerFirestore) return cachedServerFirestore;
  if (
    !SERVER_FIREBASE_CONFIG.apiKey ||
    !SERVER_FIREBASE_CONFIG.projectId ||
    !SERVER_FIREBASE_CONFIG.appId
  ) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }

  const appName = 'tableline-order-server';
  const existingApp = getApps().find((a) => a.name === appName);
  const app: FirebaseApp =
    existingApp ||
    initializeApp(
      {
        apiKey: SERVER_FIREBASE_CONFIG.apiKey,
        authDomain: SERVER_FIREBASE_CONFIG.authDomain,
        projectId: SERVER_FIREBASE_CONFIG.projectId,
        storageBucket: SERVER_FIREBASE_CONFIG.storageBucket,
        messagingSenderId: SERVER_FIREBASE_CONFIG.messagingSenderId,
        appId: SERVER_FIREBASE_CONFIG.appId,
      },
      appName
    );

  cachedServerFirestore = SERVER_FIREBASE_CONFIG.firestoreDatabaseId
    ? getFirestore(app, SERVER_FIREBASE_CONFIG.firestoreDatabaseId)
    : getFirestore(app);
  return cachedServerFirestore;
}

function withServerTimeout<T>(promise: Promise<T>, ms: number = ORDER_FIRESTORE_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('FIRESTORE_TIMEOUT'));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

interface IdempotencyEntry {
  status: 'pending' | 'completed';
  expiresAt: number;
  responsePayload?: Record<string, unknown>;
}

const orderIdempotencyCache = new Map<string, IdempotencyEntry>();
const recentOrderNumbersByRestaurant = new Map<string, Set<string>>();

function cleanupIdempotencyCache(): void {
  const now = Date.now();
  for (const [key, entry] of orderIdempotencyCache.entries()) {
    if (entry.expiresAt <= now) {
      orderIdempotencyCache.delete(key);
    }
  }
}

function allocateRestaurantOrderNumber(restaurantId: string): string {
  let used = recentOrderNumbersByRestaurant.get(restaurantId);
  if (!used) {
    used = new Set<string>();
    recentOrderNumbersByRestaurant.set(restaurantId, used);
  }
  if (used.size > 5000) {
    used.clear();
  }
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generateHumanOrderNumber();
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  return `ORD-${Date.now().toString().slice(-6)}`;
}

// -----------------------------------------------------------------------------
// Firebase Auth ID Token Verification (Cryptographic RS256 via Google Public Certs)
// -----------------------------------------------------------------------------
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase public signing certificates.');
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = (await res.json()) as Record<string, string>;
  cachedCertsExpiresAt = now + Math.max(60, maxAgeSeconds) * 1000;
  return cachedCerts;
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase project ID is not configured on the server.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm.');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

  if (payload.aud !== FIREBASE_PROJECT_ID || payload.iss !== expectedIssuer) {
    throw new Error('Token audience or issuer mismatch.');
  }

  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }

  if (!payload.exp || payload.exp <= nowSeconds) {
    throw new Error('Authentication session expired. Please sign in again.');
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Signing certificate not found for token.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigNorm = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigPadded = sigNorm + '='.repeat((4 - (sigNorm.length % 4)) % 4);
  const signatureBuffer = Buffer.from(sigPadded, 'base64');

  const isValid = verifier.verify(cert, signatureBuffer);
  if (!isValid) {
    throw new Error('Invalid authentication token signature.');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: Boolean(payload.email_verified),
  };
}

const PLATFORM_ADMIN_EMAIL = 'harkiratcourse36@gmail.com';
const MENU_SCAN_ALLOWED_ROLES = new Set(['OWNER', 'ADMIN', 'MANAGER']);

/**
 * Authoritatively verifies that the authenticated user is an ACTIVE staff member
 * of `restaurantId` with permission to run AI menu scans, using the caller's own
 * verified Firebase ID token against Firestore REST (respecting Firestore rules).
 */
async function verifyActiveMenuScannerStaff(
  idToken: string,
  user: VerifiedFirebaseUser,
  restaurantId: string
): Promise<{ authorized: boolean; reason?: string }> {
  if (user.emailVerified && user.email?.toLowerCase() === PLATFORM_ADMIN_EMAIL) {
    return { authorized: true };
  }
  if (!FIREBASE_PROJECT_ID) {
    return { authorized: false, reason: 'Firebase project is not configured.' };
  }

  const dbId = SERVER_FIREBASE_CONFIG.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(dbId)}/documents/restaurants/${encodeURIComponent(
    restaurantId
  )}/staff/${encodeURIComponent(user.uid)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      signal: controller.signal,
    });

    if (res.status === 404 || res.status === 403) {
      return {
        authorized: false,
        reason: 'You do not have active staff access to scan menus for this restaurant.',
      };
    }

    if (!res.ok) {
      return {
        authorized: false,
        reason: 'Could not verify your restaurant staff permissions right now.',
      };
    }

    const docData = (await res.json()) as {
      fields?: {
        status?: { stringValue?: string };
        role?: { stringValue?: string };
        customPermissions?: {
          arrayValue?: { values?: Array<{ stringValue?: string }> };
        };
      };
    };

    const status = docData.fields?.status?.stringValue;
    const role = docData.fields?.role?.stringValue || '';
    if (status !== 'ACTIVE') {
      return {
        authorized: false,
        reason: 'Your staff account is inactive for this restaurant.',
      };
    }

    if (MENU_SCAN_ALLOWED_ROLES.has(role)) {
      return { authorized: true };
    }

    if (role === 'STAFF') {
      const perms =
        docData.fields?.customPermissions?.arrayValue?.values
          ?.map((v) => v.stringValue)
          .filter((v): v is string => typeof v === 'string') || [];
      if (perms.includes('edit_menu')) {
        return { authorized: true };
      }
    }

    return {
      authorized: false,
      reason: 'Only restaurant Owners, Admins, Managers, or authorized menu staff can scan menus.',
    };
  } catch {
    return {
      authorized: false,
      reason: 'Could not verify your restaurant staff permissions right now.',
    };
  } finally {
    clearTimeout(timer);
  }
}

const apiRateLimiter = new FixedWindowRateLimiter(5000);

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

// -----------------------------------------------------------------------------
// Binary Magic-Byte Validation for Uploaded Menu Files
// -----------------------------------------------------------------------------
function matchesMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;

  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

// -----------------------------------------------------------------------------
// Gemini Menu Extraction Client (Server-Side Only)
// -----------------------------------------------------------------------------
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('AI_KEY_MISSING');
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const MENU_EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    restaurantName: {
      type: Type.STRING,
      description: 'Restaurant name only if explicitly visible on the menu, otherwise empty string "".',
    },
    qualityWarning: {
      type: Type.STRING,
      description:
        'Set to "Some menu information could not be confidently detected. Please review before saving." if any text, price, or section is blurry, dark, rotated, cropped, or uncertain; otherwise empty string "".',
    },
    categories: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Category heading printed on the menu (e.g. Starters, Main Course).' },
          description: { type: Type.STRING, description: 'Category description only if printed, else empty string "".' },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING, description: 'Exact dish or beverage name.' },
                description: {
                  type: Type.STRING,
                  description: 'Exact description printed on the menu. MUST be empty string "" if none is printed.',
                },
                price: {
                  type: Type.NUMBER,
                  nullable: true,
                  description:
                    'Numeric base price only (no currency symbols). MUST be null if price is not visible, unreadable, or says "Market Price" / "M.P.". NEVER invent a price or substitute 0 for a missing price.',
                },
                currency: {
                  type: Type.STRING,
                  description: 'ISO currency code such as "INR", "USD", "EUR", "GBP", "AED", or "SGD".',
                },
                isVegetarian: {
                  type: Type.BOOLEAN,
                  nullable: true,
                  description:
                    'true if explicitly Veg/Vegetarian (green dot, V icon, Veg section), false if explicitly Non-Veg (red/brown dot, chicken/mutton/fish/egg dish), or null if unknown/not determinable.',
                },
                isVegan: { type: Type.BOOLEAN },
                isSpicy: { type: Type.BOOLEAN },
                isAvailable: {
                  type: Type.BOOLEAN,
                  description: 'true by default unless explicitly crossed out or marked unavailable/sold out.',
                },
                variants: {
                  type: Type.ARRAY,
                  description:
                    'Size/portion/variant groups when one item has multiple sizes or portions (e.g. Pizza: Small 180, Medium 250, Large 350; Half/Full). Do NOT split one item with sizes into separate unrelated items.',
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING, description: 'Variant group label, e.g. "Size" or "Portion".' },
                      required: { type: Type.BOOLEAN },
                      options: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            name: { type: Type.STRING },
                            price: { type: Type.NUMBER },
                          },
                          required: ['name', 'price'],
                        },
                      },
                    },
                    required: ['name', 'required', 'options'],
                  },
                },
                addOns: {
                  type: Type.ARRAY,
                  description: 'Optional add-ons or extras only if explicitly listed on the menu.',
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      price: { type: Type.NUMBER },
                      required: { type: Type.BOOLEAN },
                    },
                    required: ['name', 'price', 'required'],
                  },
                },
                tags: {
                  type: Type.ARRAY,
                  description: 'Explicit tags printed on the menu like Bestseller, Chef Special, New, Healthy. Empty array if none.',
                  items: { type: Type.STRING },
                },
                needsReview: {
                  type: Type.BOOLEAN,
                  description: 'true if item name, price, or variant was blurry, cropped, or uncertain.',
                },
                reviewReason: {
                  type: Type.STRING,
                  description: 'Brief explanation if needsReview is true, otherwise empty string "".',
                },
              },
              required: [
                'name',
                'description',
                'price',
                'currency',
                'isVegetarian',
                'isVegan',
                'isSpicy',
                'isAvailable',
                'variants',
                'addOns',
                'tags',
                'needsReview',
                'reviewReason',
              ],
            },
          },
        },
        required: ['name', 'description', 'items'],
      },
    },
  },
  required: ['restaurantName', 'qualityWarning', 'categories'],
};

const MENU_EXTRACTION_SYSTEM_INSTRUCTION = `You are a high-precision restaurant menu digitization engine.
Analyze the uploaded restaurant menu image(s) and extract the complete menu structure into valid JSON matching the schema.

STRICT ACCURACY RULES:
1. NEVER invent, guess, or hallucinate prices, descriptions, ingredients, variants, add-ons, or restaurant names.
2. If the restaurant name is not visible on the menu, set "restaurantName" to "".
3. If an item has no printed description, set "description" to "". Do NOT write marketing copy.
4. Convert visible prices strictly into numbers (e.g. "₹220", "Rs. 220", "INR 220", "220/-" -> 220).
5. If a price is missing, unreadable, cropped, or says "Market Price" / "M.P." / "Seasonal", set "price" to null (NEVER 0) and set "needsReview": true.
6. PRESERVE MENU STRUCTURE: Keep separate menu categories (e.g. STARTERS, MAIN COURSE, BREADS, BEVERAGES, DESSERTS) intact. NEVER merge all items into one single category.
7. DETECT VARIANTS PROPERLY: When a dish has size/portion pricing (e.g. "Pizza — Small ₹180 / Medium ₹250 / Large ₹350" or "Half / Full"), create ONE menu item with a "variants" group containing each option and its numeric price, and set the item's base "price" to the lowest option price. Do NOT create separate unrelated items for each size.
8. MULTI-PAGE MERGING: When multiple menu page images are provided, read ALL pages, merge items belonging to the same category, and avoid creating duplicate items if the same dish appears twice across pages.
9. POOR IMAGE QUALITY: Even if an image is blurry, rotated, dark, low resolution, or partially cropped, extract everything legible without guessing. Mark uncertain fields as null (for price / isVegetarian), set "needsReview": true with a brief "reviewReason", and set "qualityWarning" to "Some menu information could not be confidently detected. Please review before saving.".
10. NON-MENU IMAGES: If the image(s) do NOT contain a restaurant menu (e.g. random selfie, scenery, blank page), return {"restaurantName": "", "qualityWarning": "", "categories": []}.
11. Return ONLY valid JSON conforming to the schema. No markdown fences or commentary.`;

interface InlineMenuFile {
  fileName: string;
  mimeType: string;
  dataBase64: string;
}

const PRIMARY_SCANNER_MODEL = 'gemini-4-hydrogen';
const FALLBACK_SCANNER_MODEL = 'gemini-3.1-flash-lite';

function extractGeminiStatus(err: unknown): { status?: number; reason: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  let status: number | undefined;
  if (err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number') {
    status = (err as { status: number }).status;
  } else {
    const codeMatch = rawMessage.match(/"code"\s*:\s*(\d{3})|\b(400|401|403|404|429|500|503)\b/);
    if (codeMatch) {
      status = Number(codeMatch[1] || codeMatch[2]);
    }
  }
  return { status, reason: sanitizeErrorForLogs(err) };
}

async function callGeminiWithRetry(
  ai: GoogleGenAI,
  files: InlineMenuFile[],
  defaultCurrency: string
): Promise<{ rawText: string; modelUsed: string }> {
  const imageParts = files.map((file) => ({
    inlineData: {
      mimeType: file.mimeType,
      data: file.dataBase64,
    },
  }));

  const pageNote =
    files.length > 1
      ? `These ${files.length} images are pages of the same restaurant menu (Page 1 to Page ${files.length}). Extract all categories and items from every page, merge matching categories, and avoid duplicating repeated items.`
      : 'Analyze this restaurant menu image and extract all categories, items, prices, variants, add-ons, and dietary indicators.';

  const promptPart = {
    text: `${pageNote} Use "${defaultCurrency}" as the default currency code unless another currency is clearly printed on the menu. Never invent missing prices (use null instead of 0).`,
  };

  const modelChain: Array<{ model: string; attempts: number; useThinkingLow: boolean }> = [
    { model: PRIMARY_SCANNER_MODEL, attempts: 3, useThinkingLow: true },
    { model: FALLBACK_SCANNER_MODEL, attempts: 2, useThinkingLow: false },
  ];

  let lastError: unknown;

  for (const candidate of modelChain) {
    for (let attempt = 1; attempt <= candidate.attempts; attempt += 1) {
      try {
        const response = await ai.models.generateContent({
          model: candidate.model,
          contents: {
            parts: [...imageParts, promptPart],
          },
          config: {
            systemInstruction: MENU_EXTRACTION_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: MENU_EXTRACTION_SCHEMA,
            ...(candidate.useThinkingLow
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        });

        const text = response.text?.trim();
        if (!text) {
          throw new Error('EMPTY_AI_RESPONSE');
        }
        return { rawText: text, modelUsed: candidate.model };
      } catch (err) {
        lastError = err;
        const { status, reason } = extractGeminiStatus(err);
        console.error(
          `[MenuScanner] Gemini call failed (model=${candidate.model}, attempt=${attempt}/${candidate.attempts}, status=${status ?? 'unknown'}): ${reason}`
        );

        const isTransient =
          status === 503 ||
          status === 429 ||
          status === 500 ||
          reason.includes('UNAVAILABLE') ||
          reason.includes('RESOURCE_EXHAUSTED') ||
          reason.includes('ETIMEDOUT') ||
          reason.includes('fetch failed');

        if (!isTransient) {
          throw err;
        }

        if (attempt < candidate.attempts) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
        }
      }
    }
  }

  throw lastError;
}

// -----------------------------------------------------------------------------
// Express Application Setup
// -----------------------------------------------------------------------------
async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (allow same-origin camera for AI menu photo capture)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    if (IS_PRODUCTION) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '30mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'ok' });
  });

  app.post('/api/menu-scanner/extract', async (req: Request, res: Response) => {
    try {
      // 1. Verify Firebase Auth Bearer token on the server
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          code: 'unauthorized',
          message: 'Please sign in to use the AI Menu Scanner.',
        });
      }

      const idToken = authHeader.slice('Bearer '.length).trim();
      let verifiedUser: VerifiedFirebaseUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch (authErr) {
        console.error('Menu scanner auth verification failed:', sanitizeErrorForLogs(authErr));
        return res.status(401).json({
          code: 'unauthorized',
          message: 'Your session could not be verified. Please sign in again.',
        });
      }

      if (!verifiedUser.emailVerified) {
        return res.status(403).json({
          code: 'email-not-verified',
          message: 'Please verify your email address before scanning a menu.',
        });
      }

      // Per-user rate limiting to protect AI scanner costs and availability
      const scanLimit = apiRateLimiter.check(`scan:${verifiedUser.uid}`, 15, 10 * 60 * 1000);
      if (!scanLimit.allowed) {
        res.setHeader('Retry-After', String(scanLimit.retryAfterSeconds));
        return res.status(429).json({
          code: 'ai-rate-limited',
          message: 'AI scanning is temporarily unavailable. Please try again.',
        });
      }

      // 2. Validate request body (supports multi-file `files[]` and single-file legacy fields)
      const body = (req.body || {}) as {
        restaurantId?: unknown;
        currency?: unknown;
        fileName?: unknown;
        mimeType?: unknown;
        dataBase64?: unknown;
        files?: unknown;
      };

      const { restaurantId } = body;
      if (typeof restaurantId !== 'string' || !RESTAURANT_ID_PATTERN.test(restaurantId)) {
        return res.status(400).json({
          code: 'invalid-restaurant',
          message: 'A valid restaurant workspace is required.',
        });
      }

      const requestedCurrency =
        typeof body.currency === 'string' && /^[A-Z]{3,10}$/.test(body.currency.trim().toUpperCase())
          ? body.currency.trim().toUpperCase()
          : 'INR';

      // 2b. Authoritative tenant & role verification against Firestore staff record
      const staffCheck = await verifyActiveMenuScannerStaff(idToken, verifiedUser, restaurantId);
      if (!staffCheck.authorized) {
        return res.status(403).json({
          code: 'forbidden',
          message:
            staffCheck.reason ||
            'You do not have permission to scan menus for this restaurant.',
        });
      }

      const rawFiles: Array<{ fileName?: unknown; mimeType?: unknown; dataBase64?: unknown }> =
        Array.isArray(body.files)
          ? (body.files as Array<{ fileName?: unknown; mimeType?: unknown; dataBase64?: unknown }>)
          : [
              {
                fileName: body.fileName,
                mimeType: body.mimeType,
                dataBase64: body.dataBase64,
              },
            ];

      if (rawFiles.length === 0) {
        return res.status(400).json({
          code: 'missing-file',
          message: 'No menu image was received. Please upload JPG, PNG, JPEG or WEBP.',
        });
      }

      if (rawFiles.length > MAX_SCAN_FILES) {
        return res.status(400).json({
          code: 'too-many-files',
          message: `You can scan up to ${MAX_SCAN_FILES} menu pages at once.`,
        });
      }

      const validatedFiles: InlineMenuFile[] = [];
      let totalBytes = 0;

      for (let i = 0; i < rawFiles.length; i += 1) {
        const entry = rawFiles[i];
        const rawMime = typeof entry.mimeType === 'string' ? entry.mimeType.trim().toLowerCase() : '';
        if (!ALLOWED_MIME_TYPES.has(rawMime)) {
          return res.status(400).json({
            code: 'invalid-file-type',
            message: 'Please upload JPG, PNG, JPEG or WEBP.',
          });
        }
        const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;

        if (typeof entry.dataBase64 !== 'string' || entry.dataBase64.trim().length === 0) {
          return res.status(400).json({
            code: 'missing-file',
            message: 'No menu image data was received.',
          });
        }

        // Strip data URL prefix if a caller accidentally included it
        const cleanBase64 = entry.dataBase64.includes(',')
          ? entry.dataBase64.slice(entry.dataBase64.indexOf(',') + 1).trim()
          : entry.dataBase64.trim();

        const fileBuffer = Buffer.from(cleanBase64, 'base64');
        if (fileBuffer.length === 0 || fileBuffer.length > MAX_SCAN_BYTES) {
          return res.status(400).json({
            code: 'file-too-large',
            message: 'Image is too large. Please upload a smaller image.',
          });
        }

        totalBytes += fileBuffer.length;
        if (totalBytes > 24 * 1024 * 1024) {
          return res.status(400).json({
            code: 'file-too-large',
            message: 'Image is too large. Please upload a smaller image.',
          });
        }

        if (!matchesMagicBytes(fileBuffer, normalizedMime)) {
          return res.status(400).json({
            code: 'invalid-file-content',
            message: 'Please upload JPG, PNG, JPEG or WEBP.',
          });
        }

        validatedFiles.push({
          fileName:
            typeof entry.fileName === 'string' && entry.fileName.trim()
              ? entry.fileName.trim().slice(0, 200)
              : `menu-page-${i + 1}`,
          mimeType: normalizedMime,
          dataBase64: cleanBase64,
        });
      }

      // 3. Invoke Gemini server-side with inline image data + prompt
      const ai = getGeminiClient();
      const { rawText, modelUsed } = await callGeminiWithRetry(ai, validatedFiles, requestedCurrency);

      // 4. Parse structured JSON with markdown-fence and prose fallback
      const jsonResult = extractJsonFromAiResponse(rawText);
      if (!jsonResult.ok) {
        console.error('[MenuScanner] Unparseable Gemini output:', jsonResult.reason);
        return res.status(502).json({
          code: 'invalid-ai-response',
          message: 'The menu could not be reliably extracted. Please try another image.',
        });
      }

      if (!hasExtractedMenuItems(jsonResult.data)) {
        return res.status(422).json({
          code: 'no-menu-detected',
          message: 'No restaurant menu was detected in this image.',
        });
      }

      return res.json({
        ok: true,
        modelUsed,
        fileCount: validatedFiles.length,
        fileName: validatedFiles.map((f) => f.fileName).join(', ').slice(0, 200),
        extracted: jsonResult.data,
      });
    } catch (err) {
      const { status, reason } = extractGeminiStatus(err);
      console.error(`[MenuScanner] Extraction error (status=${status ?? 'unknown'}): ${reason}`);

      if (reason === 'AI_KEY_MISSING') {
        return res.status(503).json({
          code: 'ai-not-configured',
          message: 'AI scanning is temporarily unavailable. Please try again.',
        });
      }
      if (reason === 'EMPTY_AI_RESPONSE') {
        return res.status(502).json({
          code: 'invalid-ai-response',
          message: 'The menu could not be reliably extracted. Please try another image.',
        });
      }
      if (status === 429 || reason.includes('RESOURCE_EXHAUSTED')) {
        return res.status(429).json({
          code: 'ai-rate-limited',
          message: 'AI scanning is temporarily unavailable. Please try again.',
        });
      }
      if (status === 400 || reason.includes('INVALID_ARGUMENT')) {
        return res.status(400).json({
          code: 'invalid-ai-response',
          message: 'The menu could not be reliably extracted. Please try another image.',
        });
      }

      return res.status(503).json({
        code: 'ai-unavailable',
        message: 'AI scanning is temporarily unavailable. Please try again.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Trusted Server-Side Customer Order Validation & Creation
  // Never trusts client-submitted item prices, subtotals, taxes, or totals.
  // ---------------------------------------------------------------------------
  app.post('/api/orders', async (req: Request, res: Response) => {
    cleanupIdempotencyCache();

    const orderRate = apiRateLimiter.check(`orders:${getClientIp(req)}`, 25, 5 * 60 * 1000);
    if (!orderRate.allowed) {
      res.setHeader('Retry-After', String(orderRate.retryAfterSeconds));
      return res.status(429).json({
        code: 'RATE_LIMITED',
        message: 'Too many order attempts. Please wait a moment and try again.',
      });
    }

    const body = (req.body || {}) as {
      restaurantId?: unknown;
      restaurantSlug?: unknown;
      tableId?: unknown;
      tableToken?: unknown;
      items?: unknown;
      customer?: { name?: unknown; phone?: unknown };
      notes?: unknown;
      requestId?: unknown;
      expectedSubtotal?: unknown;
    };

    const restaurantId =
      typeof body.restaurantId === 'string' ? body.restaurantId.trim() : '';
    const restaurantSlug =
      typeof body.restaurantSlug === 'string' ? body.restaurantSlug.trim().toLowerCase() : '';
    const requestId =
      typeof body.requestId === 'string' && body.requestId.trim().length >= 8
        ? body.requestId.trim().slice(0, 128)
        : `req_${generateOrderAccessToken(24)}`;

    if (!RESTAURANT_ID_PATTERN.test(restaurantId) || !SLUG_PATTERN.test(restaurantSlug)) {
      return res.status(400).json({
        code: 'INVALID_RESTAURANT',
        message: 'This restaurant could not be verified. Please refresh the menu and try again.',
      });
    }

    const idempotencyKey = `${restaurantId}:${requestId}`;
    const existingEntry = orderIdempotencyCache.get(idempotencyKey);
    if (existingEntry) {
      if (existingEntry.status === 'completed' && existingEntry.responsePayload) {
        return res.status(200).json(existingEntry.responsePayload);
      }
      return res.status(409).json({
        code: 'DUPLICATE_IN_FLIGHT',
        message: 'Your order is already being placed. Please wait a moment.',
      });
    }

    const requestedItems = Array.isArray(body.items)
      ? (body.items as RequestedOrderItemInput[])
      : [];
    if (requestedItems.length === 0) {
      return res.status(400).json({
        code: 'EMPTY_CART',
        message: 'Your cart is empty.',
      });
    }

    const expectedSubtotal =
      typeof body.expectedSubtotal === 'number' && Number.isFinite(body.expectedSubtotal)
        ? body.expectedSubtotal
        : undefined;

    orderIdempotencyCache.set(idempotencyKey, {
      status: 'pending',
      expiresAt: Date.now() + 2 * 60 * 1000,
    });

    let orderStep = 'init';
    try {
      const db = getServerFirestore();

      // 1 & 2. Verify restaurant exists, matches restaurantId, is published, and can accept orders
      orderStep = 'restaurant';
      const pubRestSnap = await withServerTimeout(
        getDoc(doc(db, 'publicRestaurants', restaurantSlug))
      );
      if (!pubRestSnap.exists()) {
        orderIdempotencyCache.delete(idempotencyKey);
        return res.status(404).json({
          code: 'RESTAURANT_UNAVAILABLE',
          message: 'This restaurant is currently unavailable.',
        });
      }

      const publicRestaurant = pubRestSnap.data() as PublicRestaurant;
      if (
        publicRestaurant.restaurantId !== restaurantId ||
        !publicRestaurant.isPublished
      ) {
        orderIdempotencyCache.delete(idempotencyKey);
        return res.status(403).json({
          code: 'RESTAURANT_UNAVAILABLE',
          message: 'This restaurant is currently unavailable.',
        });
      }

      // Authoritative server-side operating status & pause check using server clock & restaurant timezone
      const orderingSettings = normalizeOrderingSettings(publicRestaurant.orderingSettings);
      const operatingStatus = getRestaurantOperatingStatus(publicRestaurant, new Date());

      if (!operatingStatus.canOrder) {
        orderIdempotencyCache.delete(idempotencyKey);
        if (operatingStatus.orderingStatus === 'PAUSED') {
          return res.status(409).json({
            code: 'ORDERING_PAUSED',
            message:
              operatingStatus.reason ||
              'Ordering is currently unavailable. Please try again shortly.',
          });
        }
        return res.status(409).json({
          code: 'RESTAURANT_CLOSED',
          message:
            operatingStatus.reason ||
            'Ordering is currently unavailable. Please try again during business hours.',
        });
      }

      // Enforce restaurant-configured customer info requirements
      const rawName = typeof body.customer?.name === 'string' ? body.customer.name.trim() : '';
      let normalizedCustomerName = 'Guest';
      if (orderingSettings.requireCustomerName || rawName.length > 0) {
        const nameCheck = validateCustomerName(body.customer?.name);
        if (!nameCheck.valid) {
          orderIdempotencyCache.delete(idempotencyKey);
          return res.status(400).json({
            code: 'INVALID_CUSTOMER_NAME',
            message: nameCheck.error || 'Please enter your name.',
          });
        }
        normalizedCustomerName = nameCheck.normalized;
      }

      const rawPhone = typeof body.customer?.phone === 'string' ? body.customer.phone.trim() : '';
      let normalizedCustomerPhone = '';
      if (orderingSettings.requireCustomerPhone || rawPhone.length > 0) {
        const phoneCheck = validateIndianPhone(body.customer?.phone);
        if (!phoneCheck.valid) {
          orderIdempotencyCache.delete(idempotencyKey);
          return res.status(400).json({
            code: 'INVALID_CUSTOMER_PHONE',
            message: phoneCheck.error || 'Please enter a valid mobile number.',
          });
        }
        normalizedCustomerPhone = phoneCheck.normalized;
      }

      const cleanNotes = orderingSettings.allowSpecialInstructions
        ? sanitizeOrderText(body.notes ?? '', 300)
        : '';

      // 3, 4 & 5. Verify table context if provided or required by restaurant settings
      let verifiedTableId: string | null = null;
      let verifiedTableNumber: number | null = null;

      const rawTableToken =
        typeof body.tableToken === 'string' ? body.tableToken.trim() : '';
      const rawTableId = typeof body.tableId === 'string' ? body.tableId.trim() : '';

      if (!rawTableToken && orderingSettings.requireTableForDineIn) {
        orderIdempotencyCache.delete(idempotencyKey);
        return res.status(400).json({
          code: 'TABLE_UNAVAILABLE',
          message: 'Please scan a valid table QR code to place a dine-in order.',
        });
      }

      if (rawTableToken) {
        if (!isValidQrTokenFormat(rawTableToken)) {
          orderIdempotencyCache.delete(idempotencyKey);
          return res.status(400).json({
            code: 'TABLE_UNAVAILABLE',
            message: 'Invalid table QR code.',
          });
        }

        orderStep = 'table';
        const tokenSnap = await withServerTimeout(
          getDoc(doc(db, 'restaurants', restaurantId, 'publicTableTokens', rawTableToken))
        );
        if (!tokenSnap.exists()) {
          orderIdempotencyCache.delete(idempotencyKey);
          return res.status(404).json({
            code: 'TABLE_UNAVAILABLE',
            message: 'Invalid table QR code.',
          });
        }

        const tokenData = tokenSnap.data() as PublicTableToken;
        if (
          tokenData.restaurantId !== restaurantId ||
          !tokenData.isActive ||
          (rawTableId && tokenData.tableId !== rawTableId)
        ) {
          orderIdempotencyCache.delete(idempotencyKey);
          return res.status(409).json({
            code: 'TABLE_UNAVAILABLE',
            message: 'This table is currently unavailable.',
          });
        }

        verifiedTableId = tokenData.tableId;
        verifiedTableNumber = tokenData.tableNumber;
      }

      // 6–14. Re-read authoritative menu items and categories, and recalculate all prices server-side
      const itemsQuery = query(
        collection(db, 'restaurants', restaurantId, 'menuItems'),
        where('restaurantId', '==', restaurantId),
        where('isPublished', '==', true),
        fbLimit(500)
      );
      const categoriesQuery = query(
        collection(db, 'restaurants', restaurantId, 'categories'),
        where('restaurantId', '==', restaurantId),
        where('isPublished', '==', true),
        where('isActive', '==', true),
        fbLimit(200)
      );
      orderStep = 'menu';
      const [itemsSnap, categoriesSnap] = await withServerTimeout(
        Promise.all([
          getDocs(itemsQuery),
          // Category-name enrichment is optional; never block order placement if unavailable
          getDocs(categoriesQuery).catch(() => null),
        ])
      );

      const authoritativeMenuById = new Map<string, MenuItem>();
      for (const d of itemsSnap.docs) {
        const data = d.data() as MenuItem;
        authoritativeMenuById.set(d.id, { ...data, id: d.id });
      }

      const categoriesById = new Map<string, { name: string }>();
      if (categoriesSnap) {
        for (const d of categoriesSnap.docs) {
          const data = d.data() as { name?: string };
          if (typeof data.name === 'string' && data.name.trim()) {
            categoriesById.set(d.id, { name: data.name.trim() });
          }
        }
      }

      const validation = recalculateAndValidateOrderItems(
        restaurantId,
        requestedItems,
        authoritativeMenuById,
        {
          expectedSubtotal,
          taxRate: 0,
          serviceChargeRate: 0,
          categoriesById,
        }
      );

      if (!validation.ok) {
        orderIdempotencyCache.delete(idempotencyKey);
        const httpStatus =
          validation.code === 'ITEM_UNAVAILABLE' || validation.code === 'PRICE_CHANGED'
            ? 409
            : 400;
        return res.status(httpStatus).json({
          code: validation.code,
          message: validation.message || 'Please review your cart and try again.',
          unavailableItems: validation.unavailableItems,
          refreshedCartItems: validation.refreshedCartItems,
          subtotal: validation.subtotal,
          tax: validation.tax,
          serviceCharge: validation.serviceCharge,
          total: validation.total,
        });
      }

      // 15 & 16. Deterministic orderId from (restaurantId, requestId) prevents duplicate orders
      // even across concurrent retries or server restarts.
      const orderId = deriveDeterministicOrderId(restaurantId, requestId);
      const orderRef = doc(db, 'restaurants', restaurantId, 'orders', orderId);
      const orderNumber = allocateRestaurantOrderNumber(restaurantId);
      const accessToken = generateOrderAccessToken(32);
      const publicOrderRef = doc(
        db,
        'restaurants',
        restaurantId,
        'publicOrderViews',
        accessToken
      );

      const currency = (publicRestaurant.currency || 'INR').trim().slice(0, 10) || 'INR';
      const initialHistoryTimestamp = new Date().toISOString();
      const resolvedOrderType = verifiedTableId
        ? OrderType.DINE_IN
        : orderingSettings.enableCounterOrdering
          ? OrderType.COUNTER
          : OrderType.DINE_IN;

      const orderDoc = {
        id: orderId,
        restaurantId,
        tableId: verifiedTableId,
        tableNumber: verifiedTableNumber,
        orderNumber,
        accessToken,
        requestId,
        customer: {
          name: normalizedCustomerName,
          phone: normalizedCustomerPhone,
        },
        items: validation.validatedItems,
        subtotal: validation.subtotal,
        tax: validation.tax,
        serviceCharge: validation.serviceCharge,
        total: validation.total,
        currency,
        orderType: resolvedOrderType,
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.UNPAID,
        notes: cleanNotes,
        statusHistory: [
          {
            status: OrderStatus.PENDING,
            timestamp: initialHistoryTimestamp,
          },
        ],
        preparationTimeMinutes: null,
        preparationStartedAt: null,
        estimatedReadyAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const publicOrderViewDoc = {
        orderId,
        restaurantId,
        restaurantSlug: publicRestaurant.slug,
        restaurantName: publicRestaurant.name,
        accessToken,
        orderNumber,
        tableId: verifiedTableId,
        tableNumber: verifiedTableNumber,
        customerName: normalizedCustomerName,
        items: validation.validatedItems,
        subtotal: validation.subtotal,
        tax: validation.tax,
        serviceCharge: validation.serviceCharge,
        total: validation.total,
        currency,
        orderType: resolvedOrderType,
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.UNPAID,
        notes: cleanNotes,
        preparationTimeMinutes: null,
        preparationStartedAt: null,
        estimatedReadyAt: null,
        statusTimeline: [
          {
            status: OrderStatus.PENDING,
            timestamp: initialHistoryTimestamp,
          },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      orderStep = 'commit';
      const batch = writeBatch(db);
      batch.set(orderRef, orderDoc);
      batch.set(publicOrderRef, publicOrderViewDoc);
      await withServerTimeout(batch.commit());

      // 17. Return safe order confirmation payload (never expose phone or internal secrets)
      const responsePayload = {
        ok: true,
        order: {
          orderId,
          orderNumber,
          accessToken,
          restaurantId,
          restaurantSlug: publicRestaurant.slug,
          restaurantName: publicRestaurant.name,
          tableId: verifiedTableId,
          tableNumber: verifiedTableNumber,
          customerName: normalizedCustomerName,
          items: validation.validatedItems,
          subtotal: validation.subtotal,
          tax: validation.tax,
          serviceCharge: validation.serviceCharge,
          total: validation.total,
          currency,
          orderType: resolvedOrderType,
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.UNPAID,
          notes: cleanNotes,
          preparationTimeMinutes: null,
          preparationStartedAt: null,
          estimatedReadyAt: null,
          statusTimeline: [
            {
              status: OrderStatus.PENDING,
              timestamp: initialHistoryTimestamp,
            },
          ],
        },
      };

      orderIdempotencyCache.set(idempotencyKey, {
        status: 'completed',
        expiresAt: Date.now() + 10 * 60 * 1000,
        responsePayload,
      });

      return res.status(201).json(responsePayload);
    } catch (err) {
      orderIdempotencyCache.delete(idempotencyKey);
      const errCode =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '').toLowerCase()
          : '';
      const msg = sanitizeErrorForLogs(err);
      console.error(
        `Order creation error (step=${orderStep}):`,
        errCode ? `[${errCode}] ${msg}` : msg
      );

      const lower = `${errCode} ${msg}`.toLowerCase();
      if (lower.includes('already-exists')) {
        return res.status(409).json({
          code: 'DUPLICATE_OR_BLOCKED_ORDER',
          message:
            'This order was already submitted. Please check your order status before trying again.',
        });
      }
      if (
        lower.includes('permission-denied') ||
        lower.includes('missing or insufficient permissions')
      ) {
        return res.status(403).json({
          code: 'ORDER_BLOCKED',
          message:
            'Unable to submit your order right now. Please refresh the menu and try again.',
        });
      }

      return res.status(503).json({
        code: 'ORDER_CREATION_FAILED',
        message: 'Unable to place your order. Please try again.',
      });
    }
  });

  /**
   * Trusted server clock endpoint for aligning kitchen and customer preparation countdowns
   * across devices without writing countdown ticks to Firestore.
   */
  app.get('/api/server-time', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ serverTimeMs: Date.now() });
  });

  /**
   * Customer self-cancellation strictly while an order is still PENDING.
   * Requires the opaque 32-char accessToken and enforces atomic cancellation of both
   * orders/{orderId} and publicOrderViews/{accessToken} with Firestore server timestamps.
   */
  app.post('/api/orders/:orderId/customer-cancel', async (req: Request, res: Response) => {
    const cancelRate = apiRateLimiter.check(`cancel:${getClientIp(req)}`, 20, 5 * 60 * 1000);
    if (!cancelRate.allowed) {
      res.setHeader('Retry-After', String(cancelRate.retryAfterSeconds));
      return res.status(429).json({
        code: 'RATE_LIMITED',
        message: 'Too many cancellation attempts. Please wait a moment and try again.',
      });
    }
    const orderId = typeof req.params.orderId === 'string' ? req.params.orderId.trim() : '';
    const body = req.body as { restaurantId?: string; accessToken?: string } | null;
    const restaurantId =
      typeof body?.restaurantId === 'string' ? body.restaurantId.trim() : '';
    const accessToken =
      typeof body?.accessToken === 'string' ? body.accessToken.trim() : '';

    if (
      !RESTAURANT_ID_PATTERN.test(orderId) ||
      !RESTAURANT_ID_PATTERN.test(restaurantId) ||
      !/^[a-zA-Z0-9_-]{24,64}$/.test(accessToken)
    ) {
      return res.status(400).json({
        code: 'INVALID_REQUEST',
        message: 'Invalid order cancellation request.',
      });
    }

    try {
      const db = getServerFirestore();
      const publicOrderRef = doc(
        db,
        'restaurants',
        restaurantId,
        'publicOrderViews',
        accessToken
      );
      const pubSnap = await withServerTimeout(getDoc(publicOrderRef));
      if (!pubSnap.exists()) {
        return res.status(404).json({
          code: 'ORDER_NOT_FOUND',
          message: 'Order not found.',
        });
      }

      const pubData = pubSnap.data() as {
        orderId?: string;
        status?: OrderStatus;
        statusTimeline?: Array<{ status: OrderStatus; timestamp: string }>;
      };

      if (pubData.orderId !== orderId) {
        return res.status(403).json({
          code: 'FORBIDDEN',
          message: 'Invalid order token.',
        });
      }

      if (pubData.status !== OrderStatus.PENDING) {
        return res.status(409).json({
          code: 'CANNOT_CANCEL',
          message:
            'This order has already been accepted by the restaurant and can no longer be cancelled.',
        });
      }

      const nowIso = new Date().toISOString();
      const orderRef = doc(db, 'restaurants', restaurantId, 'orders', orderId);
      const nextTimeline = [
        ...(Array.isArray(pubData.statusTimeline) ? pubData.statusTimeline.slice(-10) : []),
        { status: OrderStatus.CANCELLED, timestamp: nowIso },
      ];

      const batch = writeBatch(db);
      batch.update(orderRef, {
        status: OrderStatus.CANCELLED,
        cancelReason: 'Cancelled by customer',
        cancelledAt: serverTimestamp(),
        cancelledBy: 'CUSTOMER',
        cancelledByRole: 'CUSTOMER',
        statusHistory: arrayUnion({
          status: OrderStatus.CANCELLED,
          timestamp: nowIso,
          changedBy: 'CUSTOMER',
          changedByRole: 'CUSTOMER',
        }),
        updatedAt: serverTimestamp(),
      });
      batch.update(publicOrderRef, {
        status: OrderStatus.CANCELLED,
        cancelReason: 'Cancelled by customer',
        cancelledAt: serverTimestamp(),
        statusTimeline: nextTimeline,
        updatedAt: serverTimestamp(),
      });

      await withServerTimeout(batch.commit());

      return res.status(200).json({
        ok: true,
        status: OrderStatus.CANCELLED,
      });
    } catch (err) {
      const msg = sanitizeErrorForLogs(err);
      console.error('Customer order cancel error:', msg);
      return res.status(503).json({
        code: 'CANCEL_FAILED',
        message: 'Unable to cancel this order right now. Please check with restaurant staff.',
      });
    }
  });

  const httpServer = http.createServer(app);

  // Frontend serving: Vite middleware in development, static dist/ in production
  if (!IS_PRODUCTION) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false as const } : { ws: { server: httpServer } }),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Tableline server listening on http://0.0.0.0:${PORT}`);
  });
}

void createApp();
