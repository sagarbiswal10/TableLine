import type { RestaurantTable, TableFilterStatus } from '../types/models';

const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const QR_TOKEN_REGEX = /^[a-zA-Z0-9_-]{16,64}$/;
export const MAX_BULK_TABLES_PER_BATCH = 100;
export const MIN_TABLE_NUMBER = 1;
export const MAX_TABLE_NUMBER = 9999;

/**
 * Generates a cryptographically random, opaque, URL-safe QR token.
 * Uses rejection sampling over Web Crypto random bytes to avoid modulo bias.
 */
export function generateSecureQrToken(length: number = 24): string {
  const safeLength = Math.max(16, Math.min(64, Math.floor(length)));
  const alphabetLen = TOKEN_ALPHABET.length; // 62
  const maxValidByte = 256 - (256 % alphabetLen); // 248
  const chars: string[] = [];

  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('Secure random generator is unavailable in this environment.');
  }

  while (chars.length < safeLength) {
    const bytes = new Uint8Array(safeLength * 2);
    cryptoObj.getRandomValues(bytes);
    for (let i = 0; i < bytes.length && chars.length < safeLength; i += 1) {
      if (bytes[i] < maxValidByte) {
        chars.push(TOKEN_ALPHABET[bytes[i] % alphabetLen]);
      }
    }
  }

  return chars.join('');
}

export function isValidQrTokenFormat(token: unknown): token is string {
  return typeof token === 'string' && QR_TOKEN_REGEX.test(token.trim());
}

export interface ResolvedBaseUrlInfo {
  baseUrl: string;
  source: 'env' | 'origin' | 'unconfigured';
  isLocalFallback: boolean;
  isConfigured: boolean;
  rejectedEnvUrl: string | null;
}

const DISALLOWED_QR_HOST_PATTERNS: RegExp[] = [
  /(^|\.)generativelanguage\.googleapis\.com$/i,
  /(^|\.)firestore\.googleapis\.com$/i,
  /(^|\.)identitytoolkit\.googleapis\.com$/i,
  /(^|\.)securetoken\.googleapis\.com$/i,
  /(^|\.)firebasestorage\.googleapis\.com$/i,
  /(^|\.)firebaseio\.com$/i,
];

function normalizeHttpOrigin(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  } catch {
    return null;
  }
}

/**
 * Returns true if the URL points to localhost, loopback, or unspecified local bind addresses
 * that cannot be reached when scanned from a customer's mobile phone.
 */
export function isLocalhostUrl(raw: string | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === '127.0.0.1' ||
      host.startsWith('127.') ||
      host === '0.0.0.0' ||
      host === '::1'
    );
  } catch {
    return /\b(localhost|127\.0\.0\.1|0\.0\.0\.0)\b/i.test(trimmed);
  }
}

/**
 * Rejects Gemini API and Firebase API hosts so QR codes never point to backend API domains.
 */
export function isDisallowedQrApiUrl(raw: string | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const host = new URL(raw.trim()).hostname.toLowerCase();
    return DISALLOWED_QR_HOST_PATTERNS.some((pattern) => pattern.test(host));
  } catch {
    return false;
  }
}

export function isValidPublicQrBaseUrl(raw: string | undefined): boolean {
  const normalized = normalizeHttpOrigin(raw);
  if (!normalized) return false;
  if (isLocalhostUrl(normalized)) return false;
  if (isDisallowedQrApiUrl(normalized)) return false;
  return true;
}

/**
 * Resolves the public base URL for QR codes and customer menu links.
 * 1. Strictly prefers a valid non-local VITE_APP_URL.
 * 2. If VITE_APP_URL is missing or misconfigured to localhost/127.0.0.1, falls back
 *    to window.location.origin ONLY when the browser is on a public (non-local) domain.
 * 3. Never returns localhost or 127.0.0.1 for QR codes.
 */
export function resolvePublicBaseUrl(
  envAppUrl?: string,
  fallbackOrigin?: string
): ResolvedBaseUrlInfo {
  const fromEnv = normalizeHttpOrigin(envAppUrl);
  let rejectedEnvUrl: string | null = null;

  if (fromEnv) {
    if (isValidPublicQrBaseUrl(fromEnv)) {
      return {
        baseUrl: fromEnv,
        source: 'env',
        isLocalFallback: false,
        isConfigured: true,
        rejectedEnvUrl: null,
      };
    }
    rejectedEnvUrl = fromEnv;
  }

  const fromOrigin = normalizeHttpOrigin(fallbackOrigin);
  if (fromOrigin && isValidPublicQrBaseUrl(fromOrigin)) {
    return {
      baseUrl: fromOrigin,
      source: 'origin',
      isLocalFallback: false,
      isConfigured: true,
      rejectedEnvUrl,
    };
  }

  return {
    baseUrl: '',
    source: 'unconfigured',
    isLocalFallback: true,
    isConfigured: false,
    rejectedEnvUrl,
  };
}

export function buildTableQrUrl(
  restaurantSlug: string,
  qrToken: string,
  baseUrl: string
): string {
  const cleanBase = normalizeHttpOrigin(baseUrl);
  if (!cleanBase || !isValidPublicQrBaseUrl(cleanBase)) {
    return '';
  }
  const cleanSlug = encodeURIComponent(restaurantSlug.trim());
  const cleanToken = encodeURIComponent(qrToken.trim());
  return `${cleanBase}/menu/${cleanSlug}?table=${cleanToken}`;
}

