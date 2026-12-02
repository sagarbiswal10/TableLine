import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit as fbLimit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AppServiceError, handleFirestoreError, OperationType } from '../lib/firestoreError';
import { VALIDATION_LIMITS } from '../constants/defaults';
import type { MenuCategory, MenuCategoryInput } from '../types/models';
import { deleteStorageFileByUrl } from './storageService';

function sanitizeCategoryFields(input: MenuCategoryInput) {
  const name = input.name.trim().slice(0, VALIDATION_LIMITS.CATEGORY_NAME_MAX);
  if (!name) {
    throw new AppServiceError('validation-error', 'Category name is required.');
  }
  return {
    name,
    description: (input.description || '').trim().slice(0, VALIDATION_LIMITS.CATEGORY_DESC_MAX),
    imageUrl: (input.imageUrl || '').trim().slice(0, VALIDATION_LIMITS.URL_MAX),
    isActive: Boolean(input.isActive),
    isPublished: Boolean(input.isPublished),
  };
}

export async function getCategories(restaurantId: string): Promise<MenuCategory[]> {
  const path = `restaurants/${restaurantId}/categories`;
  try {
    const q = query(
      collection(db, 'restaurants', restaurantId, 'categories'),
      where('restaurantId', '==', restaurantId),
      fbLimit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MenuCategory)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function generateCategoryId(restaurantId: string): string {
  return doc(collection(db, 'restaurants', restaurantId, 'categories')).id;
}

export async function createCategory(
  restaurantId: string,
  input: MenuCategoryInput,
  existingSortOrder: number,
  preAllocatedId?: string
): Promise<string> {
  const clean = sanitizeCategoryFields(input);
  const categoryRef = preAllocatedId
    ? doc(db, 'restaurants', restaurantId, 'categories', preAllocatedId)
    : doc(collection(db, 'restaurants', restaurantId, 'categories'));
  const path = `restaurants/${restaurantId}/categories/${categoryRef.id}`;

  const now = serverTimestamp();
  try {
    await setDoc(categoryRef, {
      id: categoryRef.id,
      restaurantId,
      name: clean.name,
      description: clean.description,
      imageUrl: clean.imageUrl,
      sortOrder: input.sortOrder ?? existingSortOrder,
      isActive: clean.isActive,
      isPublished: clean.isPublished,
      createdAt: now,
      updatedAt: now,
    });
    return categoryRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCategory(
  restaurantId: string,
  categoryId: string,
  input: MenuCategoryInput,
  previousImageUrl?: string
): Promise<void> {
  const clean = sanitizeCategoryFields(input);
  const path = `restaurants/${restaurantId}/categories/${categoryId}`;
  const categoryRef = doc(db, 'restaurants', restaurantId, 'categories', categoryId);

  const payload: Record<string, unknown> = {
    name: clean.name,
    description: clean.description,
    imageUrl: clean.imageUrl,
    isActive: clean.isActive,
    isPublished: clean.isPublished,
    updatedAt: serverTimestamp(),
  };

  if (typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)) {
    payload.sortOrder = Math.max(0, Math.round(input.sortOrder));
  }

  try {
    await updateDoc(categoryRef, payload);
    if (previousImageUrl && previousImageUrl !== clean.imageUrl) {
      void deleteStorageFileByUrl(previousImageUrl);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategory(
  restaurantId: string,
  category: MenuCategory,
  itemCountInCategory: number
): Promise<void> {
  if (itemCountInCategory > 0) {
    throw new AppServiceError(
      'category-not-empty',
      'This category contains menu items. Move or remove the items before deleting.'
    );
  }

  const path = `restaurants/${restaurantId}/categories/${category.id}`;
  try {
    await deleteDoc(doc(db, 'restaurants', restaurantId, 'categories', category.id));
    if (category.imageUrl) {
      void deleteStorageFileByUrl(category.imageUrl);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderCategories(
  restaurantId: string,
  orderedCategories: Pick<MenuCategory, 'id' | 'sortOrder'>[]
): Promise<void> {
  if (orderedCategories.length === 0) return;

  const path = `restaurants/${restaurantId}/categories`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  for (const cat of orderedCategories) {
    const ref = doc(db, 'restaurants', restaurantId, 'categories', cat.id);
    batch.update(ref, {
      sortOrder: cat.sortOrder,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
