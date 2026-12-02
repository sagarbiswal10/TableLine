import {
  MAX_RECENTLY_VIEWED_ITEMS,
  appendRecentlyViewedId,
  toggleFavoriteIdList,
} from '../utils/customerMenuUtils';

const FAVORITES_KEY_PREFIX = 'tableline:favorites:v1:';
const RECENTLY_VIEWED_KEY_PREFIX = 'tableline:recent-items:v1:';

function readStringArray(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  } catch {
    return [];
  }
}

function writeStringArray(key: string, values: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

/**
 * Local-only restaurant-scoped Favorites & Recently Viewed storage.
 * Strictly keyed by restaurantId so one restaurant's items never appear in another.
 * Never written to Firestore.
 */
export const favoriteService = {
  getFavorites(restaurantId: string): string[] {
    if (!restaurantId) return [];
    return readStringArray(`${FAVORITES_KEY_PREFIX}${restaurantId}`);
  },

  toggleFavorite(restaurantId: string, menuItemId: string): string[] {
    if (!restaurantId || !menuItemId) return [];
    const current = readStringArray(`${FAVORITES_KEY_PREFIX}${restaurantId}`);
    const next = toggleFavoriteIdList(current, menuItemId);
    writeStringArray(`${FAVORITES_KEY_PREFIX}${restaurantId}`, next);
    return next;
  },

  getRecentlyViewed(restaurantId: string): string[] {
    if (!restaurantId) return [];
    return readStringArray(`${RECENTLY_VIEWED_KEY_PREFIX}${restaurantId}`).slice(
      0,
      MAX_RECENTLY_VIEWED_ITEMS
    );
  },

  recordRecentlyViewed(restaurantId: string, menuItemId: string): string[] {
    if (!restaurantId || !menuItemId) return [];
    const current = readStringArray(`${RECENTLY_VIEWED_KEY_PREFIX}${restaurantId}`);
    const next = appendRecentlyViewedId(current, menuItemId, MAX_RECENTLY_VIEWED_ITEMS);
    writeStringArray(`${RECENTLY_VIEWED_KEY_PREFIX}${restaurantId}`, next);
    return next;
  },
};
