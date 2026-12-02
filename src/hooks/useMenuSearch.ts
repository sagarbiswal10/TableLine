import { useMemo, useState } from 'react';
import type { MenuCategory, MenuItem } from '../types/models';
import {
  FAVORITES_CATEGORY_ID,
  filterAndSortMenuItems,
  type MenuSortOption,
} from '../utils/customerMenuUtils';

export interface UseMenuSearchOptions {
  publishedItems: readonly MenuItem[];
  visibleCategories: readonly MenuCategory[];
  searchQuery: string;
  selectedCategoryId: string;
  favoriteIds?: ReadonlySet<string>;
}

export function useMenuSearch({
  publishedItems,
  visibleCategories,
  searchQuery,
  selectedCategoryId,
  favoriteIds,
}: UseMenuSearchOptions) {
  const [sortBy, setSortBy] = useState<MenuSortOption>('default');

  const categoriesById = useMemo(
    () => new Map(visibleCategories.map((c) => [c.id, c])),
    [visibleCategories]
  );

  const filteredItems = useMemo(
    () =>
      filterAndSortMenuItems(publishedItems, categoriesById, {
        searchQuery,
        selectedCategoryId,
        favoriteIds,
        sortBy,
      }),
    [publishedItems, categoriesById, searchQuery, selectedCategoryId, favoriteIds, sortBy]
  );

  const groupedSections = useMemo(() => {
    // When sorting by price or filtering favorites, preserve the sorted order cleanly
    if (selectedCategoryId === FAVORITES_CATEGORY_ID) {
      if (filteredItems.length === 0) return [];
      return [
        {
          category: {
            id: FAVORITES_CATEGORY_ID,
            restaurantId: publishedItems[0]?.restaurantId ?? '',
            name: 'Your Favorites',
            description: 'Dishes you saved on this device.',
            sortOrder: -1,
            isActive: true,
            isPublished: true,
            createdAt: null,
            updatedAt: null,
          } as MenuCategory,
          items: filteredItems,
        },
      ];
    }

    const targetCats =
      selectedCategoryId === 'all'
        ? visibleCategories
        : visibleCategories.filter((c) => c.id === selectedCategoryId);

    return targetCats
      .map((category) => {
        const catItems = filteredItems.filter((it) => it.categoryId === category.id);
        return {
          category,
          items: catItems,
        };
      })
      .filter((section) => section.items.length > 0);
  }, [visibleCategories, filteredItems, selectedCategoryId, publishedItems]);

  return {
    sortBy,
    setSortBy,
    filteredItems,
    groupedSections,
    showSortControl: publishedItems.length >= 4,
  };
}
