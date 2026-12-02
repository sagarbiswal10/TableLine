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
import type {
  MenuItem,
  MenuItemAddOn,
  MenuItemInput,
  MenuItemVariantGroup,
} from '../types/models';
import { deleteStorageFileByUrl } from './storageService';

function sanitizeVariants(variants: MenuItemVariantGroup[]): MenuItemVariantGroup[] {
  return (variants || [])
    .slice(0, VALIDATION_LIMITS.MAX_VARIANTS)
    .map((group, idx) => ({
      id: (group.id || `vg-${idx + 1}`).slice(0, 64),
      name: group.name.trim().slice(0, 60) || 'Option',
      required: Boolean(group.required),
      options: (group.options || [])
        .map((opt) => ({
          name: opt.name.trim().slice(0, 60),
          price:
            Number.isFinite(Number(opt.price)) && Number(opt.price) >= 0
              ? Math.min(VALIDATION_LIMITS.MAX_PRICE, Math.round(Number(opt.price) * 100) / 100)
              : 0,
        }))
        .filter((opt) => opt.name.length > 0),
    }))
    .filter((group) => group.options.length > 0);
}

function sanitizeAddOns(addOns: MenuItemAddOn[]): MenuItemAddOn[] {
  return (addOns || [])
    .slice(0, VALIDATION_LIMITS.MAX_ADDONS)
    .map((addon, idx) => ({
      id: (addon.id || `ao-${idx + 1}`).slice(0, 64),
      name: addon.name.trim().slice(0, 80),
      price:
        Number.isFinite(Number(addon.price)) && Number(addon.price) >= 0
          ? Math.min(VALIDATION_LIMITS.MAX_PRICE, Math.round(Number(addon.price) * 100) / 100)
          : 0,
      required: Boolean(addon.required),
    }))
    .filter((addon) => addon.name.length > 0);
}

function sanitizeTags(tags: string[]): string[] {
  return Array.from(
    new Set(
      (tags || [])
        .map((t) => t.trim().slice(0, VALIDATION_LIMITS.TAG_MAX_LEN))
        .filter(Boolean)
    )
  ).slice(0, VALIDATION_LIMITS.MAX_TAGS);
}

function sanitizeMenuItemFields(input: MenuItemInput) {
  const name = input.name.trim().slice(0, VALIDATION_LIMITS.ITEM_NAME_MAX);
  if (!name) {
    throw new AppServiceError('validation-error', 'Item name is required.');
  }
  if (!input.categoryId) {
    throw new AppServiceError('validation-error', 'Please select a category for this item.');
  }

  const numericPrice = Number(input.price);
  if (!Number.isFinite(numericPrice) || numericPrice < 0 || numericPrice > VALIDATION_LIMITS.MAX_PRICE) {
    throw new AppServiceError('validation-error', 'Enter a valid numeric price.');
  }

  return {
    categoryId: input.categoryId,
    name,
    description: (input.description || '').trim().slice(0, VALIDATION_LIMITS.ITEM_DESC_MAX),
    price: Math.round(numericPrice * 100) / 100,
    imageUrl: (input.imageUrl || '').trim().slice(0, VALIDATION_LIMITS.URL_MAX),
    isVegetarian: Boolean(input.isVegetarian),
    isVegan: Boolean(input.isVegan),
    isSpicy: Boolean(input.isSpicy),
    isAvailable: Boolean(input.isAvailable),
    isPublished: Boolean(input.isPublished),
    featured: Boolean(input.featured),
    variants: sanitizeVariants(input.variants),
    addOns: sanitizeAddOns(input.addOns),
    tags: sanitizeTags(input.tags),
  };
}

export function generateMenuItemId(restaurantId: string): string {
  return doc(collection(db, 'restaurants', restaurantId, 'menuItems')).id;
}

