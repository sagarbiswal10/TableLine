import { OrderStatus } from '../constants/roles';
import type { CartItem, MenuCategory, MenuItem } from '../types/models';
import { formatPrice } from './currency';
import { toEpochMs, type TimestampLike } from './orderLifecycle';

export type MenuSortOption = 'default' | 'price_asc' | 'price_desc';

export const FAVORITES_CATEGORY_ID = '__favorites__';
export const MAX_RECENTLY_VIEWED_ITEMS = 8;

export interface FilterAndSortMenuOptions {
  searchQuery: string;
  selectedCategoryId: string;
  favoriteIds?: ReadonlySet<string>;
  sortBy?: MenuSortOption;
}

/**
 * Pure deterministic menu search, category/favorites filter, and price sort.
 * Searches across item name, description, category name, and tags.
 */
export function filterAndSortMenuItems(
  publishedItems: readonly MenuItem[],
  categoriesById: ReadonlyMap<string, Pick<MenuCategory, 'id' | 'name'>>,
  options: FilterAndSortMenuOptions
): MenuItem[] {
  const q = options.searchQuery.trim().toLowerCase();
  const favs = options.favoriteIds;
  const selectedCat = options.selectedCategoryId || 'all';
  const sortBy = options.sortBy ?? 'default';

  const matched = publishedItems.filter((item) => {
    if (!item.isPublished) return false;

    if (selectedCat === FAVORITES_CATEGORY_ID) {
      if (!favs || !favs.has(item.id)) return false;
    } else if (selectedCat !== 'all' && item.categoryId !== selectedCat) {
      return false;
    }

    if (!q) return true;

    const catName = categoriesById.get(item.categoryId)?.name.toLowerCase() ?? '';
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      catName.includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  if (sortBy === 'price_asc') {
    return [...matched].sort((a, b) => a.price - b.price || a.sortOrder - b.sortOrder);
  }
  if (sortBy === 'price_desc') {
    return [...matched].sort((a, b) => b.price - a.price || a.sortOrder - b.sortOrder);
  }
  return [...matched].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Formats an estimated ready timestamp in the restaurant's timezone (e.g., "8:35 PM").
 */
export function formatReadyAroundTime(
  estimatedReadyAt: TimestampLike,
  timezone?: string | null
): string | null {
  const ms = toEpochMs(estimatedReadyAt);
  if (ms === null) return null;

  const date = new Date(ms);
  const safeTz = (timezone || '').trim() || 'Asia/Kolkata';

  try {
    return new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: safeTz,
    }).format(date);
  } catch {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(date);
    } catch {
      return null;
    }
  }
}

/**
 * Builds a clear, customer-friendly price change notice comparing previous cart items
 * against freshly validated menu items.
 * Example (single item changed): "Price updated from ₹180 to ₹220. Please review your cart."
 */
export function buildPriceChangeNotice(
  previousItems: readonly CartItem[],
  refreshedItems: readonly CartItem[],
  currency: string = 'INR'
): string {
  const diffs: Array<{ name: string; oldPrice: number; newPrice: number }> = [];

  for (let i = 0; i < refreshedItems.length; i += 1) {
    const refreshed = refreshedItems[i];
    const prev =
      previousItems.find((p) => p.cartItemId === refreshed.cartItemId) ??
      previousItems[i];
    if (!prev) continue;

    if (Math.abs(prev.unitPrice - refreshed.unitPrice) > 0.009) {
      diffs.push({
        name: refreshed.name,
        oldPrice: prev.unitPrice,
        newPrice: refreshed.unitPrice,
      });
    }
  }

  if (diffs.length === 1) {
    const d = diffs[0];
    return `Price updated from ${formatPrice(d.oldPrice, currency)} to ${formatPrice(
      d.newPrice,
      currency
    )}. Please review your cart.`;
  }

  return 'Some item prices have changed. Please review your cart.';
}

export interface OrderSnapshotForDiff {
  status: OrderStatus;
  preparationTimeMinutes: number | null;
  estimatedReadyAtMs: number | null;
}

export interface LiveOrderUpdateNotification {
  tone: 'info' | 'warning' | 'success' | 'error';
  message: string;
}

/**
 * Detects meaningful live kitchen updates between consecutive Firestore order snapshots
 * so the customer receives a clear, non-intrusive in-app notification.
 */
export function detectLiveOrderUpdateNotification(
  previous: OrderSnapshotForDiff | null,
  next: OrderSnapshotForDiff
): LiveOrderUpdateNotification | null {
  if (!previous) return null;

  if (previous.status !== next.status) {
    switch (next.status) {
      case OrderStatus.CONFIRMED:
        return { tone: 'info', message: 'Order accepted' };
      case OrderStatus.PREPARING:
        return { tone: 'info', message: 'Your order is now being prepared' };
      case OrderStatus.READY:
        return { tone: 'success', message: 'Your order is ready!' };
      case OrderStatus.COMPLETED:
        return { tone: 'success', message: 'Your order has been completed.' };
      case OrderStatus.CANCELLED:
        return { tone: 'error', message: 'Your order has been cancelled.' };
      default:
        return null;
    }
  }

  // Same status (PREPARING): detect kitchen prep time adjustment
  if (next.status === OrderStatus.PREPARING) {
    const readyChanged =
      previous.estimatedReadyAtMs !== null &&
      next.estimatedReadyAtMs !== null &&
      Math.abs(previous.estimatedReadyAtMs - next.estimatedReadyAtMs) >= 15_000;

    const durationChanged =
      previous.preparationTimeMinutes !== next.preparationTimeMinutes &&
      next.preparationTimeMinutes !== null;

    if (readyChanged || durationChanged) {
      const mins = next.preparationTimeMinutes;
      return {
        tone: 'warning',
        message:
          mins !== null
            ? `Preparation time has been updated to ${mins} minutes.`
            : 'Preparation time has been updated.',
      };
    }
  }

  return null;
}

/**
 * Pure helper for toggling an item ID in a deduplicated favorites list.
 */
export function toggleFavoriteIdList(existing: readonly string[], itemId: string): string[] {
  const clean = itemId.trim();
  if (!clean) return [...existing];
  if (existing.includes(clean)) {
    return existing.filter((id) => id !== clean);
  }
  return [clean, ...existing];
}

/**
 * Pure helper for prepending an item ID to a bounded recently-viewed list (default max 8).
 */
export function appendRecentlyViewedId(
  existing: readonly string[],
  itemId: string,
  maxItems: number = MAX_RECENTLY_VIEWED_ITEMS
): string[] {
  const clean = itemId.trim();
  if (!clean) return [...existing];
  const deduped = existing.filter((id) => id !== clean);
  return [clean, ...deduped].slice(0, Math.max(1, maxItems));
}
