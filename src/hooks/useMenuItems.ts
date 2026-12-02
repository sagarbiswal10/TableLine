import { useCallback, useEffect, useState } from 'react';
import {
  bulkUpdateMenuItems,
  createMenuItem,
  deleteMenuItem,
  duplicateMenuItem,
  getMenuItems,
  reorderMenuItems,
  toggleMenuItemFlag,
  updateMenuItem,
  type BulkMenuItemAction,
} from '../services/menuService';
import type { MenuItem, MenuItemInput } from '../types/models';
import { mapFirebaseError } from '../utils/errorMapper';

export function useMenuItems(restaurantId: string | null) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!restaurantId) {
      setItems([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const list = await getMenuItems(restaurantId);
      setItems(list);
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not load menu items.');
      setError(mapped.message);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addItem = useCallback(
    async (input: MenuItemInput, preAllocatedId?: string) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      const categoryItems = items.filter((it) => it.categoryId === input.categoryId);
      const nextSortOrder =
        categoryItems.reduce((max, it) => Math.max(max, it.sortOrder), 0) + 10;
      const id = await createMenuItem(restaurantId, input, nextSortOrder, preAllocatedId);
      await reload();
      return id;
    },
    [restaurantId, items, reload]
  );

  const editItem = useCallback(
    async (menuItemId: string, input: MenuItemInput, previousImageUrl?: string) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      await updateMenuItem(restaurantId, menuItemId, input, previousImageUrl);
      await reload();
    },
    [restaurantId, reload]
  );

  const removeItem = useCallback(
    async (item: MenuItem) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      const sharedCount = item.imageUrl
        ? items.filter((it) => it.imageUrl === item.imageUrl).length
        : 0;
      await deleteMenuItem(restaurantId, item, sharedCount);
      setItems((prev) => prev.filter((it) => it.id !== item.id));
    },
    [restaurantId, items]
  );

  const duplicateItem = useCallback(
    async (source: MenuItem) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      const categoryItems = items.filter((it) => it.categoryId === source.categoryId);
      const nextSortOrder =
        categoryItems.reduce((max, it) => Math.max(max, it.sortOrder), 0) + 10;
      const id = await duplicateMenuItem(restaurantId, source, nextSortOrder);
      await reload();
      return id;
    },
    [restaurantId, items, reload]
  );

  const toggleFlag = useCallback(
    async (menuItemId: string, field: 'isAvailable' | 'isPublished', value: boolean) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      const previous = items;
      setItems((prev) =>
        prev.map((it) => (it.id === menuItemId ? { ...it, [field]: value } : it))
      );
      try {
        await toggleMenuItemFlag(restaurantId, menuItemId, field, value);
      } catch (err) {
        setItems(previous);
        throw err;
      }
    },
    [restaurantId, items]
  );

  const reorderCategoryItems = useCallback(
    async (categoryId: string, reorderedCategoryItems: MenuItem[]) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      const previous = items;
      const updatedMap = new Map(reorderedCategoryItems.map((it) => [it.id, it.sortOrder]));
      setItems((prev) =>
        prev
          .map((it) =>
            it.categoryId === categoryId && updatedMap.has(it.id)
              ? { ...it, sortOrder: updatedMap.get(it.id)! }
              : it
          )
          .sort((a, b) => a.sortOrder - b.sortOrder)
      );
      try {
        await reorderMenuItems(
          restaurantId,
          reorderedCategoryItems.map((it) => ({ id: it.id, sortOrder: it.sortOrder }))
        );
      } catch (err) {
        setItems(previous);
        throw err;
      }
    },
    [restaurantId, items]
  );

  const runBulkAction = useCallback(
    async (itemIds: string[], action: BulkMenuItemAction) => {
      if (!restaurantId || itemIds.length === 0) return;
      const previous = items;
      const targetSet = new Set(itemIds);
      setItems((prev) =>
        prev.map((it) => {
          if (!targetSet.has(it.id)) return it;
          if (action === 'publish') return { ...it, isPublished: true };
          if (action === 'unpublish') return { ...it, isPublished: false };
          if (action === 'markAvailable') return { ...it, isAvailable: true };
          if (action === 'markUnavailable') return { ...it, isAvailable: false };
          return it;
        })
      );
      try {
        await bulkUpdateMenuItems(restaurantId, itemIds, action);
      } catch (err) {
        setItems(previous);
        throw err;
      }
    },
    [restaurantId, items]
  );

  return {
    items,
    loading,
    error,
    reload,
    addItem,
    editItem,
    removeItem,
    duplicateItem,
    toggleFlag,
    reorderCategoryItems,
    runBulkAction,
  };
}
