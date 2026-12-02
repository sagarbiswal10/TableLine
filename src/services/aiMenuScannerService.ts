import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit as fbLimit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AppServiceError, handleFirestoreError, OperationType } from '../lib/firestoreError';
import { VALIDATION_LIMITS } from '../constants/defaults';
import {
  MenuScanStatus,
  type ExtractedMenuReview,
  type MenuCategory,
  type MenuItem,
  type MenuScan,
} from '../types/models';
import { normalizeExtractedMenu, validateMenuImageFile, validateMenuScanFile } from '../utils/menuHelpers';
import { uploadMenuScanSource } from './storageService';

export type ScanProgressStage =
  | 'uploading'
  | 'analyzing'
  | 'extracting'
  | 'reading_prices'
  | 'preparing';

function inferMimeType(file: File): string {
  const raw = (file.type || '').trim().toLowerCase();
  if (raw === 'image/jpg') return 'image/jpeg';
  if (raw === 'image/jpeg' || raw === 'image/png' || raw === 'image/webp' || raw === 'application/pdf') {
    return raw;
  }
  const lowerName = (file.name || '').toLowerCase();
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  return raw || 'application/octet-stream';
}

function readBlobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Failed to encode image data.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Prepares an image file for reliable multimodal Gemini inlineData transport.
 * Large camera photos (> 1.8 MB or > 2048px) are downscaled on a canvas while
 * keeping sharp text legibility for menu OCR/vision. Smaller images are sent as-is.
 */
async function prepareFileForGemini(
  file: File
): Promise<{ fileName: string; mimeType: string; dataBase64: string }> {
  const mimeType = inferMimeType(file);
  const fileName = (file.name || 'menu.jpg').slice(0, 200);

  if (
    mimeType === 'application/pdf' ||
    file.size <= 1_800_000 ||
    typeof document === 'undefined' ||
    typeof createImageBitmap === 'undefined'
  ) {
    const dataBase64 = await readBlobAsBase64(file);
    return { fileName, mimeType, dataBase64 };
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 2048;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      const dataBase64 = await readBlobAsBase64(file);
      return { fileName, mimeType, dataBase64 };
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const outputMime = mimeType === 'image/png' ? 'image/jpeg' : mimeType;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputMime, 0.88)
    );
    if (!blob || blob.size === 0) {
      const dataBase64 = await readBlobAsBase64(file);
      return { fileName, mimeType, dataBase64 };
    }

    const dataBase64 = await readBlobAsBase64(blob);
    return { fileName, mimeType: outputMime, dataBase64 };
  } catch {
    const dataBase64 = await readBlobAsBase64(file);
    return { fileName, mimeType, dataBase64 };
  }
}