export async function getMenuItems(restaurantId: string): Promise<MenuItem[]> {
  const path = `restaurants/${restaurantId}/menuItems`;
  try {
    const q = query(
      collection(db, 'restaurants', restaurantId, 'menuItems'),
      where('restaurantId', '==', restaurantId),
      fbLimit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MenuItem)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMenuItem(
  restaurantId: string,
  input: MenuItemInput,
  defaultSortOrder: number,
  preAllocatedId?: string
): Promise<string> {
  const clean = sanitizeMenuItemFields(input);
  const itemRef = preAllocatedId
    ? doc(db, 'restaurants', restaurantId, 'menuItems', preAllocatedId)
    : doc(collection(db, 'restaurants', restaurantId, 'menuItems'));
  const path = `restaurants/${restaurantId}/menuItems/${itemRef.id}`;

  const now = serverTimestamp();
  try {
    await setDoc(itemRef, {
      id: itemRef.id,
      restaurantId,
      ...clean,
      sortOrder: input.sortOrder ?? defaultSortOrder,
      createdAt: now,
      updatedAt: now,
    });
    return itemRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMenuItem(
  restaurantId: string,
  menuItemId: string,
  input: MenuItemInput,
  previousImageUrl?: string
): Promise<void> {
  const clean = sanitizeMenuItemFields(input);
  const path = `restaurants/${restaurantId}/menuItems/${menuItemId}`;
  const itemRef = doc(db, 'restaurants', restaurantId, 'menuItems', menuItemId);

  const payload: Record<string, unknown> = {
    ...clean,
    updatedAt: serverTimestamp(),
  };

  if (typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)) {
    payload.sortOrder = Math.max(0, Math.round(input.sortOrder));
  }

  try {
    await updateDoc(itemRef, payload);
    if (previousImageUrl && previousImageUrl !== clean.imageUrl) {
      void deleteStorageFileByUrl(previousImageUrl);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleMenuItemFlag(
  restaurantId: string,
  menuItemId: string,
  field: 'isAvailable' | 'isPublished',
  value: boolean
): Promise<void> {
  const path = `restaurants/${restaurantId}/menuItems/${menuItemId}`;
  try {
    await updateDoc(doc(db, 'restaurants', restaurantId, 'menuItems', menuItemId), {
      [field]: value,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateMenuItem(
  restaurantId: string,
  source: MenuItem,
  nextSortOrder: number
): Promise<string> {
  const itemRef = doc(collection(db, 'restaurants', restaurantId, 'menuItems'));
  const path = `restaurants/${restaurantId}/menuItems/${itemRef.id}`;
  const copyName = `${source.name} (Copy)`.slice(0, VALIDATION_LIMITS.ITEM_NAME_MAX);
  const now = serverTimestamp();

  try {
    await setDoc(itemRef, {
      id: itemRef.id,
      restaurantId,
      categoryId: source.categoryId,
      name: copyName,
      description: source.description,
      price: source.price,
      imageUrl: source.imageUrl,
      isVegetarian: source.isVegetarian,
      isVegan: source.isVegan,
      isSpicy: source.isSpicy,
      isAvailable: source.isAvailable,
      isPublished: false, // Duplicate starts safely as Draft
      featured: source.featured,
      sortOrder: nextSortOrder,
      variants: source.variants,
      addOns: source.addOns,
      tags: source.tags,
      createdAt: now,
      updatedAt: now,
    });
    return itemRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMenuItem(
  restaurantId: string,
  item: MenuItem,
  sharedImageUrlCount: number = 1
): Promise<void> {
  const path = `restaurants/${restaurantId}/menuItems/${item.id}`;
  try {
    await deleteDoc(doc(db, 'restaurants', restaurantId, 'menuItems', item.id));
    // Delete associated image in Storage only if no other duplicated item references it
    if (item.imageUrl && sharedImageUrlCount <= 1) {
      void deleteStorageFileByUrl(item.imageUrl);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderMenuItems(
  restaurantId: string,
  orderedItems: Pick<MenuItem, 'id' | 'sortOrder'>[]
): Promise<void> {
  if (orderedItems.length === 0) return;

  const path = `restaurants/${restaurantId}/menuItems`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  for (const item of orderedItems) {
    const ref = doc(db, 'restaurants', restaurantId, 'menuItems', item.id);
    batch.update(ref, {
      sortOrder: item.sortOrder,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type BulkMenuItemAction =
  | 'publish'
  | 'unpublish'
  | 'markAvailable'
  | 'markUnavailable';

export async function bulkUpdateMenuItems(
  restaurantId: string,
  itemIds: string[],
  action: BulkMenuItemAction
): Promise<void> {
  if (itemIds.length === 0) return;

  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (action === 'publish') patch.isPublished = true;
  if (action === 'unpublish') patch.isPublished = false;
  if (action === 'markAvailable') patch.isAvailable = true;
  if (action === 'markUnavailable') patch.isAvailable = false;

  const path = `restaurants/${restaurantId}/menuItems`;
  const batch = writeBatch(db);
  for (const id of itemIds) {
    batch.update(doc(db, 'restaurants', restaurantId, 'menuItems', id), patch);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
