import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { storage } from '../lib/firebase';
import { AppServiceError } from '../lib/firestoreError';
import { validateImageUploadFile, validateMenuScanFile } from '../utils/menuHelpers';
import { compressImageFile, validateBrandingImageFile } from '../utils/imageCompression';

function sanitizeFileName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .slice(0, 80);
}

function uploadFileWithProgress(
  storagePath: string,
  file: File,
  onProgress?: (percent: number) => void,
  timeoutMs?: number
): Promise<{ downloadUrl: string; storagePath: string }> {
  return new Promise((resolve, reject) => {
    const fileRef = ref(storage, storagePath);
    const task = uploadBytesResumable(fileRef, file, {
      contentType: file.type,
    });

    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    if (timeoutMs && timeoutMs > 0) {
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          task.cancel();
        } catch {
          // Ignore cancel error
        }
        reject(
          new AppServiceError(
            'storage/timeout',
            'Storage upload timed out.'
          )
        );
      }, timeoutMs);
    }

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(pct);
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(
          new AppServiceError(
            error.code || 'storage/upload-failed',
            'Could not upload file to storage. Please check your connection and try again.',
            error.message
          )
        );
      },
      async () => {
        if (settled) return;
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          settled = true;
          cleanup();
          resolve({ downloadUrl, storagePath });
        } catch (err) {
          settled = true;
          cleanup();
          reject(
            new AppServiceError(
              'storage/url-failed',
              'File uploaded, but its public URL could not be retrieved.',
              err instanceof Error ? err.message : String(err)
            )
          );
        }
      }
    );
  });
}

export async function uploadMenuItemImage(
  restaurantId: string,
  menuItemId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ downloadUrl: string; storagePath: string }> {
  const check = validateImageUploadFile(file);
  if (!check.valid) {
    throw new AppServiceError('invalid-image', check.error || 'Invalid image file.');
  }

  const optimized = await compressImageFile(file, {
    maxWidth: 1200,
    maxHeight: 1200,
    quality: 0.84,
  });
  const safeName = sanitizeFileName(optimized.name || 'item-image.jpg');
  const storagePath = `restaurants/${restaurantId}/menu-items/${menuItemId}/${Date.now()}-${safeName}`;
  return uploadFileWithProgress(storagePath, optimized, onProgress);
}

export async function uploadCategoryImage(
  restaurantId: string,
  categoryId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ downloadUrl: string; storagePath: string }> {
  const check = validateImageUploadFile(file);
  if (!check.valid) {
    throw new AppServiceError('invalid-image', check.error || 'Invalid image file.');
  }

  const optimized = await compressImageFile(file, {
    maxWidth: 1200,
    maxHeight: 800,
    quality: 0.84,
  });
  const safeName = sanitizeFileName(optimized.name || 'category-image.jpg');
  const storagePath = `restaurants/${restaurantId}/categories/${categoryId}/${Date.now()}-${safeName}`;
  return uploadFileWithProgress(storagePath, optimized, onProgress);
}

export async function uploadRestaurantBrandingImage(
  restaurantId: string,
  assetType: 'logo' | 'cover',
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ downloadUrl: string; storagePath: string }> {
  const check = validateBrandingImageFile(file);
  if (!check.valid) {
    throw new AppServiceError(
      'invalid-branding-image',
      check.error || 'Please upload a JPG, PNG or WEBP image.'
    );
  }

  const optimized = await compressImageFile(
    file,
    assetType === 'logo'
      ? { maxWidth: 512, maxHeight: 512, quality: 0.88 }
      : { maxWidth: 1600, maxHeight: 900, quality: 0.84 }
  );

  const safeName = sanitizeFileName(optimized.name || `${assetType}.jpg`);
  const storagePath = `restaurants/${restaurantId}/branding/${assetType}/${Date.now()}-${safeName}`;
  return uploadFileWithProgress(storagePath, optimized, onProgress);
}

export async function uploadMenuScanSource(
  restaurantId: string,
  scanId: string,
  file: File,
  onProgress?: (percent: number) => void,
  timeoutMs: number = 5000
): Promise<{ downloadUrl: string; storagePath: string }> {
  const check = validateMenuScanFile(file);
  if (!check.valid) {
    throw new AppServiceError('invalid-scan-file', check.error || 'Invalid menu file.');
  }

  const safeName = sanitizeFileName(file.name || 'menu-source');
  const storagePath = `restaurants/${restaurantId}/menu-scans/${scanId}/source-${safeName}`;
  return uploadFileWithProgress(storagePath, file, onProgress, timeoutMs);
}

/**
 * Safely deletes an image stored in Firebase Storage by download URL.
 * Non-fatal if the object does not exist or is an external URL.
 */
export async function deleteStorageFileByUrl(fileUrl: string): Promise<void> {
  if (!fileUrl || !fileUrl.includes('firebasestorage')) return;
  try {
    const fileRef = ref(storage, fileUrl);
    await deleteObject(fileRef);
  } catch {
    // Gracefully ignore missing objects so Firestore mutations are never blocked
  }
}