export async function listMenuScans(restaurantId: string): Promise<MenuScan[]> {
  const path = `restaurants/${restaurantId}/menuScans`;
  try {
    const q = query(
      collection(db, 'restaurants', restaurantId, 'menuScans'),
      where('restaurantId', '==', restaurantId),
      fbLimit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MenuScan)
      .sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface ScanMenuParams {
  restaurantId: string;
  user: User;
  files: File[];
  currency?: string;
  existingCategories?: MenuCategory[];
  existingItems?: MenuItem[];
  onStageChange?: (stage: ScanProgressStage) => void;
}

export interface ScanMenuResult {
  scanId: string;
  modelUsed: string;
  review: ExtractedMenuReview;
}

/**
 * Full AI Menu Scanner pipeline:
 *  1. Validate every selected image file (JPG, JPEG, PNG, WEBP — plus PDF if provided)
 *  2. Encode actual image bytes as inline base64 data (never sends local paths or blob URLs)
 *  3. Create restaurants/{restaurantId}/menuScans/{scanId} audit record (non-blocking if Storage is off)
 *  4. Call secure server-side Gemini endpoint (/api/menu-scanner/extract) with Firebase ID token
 *  5. Normalize into editable review model with duplicate detection and nullable prices
 *
 * NOTE: Optional Firebase Storage archiving happens AFTER Admin Review & Firestore Save,
 * never blocking Gemini extraction.
 */
export async function scanMenuWithAI({
  restaurantId,
  user,
  files,
  currency = 'INR',
  existingCategories = [],
  existingItems = [],
  onStageChange,
}: ScanMenuParams): Promise<ScanMenuResult> {
  if (!files || files.length === 0) {
    throw new AppServiceError('invalid-file', 'Please upload JPG, PNG, JPEG or WEBP.');
  }

  for (const file of files) {
    const mime = inferMimeType(file);
    const validation =
      mime === 'application/pdf' ? validateMenuScanFile(file) : validateMenuImageFile(file);
    if (!validation.valid) {
      const code = validation.error?.includes('large') ? 'file-too-large' : 'invalid-file';
      throw new AppServiceError(code, validation.error || 'Please upload JPG, PNG, JPEG or WEBP.');
    }
  }

  const scanRef = doc(collection(db, 'restaurants', restaurantId, 'menuScans'));
  const scanId = scanRef.id;
  const creatorName = (user.displayName || user.email || 'Admin').trim().slice(0, 120);
  const combinedFileName = files
    .map((f) => f.name || 'menu.jpg')
    .join(', ')
    .slice(0, 200);
  const primaryFileType = inferMimeType(files[0]).slice(0, 100);

  onStageChange?.('uploading');

  // Step 1: Create initial scan audit record (best-effort so scan is never blocked by history log)
  let scanDocCreated = false;
  const now = serverTimestamp();
  try {
    await setDoc(scanRef, {
      id: scanId,
      restaurantId,
      fileName: combinedFileName,
      fileType: primaryFileType,
      fileUrl: '',
      status: MenuScanStatus.PROCESSING,
      createdBy: user.uid,
      createdByName: creatorName,
      extractedCategoriesCount: 0,
      extractedItemsCount: 0,
      errorMessage: '',
      createdAt: now,
      updatedAt: now,
    });
    scanDocCreated = true;
  } catch (err) {
    console.warn('Could not write initial menuScans record; continuing to AI extraction:', err);
  }

  // Step 2: Prepare actual inline base64 image pixels & Firebase ID token
  let stageTimerA: ReturnType<typeof setTimeout> | null = null;
  let stageTimerB: ReturnType<typeof setTimeout> | null = null;

  try {
    const [idToken, preparedFiles] = await Promise.all([
      user.getIdToken(),
      Promise.all(files.map((f) => prepareFileForGemini(f))),
    ]);

    onStageChange?.('analyzing');

    // Reflect real pipeline phases cleanly while waiting on multimodal analysis (no fake percentages)
    stageTimerA = setTimeout(() => onStageChange?.('extracting'), 2200);
    stageTimerB = setTimeout(() => onStageChange?.('reading_prices'), 4800);

    let response: globalThis.Response;
    try {
      response = await fetch('/api/menu-scanner/extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          restaurantId,
          currency,
          files: preparedFiles,
        }),
      });
    } catch {
      throw new AppServiceError(
        'network-error',
        'Network connection failed. Please check your connection and try again.'
      );
    }

    if (stageTimerA) clearTimeout(stageTimerA);
    if (stageTimerB) clearTimeout(stageTimerB);

    const body = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      message?: string;
      modelUsed?: string;
      extracted?: unknown;
    };

    if (!response.ok || !body.ok) {
      const code = body.code || (response.status >= 500 ? 'ai-unavailable' : 'ai-extraction-failed');
      const message =
        body.message ||
        (response.status === 413
          ? 'Image is too large. Please upload a smaller image.'
          : response.status >= 500
            ? 'AI scanning is temporarily unavailable. Please try again.'
            : 'The menu could not be reliably extracted. Please try another image.');
      throw new AppServiceError(code, message);
    }

    onStageChange?.('preparing');
    const review = normalizeExtractedMenu(body.extracted, {
      defaultCurrency: currency,
      existingCategories,
      existingItems,
    });

    const totalItems = review.categories.reduce((sum, cat) => sum + cat.items.length, 0);
    if (totalItems === 0) {
      throw new AppServiceError(
        'no-menu-detected',
        'No restaurant menu was detected in this image.'
      );
    }

    if (scanDocCreated) {
      try {
        await updateDoc(scanRef, {
          status: MenuScanStatus.REVIEW,
          extractedCategoriesCount: review.categories.length,
          extractedItemsCount: totalItems,
          errorMessage: '',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal: admin can still review and import
      }
    }

    return {
      scanId,
      modelUsed: body.modelUsed || 'gemini-4-hydrogen',
      review,
    };
  } catch (err) {
    if (stageTimerA) clearTimeout(stageTimerA);
    if (stageTimerB) clearTimeout(stageTimerB);

    const appErr =
      err instanceof AppServiceError
        ? err
        : new AppServiceError(
            'ai-unavailable',
            'Unable to read the menu. Please try another image.'
          );

    if (scanDocCreated) {
      try {
        await updateDoc(scanRef, {
          status: MenuScanStatus.FAILED,
          errorMessage: appErr.userMessage.slice(0, 300),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore secondary history update failure
      }
    }

    throw appErr;
  }
}

export interface ImportReviewedMenuParams {
  restaurantId: string;
  scanId: string;
  review: ExtractedMenuReview;
  existingCategories: MenuCategory[];
  publishOnImport: boolean;
  sourceFiles?: File[];
}

/**
 * Safely imports approved AI-extracted categories and items into Firestore using batched writes.
 * Always derives restaurantId from authenticated restaurant context (never Gemini output).
 * Performs optional, non-blocking Firebase Storage upload AFTER Firestore save completes.
 */
export async function importReviewedMenuToFirestore({
  restaurantId,
  scanId,
  review,
  existingCategories,
  publishOnImport,
  sourceFiles = [],
}: ImportReviewedMenuParams): Promise<{ importedCategories: number; importedItems: number }> {
  const existingByName = new Map<string, MenuCategory>();
  for (const cat of existingCategories) {
    existingByName.set(cat.name.trim().toLowerCase(), cat);
  }

  let nextCategorySort =
    existingCategories.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 10;

  type PendingWrite = {
    ref: ReturnType<typeof doc>;
    data: Record<string, unknown>;
    kind: 'set' | 'update';
  };

  const pendingWrites: PendingWrite[] = [];
  const now = serverTimestamp();

  let importedCategories = 0;
  let importedItems = 0;
  const itemsMissingPrice: string[] = [];

  for (const cat of review.categories) {
    const includedItems = cat.items.filter((item) => item.included);
    if (includedItems.length === 0) continue;

    const cleanCatName =
      cat.name.trim().slice(0, VALIDATION_LIMITS.CATEGORY_NAME_MAX) || 'Menu';
    const existingMatch = existingByName.get(cleanCatName.toLowerCase());

    let categoryId: string;
    if (existingMatch) {
      categoryId = existingMatch.id;
    } else {
      const catRef = doc(collection(db, 'restaurants', restaurantId, 'categories'));
      categoryId = catRef.id;
      importedCategories += 1;

      pendingWrites.push({
        ref: catRef,
        kind: 'set',
        data: {
          id: categoryId,
          restaurantId,
          name: cleanCatName,
          description: cat.description.trim().slice(0, VALIDATION_LIMITS.CATEGORY_DESC_MAX),
          imageUrl: '',
          sortOrder: nextCategorySort,
          isActive: true,
          isPublished: publishOnImport,
          createdAt: now,
          updatedAt: now,
        },
      });
      nextCategorySort += 10;
    }

    includedItems.forEach((item, idx) => {
      const itemRef = doc(collection(db, 'restaurants', restaurantId, 'menuItems'));
      importedItems += 1;

      // Resolve numeric price: explicit price, or lowest priced variant if item is variant-priced
      let resolvedPrice = item.price;
      if (resolvedPrice === null && item.variants.length > 0) {
        const optionPrices = item.variants
          .flatMap((vg) => vg.options.map((o) => o.price))
          .filter((p) => Number.isFinite(p) && p >= 0);
        if (optionPrices.length > 0) {
          resolvedPrice = Math.min(...optionPrices);
        }
      }

      if (resolvedPrice === null || !Number.isFinite(resolvedPrice) || resolvedPrice < 0) {
        itemsMissingPrice.push(item.name || 'Untitled Item');
        return;
      }

      const cleanPrice = Math.min(
        VALIDATION_LIMITS.MAX_PRICE,
        Math.round(resolvedPrice * 100) / 100
      );

      pendingWrites.push({
        ref: itemRef,
        kind: 'set',
        data: {
          id: itemRef.id,
          restaurantId,
          categoryId,
          name: item.name.trim().slice(0, VALIDATION_LIMITS.ITEM_NAME_MAX) || 'Menu Item',
          description: item.description.trim().slice(0, VALIDATION_LIMITS.ITEM_DESC_MAX),
          price: cleanPrice,
          imageUrl: '',
          isVegetarian: item.isVegetarian === true,
          isVegan: Boolean(item.isVegan),
          isSpicy: Boolean(item.isSpicy),
          isAvailable: item.isAvailable !== false,
          isPublished: publishOnImport,
          featured: false,
          sortOrder: (idx + 1) * 10,
          variants: item.variants.slice(0, VALIDATION_LIMITS.MAX_VARIANTS),
          addOns: item.addOns.slice(0, VALIDATION_LIMITS.MAX_ADDONS),
          tags: item.tags.slice(0, VALIDATION_LIMITS.MAX_TAGS),
          createdAt: now,
          updatedAt: now,
        },
      });
    });
  }

  if (itemsMissingPrice.length > 0) {
    const sample = itemsMissingPrice.slice(0, 3).join(', ');
    throw new AppServiceError(
      'missing-price',
      `Enter a price for items without a detected price before importing (${sample}${itemsMissingPrice.length > 3 ? ` and ${itemsMissingPrice.length - 3} more` : ''}).`
    );
  }

  if (importedItems === 0) {
    throw new AppServiceError(
      'nothing-to-import',
      'Select at least one menu item before importing.'
    );
  }

  // Firestore allows up to 500 writes per batch; keep chunks under 400 safely
  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < pendingWrites.length; i += CHUNK_SIZE) {
      const chunk = pendingWrites.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.kind === 'set') {
          batch.set(op.ref, op.data);
        } else {
          batch.update(op.ref, op.data);
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `restaurants/${restaurantId}/menuItems`);
  }

  // Update scan history record separately (best-effort so menu import itself always succeeds)
  const scanRef = doc(db, 'restaurants', restaurantId, 'menuScans', scanId);
  try {
    await updateDoc(scanRef, {
      status: MenuScanStatus.IMPORTED,
      extractedCategoriesCount: importedCategories,
      extractedItemsCount: importedItems,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if initial scan audit document was not created
  }

  // Optional, non-blocking Firebase Storage archiving AFTER menu import succeeds
  if (sourceFiles.length > 0) {
    void uploadMenuScanSource(restaurantId, scanId, sourceFiles[0], undefined, 4500)
      .then((uploaded) =>
        updateDoc(scanRef, {
          fileUrl: uploaded.downloadUrl.slice(0, VALIDATION_LIMITS.URL_MAX),
          updatedAt: serverTimestamp(),
        })
      )
      .catch(() => {
        // Storage upload is optional and must never break menu import
      });
  }

  return { importedCategories, importedItems };
}
