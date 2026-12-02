import { useCallback, useEffect, useState } from 'react';
import {
  createCategory,
  deleteCategory,
  getCategories,
  reorderCategories,
  updateCategory,
} from '../services/categoryService';
import type { MenuCategory, MenuCategoryInput } from '../types/models';
import { mapFirebaseError } from '../utils/errorMapper';

export function useCategories(restaurantId: string | null) {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!restaurantId) {
      setCategories([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const list = await getCategories(restaurantId);
      setCategories(list);
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not load menu categories.');
      setError(mapped.message);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addCategory = useCallback(
    async (input: MenuCategoryInput, preAllocatedId?: string) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      const nextSortOrder =
        categories.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 10;
      const id = await createCategory(restaurantId, input, nextSortOrder, preAllocatedId);
      await reload();
      return id;
    },
    [restaurantId, categories, reload]
  );

  const editCategory = useCallback(
    async (categoryId: string, input: MenuCategoryInput, previousImageUrl?: string) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      await updateCategory(restaurantId, categoryId, input, previousImageUrl);
      await reload();
    },
    [restaurantId, reload]
  );

  const removeCategory = useCallback(
    async (category: MenuCategory, itemCountInCategory: number) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      await deleteCategory(restaurantId, category, itemCountInCategory);
      setCategories((prev) => prev.filter((c) => c.id !== category.id));
    },
    [restaurantId]
  );

  const reorder = useCallback(
    async (reorderedList: MenuCategory[]) => {
      if (!restaurantId) throw new Error('No restaurant selected.');
      const previous = categories;
      setCategories(reorderedList);
      try {
        await reorderCategories(
          restaurantId,
          reorderedList.map((c) => ({ id: c.id, sortOrder: c.sortOrder }))
        );
      } catch (err) {
        setCategories(previous);
        throw err;
      }
    },
    [restaurantId, categories]
  );

  return {
    categories,
    loading,
    error,
    reload,
    addCategory,
    editCategory,
    removeCategory,
    reorder,
  };
}
