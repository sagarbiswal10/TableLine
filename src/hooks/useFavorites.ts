import { useCallback, useEffect, useMemo, useState } from 'react';
import { favoriteService } from '../services/favoriteService';

/**
 * Manages restaurant-scoped local Favorites and Recently Viewed item IDs.
 * Stored strictly on the customer's device (localStorage), never in Firestore.
 */
export function useFavorites(restaurantId: string | null) {
  const [favoriteList, setFavoriteList] = useState<string[]>(() =>
    restaurantId ? favoriteService.getFavorites(restaurantId) : []
  );
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    restaurantId ? favoriteService.getRecentlyViewed(restaurantId) : []
  );

  useEffect(() => {
    if (!restaurantId) {
      setFavoriteList([]);
      setRecentlyViewedIds([]);
      return;
    }
    setFavoriteList(favoriteService.getFavorites(restaurantId));
    setRecentlyViewedIds(favoriteService.getRecentlyViewed(restaurantId));
  }, [restaurantId]);

  const favoriteIds = useMemo(() => new Set(favoriteList), [favoriteList]);

  const toggleFavorite = useCallback(
    (menuItemId: string): boolean => {
      if (!restaurantId) return false;
      const next = favoriteService.toggleFavorite(restaurantId, menuItemId);
      setFavoriteList(next);
      return next.includes(menuItemId);
    },
    [restaurantId]
  );

  const isFavorite = useCallback(
    (menuItemId: string): boolean => favoriteIds.has(menuItemId),
    [favoriteIds]
  );

  const recordViewed = useCallback(
    (menuItemId: string) => {
      if (!restaurantId) return;
      const next = favoriteService.recordRecentlyViewed(restaurantId, menuItemId);
      setRecentlyViewedIds(next);
    },
    [restaurantId]
  );

  return {
    favoriteIds,
    favoriteCount: favoriteList.length,
    isFavorite,
    toggleFavorite,
    recentlyViewedIds,
    recordViewed,
  };
}