export function buildPublicMenuUrl(restaurantSlug: string, baseUrl: string): string {
  const cleanBase = normalizeHttpOrigin(baseUrl);
  if (!cleanBase || !isValidPublicQrBaseUrl(cleanBase)) {
    return '';
  }
  const cleanSlug = encodeURIComponent(restaurantSlug.trim());
  return `${cleanBase}/menu/${cleanSlug}`;
}

export function validateTableNumber(raw: unknown): {
  valid: boolean;
  value?: number;
  error?: string;
} {
  const num = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
  if (!Number.isInteger(num) || num < MIN_TABLE_NUMBER || num > MAX_TABLE_NUMBER) {
    return {
      valid: false,
      error: `Enter a whole table number between ${MIN_TABLE_NUMBER} and ${MAX_TABLE_NUMBER}.`,
    };
  }
  return { valid: true, value: num };
}

export function hasDuplicateTableNumber(
  tables: Pick<RestaurantTable, 'id' | 'tableNumber'>[],
  candidateNumber: number,
  excludeTableId?: string
): boolean {
  return tables.some(
    (t) => t.id !== excludeTableId && t.tableNumber === candidateNumber
  );
}

/**
 * Formats sorted positive integers into compact human-readable ranges (e.g., [1,2,3,4,7] -> "1–4, 7").
 */
export function formatTableNumberRanges(numbers: number[]): string {
  if (numbers.length === 0) return '';
  const sorted = Array.from(new Set(numbers)).sort((a, b) => a - b);
  const parts: string[] = [];

  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i += 1) {
    const curr = sorted[i];
    if (curr === prev + 1) {
      prev = curr;
    } else {
      parts.push(start === prev ? String(start) : `${start}–${prev}`);
      start = curr;
      prev = curr;
    }
  }
  parts.push(start === prev ? String(start) : `${start}–${prev}`);
  return parts.join(', ');
}

export interface BulkTablePlan {
  valid: boolean;
  error?: string;
  toCreate: number[];
  conflicts: number[];
  conflictMessage: string | null;
}

export function planBulkTableRange(
  startRaw: unknown,
  endRaw: unknown,
  existingNumbers: Iterable<number>,
  maxBatch: number = MAX_BULK_TABLES_PER_BATCH
): BulkTablePlan {
  const startCheck = validateTableNumber(startRaw);
  if (!startCheck.valid || startCheck.value === undefined) {
    return {
      valid: false,
      error: 'Enter a valid starting table number.',
      toCreate: [],
      conflicts: [],
      conflictMessage: null,
    };
  }

  const endCheck = validateTableNumber(endRaw);
  if (!endCheck.valid || endCheck.value === undefined) {
    return {
      valid: false,
      error: 'Enter a valid ending table number.',
      toCreate: [],
      conflicts: [],
      conflictMessage: null,
    };
  }

  const start = startCheck.value;
  const end = endCheck.value;
  if (end < start) {
    return {
      valid: false,
      error: 'Ending table number must be greater than or equal to the starting number.',
      toCreate: [],
      conflicts: [],
      conflictMessage: null,
    };
  }

  const totalRequested = end - start + 1;
  if (totalRequested > maxBatch) {
    return {
      valid: false,
      error: `You can create up to ${maxBatch} tables at once.`,
      toCreate: [],
      conflicts: [],
      conflictMessage: null,
    };
  }

  const existingSet = new Set(existingNumbers);
  const toCreate: number[] = [];
  const conflicts: number[] = [];

  for (let n = start; n <= end; n += 1) {
    if (existingSet.has(n)) {
      conflicts.push(n);
    } else {
      toCreate.push(n);
    }
  }

  let conflictMessage: string | null = null;
  if (conflicts.length === 1) {
    conflictMessage = `Table ${conflicts[0]} already exists.`;
  } else if (conflicts.length > 1) {
    conflictMessage = `Tables ${formatTableNumberRanges(conflicts)} already exist.`;
  }

  return {
    valid: true,
    toCreate,
    conflicts,
    conflictMessage,
  };
}

export function filterTables(
  tables: RestaurantTable[],
  searchQuery: string,
  statusFilter: TableFilterStatus
): RestaurantTable[] {
  const q = searchQuery.trim().toLowerCase();

  return tables
    .filter((table) => {
      if (statusFilter === 'active' && !table.isActive) return false;
      if (statusFilter === 'inactive' && table.isActive) return false;

      if (q) {
        const numberStr = String(table.tableNumber);
        const labelStr = `table ${table.tableNumber}`;
        const nameStr = (table.tableName || '').toLowerCase();
        if (
          !numberStr.includes(q) &&
          !labelStr.includes(q) &&
          !nameStr.includes(q)
        ) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.tableNumber - b.tableNumber);
}

export interface TableDashboardStats {
  totalTables: number;
  activeTables: number;
  inactiveTables: number;
  qrsGenerated: number;
}

export function computeTableStats(tables: RestaurantTable[]): TableDashboardStats {
  let activeTables = 0;
  let inactiveTables = 0;
  let qrsGenerated = 0;

  for (const t of tables) {
    if (t.isActive) {
      activeTables += 1;
    } else {
      inactiveTables += 1;
    }
    if (isValidQrTokenFormat(t.qrToken)) {
      qrsGenerated += 1;
    }
  }

  return {
    totalTables: tables.length,
    activeTables,
    inactiveTables,
    qrsGenerated,
  };
}
