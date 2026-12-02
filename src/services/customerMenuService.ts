import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { mapFirebaseError } from '../utils/errorMapper';
import { generateSlug, isValidSlug } from '../utils/slug';
import type { MenuCategory, MenuItem, PublicRestaurant } from '../types/models';
import { getPublicMenuByRestaurantId } from './restaurantService';

export type CustomerMenuLoadResult =
  | {
      status: 'ready';
      restaurant: PublicRestaurant;
      categories: MenuCategory[];
      items: MenuItem[];
    }
  | { status: 'not-found' }
  | { status: 'unpublished' }
  | { status: 'error'; message: string };

const TABLE_TOKEN_PREFIX = 'tableline:table-token:';

/**
 * Stores a scanned QR table token silently in sessionStorage for future dine-in order submission
 * without surfacing the raw token to the customer UI.
 */
export function saveTableSessionToken(restaurantSlug: string, tableToken: string | null): void {
  if (typeof window === 'undefined' || !restaurantSlug || !tableToken) return;
  const cleaned = tableToken.trim().slice(0, 120);
  if (!cleaned) return;
  try {
    window.sessionStorage.setItem(`${TABLE_TOKEN_PREFIX}${restaurantSlug.toLowerCase()}`, cleaned);
  } catch {
    // Ignore storage quota or private browsing restrictions
  }
}

export function getTableSessionToken(restaurantSlug: string): string | null {
  if (typeof window === 'undefined' || !restaurantSlug) return null;
  try {
    return window.sessionStorage.getItem(`${TABLE_TOKEN_PREFIX}${restaurantSlug.toLowerCase()}`);
  } catch {
    return null;
  }
}

const MENU_LOAD_TIMEOUT_MS = 9000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('menu-load-timeout'));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/**
 * Loads the public customer storefront and published menu for a restaurant slug.
 * Distinguishes between non-existent slugs ("not-found") and unpublished restaurants ("unpublished")
 * without ever exposing private or unpublished menu records.
 */
export async function fetchPublicCustomerMenu(rawSlug: string): Promise<CustomerMenuLoadResult> {
  const normalizedSlug = generateSlug(rawSlug);
  if (!isValidSlug(normalizedSlug)) {
    return { status: 'not-found' };
  }

  let restaurant: PublicRestaurant | null = null;
  try {
    const snap = await withTimeout(
      getDoc(doc(db, 'publicRestaurants', normalizedSlug)),
      MENU_LOAD_TIMEOUT_MS
    );
    if (!snap.exists()) {
      return { status: 'not-found' };
    }
    restaurant = snap.data() as PublicRestaurant;
  } catch (err) {
    if (err instanceof Error && err.message === 'menu-load-timeout') {
      return {
        status: 'error',
        message:
          'This menu is taking longer than expected to load. Please check your connection and try again.',
      };
    }
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code).toLowerCase()
        : '';
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    // Firestore rules allow get on non-existent slugs and published slugs, and deny unpublished slugs
    if (code.includes('permission-denied') || msg.includes('permission')) {
      return { status: 'unpublished' };
    }
    const mapped = mapFirebaseError(
      err,
      'Unable to load this restaurant menu right now. Please try again.'
    );
    return { status: 'error', message: mapped.message };
  }

  if (!restaurant.isPublished) {
    return { status: 'unpublished' };
  }

  try {
    const menuData = await withTimeout(
      getPublicMenuByRestaurantId(restaurant.restaurantId),
      MENU_LOAD_TIMEOUT_MS
    );
    return {
      status: 'ready',
      restaurant,
      categories: menuData.categories,
      items: menuData.items,
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'menu-load-timeout') {
      return {
        status: 'error',
        message:
          'We found this restaurant, but its menu items timed out while loading. Please retry.',
      };
    }
    const mapped = mapFirebaseError(
      err,
      'We loaded the restaurant profile, but could not fetch the menu items. Please try again.'
    );
    return { status: 'error', message: mapped.message };
  }
}

export async function fetchPublicRestaurantBySlug(
  rawSlug: string
): Promise<PublicRestaurant | null> {
  const normalizedSlug = generateSlug(rawSlug);
  if (!isValidSlug(normalizedSlug)) return null;
  try {
    const snap = await withTimeout(
      getDoc(doc(db, 'publicRestaurants', normalizedSlug)),
      MENU_LOAD_TIMEOUT_MS
    );
    if (!snap.exists()) return null;
    const data = snap.data() as PublicRestaurant;
    return data.isPublished ? data : null;
  } catch {
    return null;
  }
}

export async function fetchPublicMenuItem(
  restaurantId: string,
  menuItemId: string
): Promise<MenuItem | null> {
  if (!restaurantId || !menuItemId) return null;
  try {
    const snap = await withTimeout(
      getDoc(doc(db, 'restaurants', restaurantId, 'menuItems', menuItemId)),
      MENU_LOAD_TIMEOUT_MS
    );
    if (!snap.exists()) return null;
    const data = snap.data() as MenuItem;
    if (data.restaurantId !== restaurantId) return null;
    return { ...data, id: snap.id };
  } catch {
    return null;
  }
}
