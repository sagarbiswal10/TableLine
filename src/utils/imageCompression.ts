import { IMAGE_UPLOAD_CONSTRAINTS } from '../constants/defaults';

export interface ImageCompressionOptions {
  maxWidth: number;
  maxHeight: number;
  quality?: number;
}

export interface BrandingImageValidationResult {
  valid: boolean;
  error?: string;
}

export function validateBrandingImageFile(file: {
  type: string;
  size: number;
  name?: string;
}): BrandingImageValidationResult {
  if (!file) {
    return { valid: false, error: 'Please upload a JPG, PNG or WEBP image.' };
  }
  const allowed: readonly string[] = IMAGE_UPLOAD_CONSTRAINTS.ALLOWED_TYPES;
  if (!allowed.includes(file.type)) {
    return { valid: false, error: 'Please upload a JPG, PNG or WEBP image.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected image file is empty.' };
  }
  if (file.size > IMAGE_UPLOAD_CONSTRAINTS.MAX_SIZE_BYTES) {
    return { valid: false, error: 'Image must be 5 MB or smaller.' };
  }
  return { valid: true };
}

/**
 * Optimizes an uploaded image client-side via Canvas to keep storefront pages fast on mobile networks.
 * Preserves PNG transparency when PNG is uploaded; falls back cleanly to original File if Canvas is unavailable.
 */
export async function compressImageFile(
  file: File,
  options: ImageCompressionOptions
): Promise<File> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof createImageBitmap === 'undefined'
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;

    const scale = Math.min(1, options.maxWidth / width, options.maxHeight / height);
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    // Skip re-encoding if image is already small and compact
    if (scale === 1 && file.size <= 250 * 1024) {
      bitmap.close();
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();

    const outputMime =
      file.type === 'image/png'
        ? 'image/png'
        : file.type === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg';

    const quality = outputMime === 'image/png' ? undefined : (options.quality ?? 0.84);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), outputMime, quality);
    });

    if (!blob || blob.size === 0 || blob.size >= file.size) {
      return file;
    }

    return new File([blob], file.name, {
      type: outputMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
