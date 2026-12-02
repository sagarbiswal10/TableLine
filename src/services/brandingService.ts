import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import type { BrandingAndThemeDraft, RestaurantTheme } from '../types/models';
import { DEFAULT_THEME, sanitizeSocialLinks, sanitizeTheme } from '../utils/themeUtils';
import { deleteStorageFileByUrl, uploadRestaurantBrandingImage } from './storageService';

export async function uploadRestaurantLogo(
  restaurantId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  const { downloadUrl } = await uploadRestaurantBrandingImage(
    restaurantId,
    'logo',
    file,
    onProgress
  );
  return downloadUrl;
}

export async function uploadRestaurantCover(
  restaurantId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  const { downloadUrl } = await uploadRestaurantBrandingImage(
    restaurantId,
    'cover',
    file,
    onProgress
  );
  return downloadUrl;
}

export interface SaveBrandingPreviousAssets {
  previousLogoUrl?: string;
  previousCoverImageUrl?: string;
}

/**
 * Atomically persists restaurant branding and theme settings across both the private tenant record
 * and the public customer storefront document.
 */
export async function saveRestaurantBrandingAndTheme(
  restaurantId: string,
  slug: string,
  draft: BrandingAndThemeDraft,
  previousAssets?: SaveBrandingPreviousAssets
): Promise<{ theme: RestaurantTheme }> {
  const cleanTheme = sanitizeTheme(draft.theme);
  const cleanSocialLinks = sanitizeSocialLinks(draft.socialLinks);
  const cleanTagline = draft.tagline.trim().slice(0, 140);
  const cleanLogoUrl = draft.logoUrl.trim().slice(0, 1000);
  const cleanCoverUrl = draft.coverImageUrl.trim().slice(0, 1000);

  const now = serverTimestamp();
  const payload = {
    logoUrl: cleanLogoUrl,
    coverImageUrl: cleanCoverUrl,
    tagline: cleanTagline,
    socialLinks: cleanSocialLinks,
    theme: cleanTheme,
    updatedAt: now,
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurantId), payload);
  batch.update(doc(db, 'publicRestaurants', slug), payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurantId}`);
  }

  // Non-blocking cleanup of superseded Firebase Storage assets after commit succeeds
  if (
    previousAssets?.previousLogoUrl &&
    previousAssets.previousLogoUrl !== cleanLogoUrl
  ) {
    void deleteStorageFileByUrl(previousAssets.previousLogoUrl);
  }
  if (
    previousAssets?.previousCoverImageUrl &&
    previousAssets.previousCoverImageUrl !== cleanCoverUrl
  ) {
    void deleteStorageFileByUrl(previousAssets.previousCoverImageUrl);
  }

  return { theme: cleanTheme };
}

/**
 * Atomically resets a restaurant's theme back to the default design without removing its logo or cover image.
 */
export async function resetRestaurantTheme(
  restaurantId: string,
  slug: string
): Promise<RestaurantTheme> {
  const cleanDefault = sanitizeTheme(DEFAULT_THEME);
  const now = serverTimestamp();
  const payload = {
    theme: cleanDefault,
    updatedAt: now,
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'restaurants', restaurantId), payload);
  batch.update(doc(db, 'publicRestaurants', slug), payload);

  try {
    await batch.commit();
    return cleanDefault;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurantId}`);
  }
}
