import type { CartItem, RestaurantCart } from '../types/models';
import { computeCartTotals } from '../utils/cartPricing';

const CART_KEY_PREFIX = 'cart_';
const ACTIVE_CART_POINTER_KEY = 'tableline:active-cart-key:v1';
export const CART_UPDATED_EVENT = 'tableline:cart-updated';

export interface CartContextMeta {
  restaurantId: string;
  restaurantSlug: string;
  restaurantName: string;
  tableId: string | null;
  tableNumber: number | null;
  tableName: string | null;
  qrToken: string | null;
  currency: string;
}

export interface CartRestaurantConflict {
  hasConflict: boolean;
  existingRestaurantId: string | null;
  existingRestaurantName: string | null;
  existingRestaurantSlug: string | null;
  existingItemCount: number;
}

export function buildCartStorageKey(restaurantId: string, tableId: string | null): string {
  const safeTable = tableId && tableId.trim() ? tableId.trim() : 'browse';
  return `${CART_KEY_PREFIX}${restaurantId}_${safeTable}`;
}

function roundMoney(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

function normalizeCartItem(raw: unknown): CartItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Partial<CartItem>;
  if (
    typeof entry.cartItemId !== 'string' ||
    typeof entry.menuItemId !== 'string' ||
    typeof entry.name !== 'string' ||
    typeof entry.quantity !== 'number' ||
    !Number.isFinite(entry.quantity) ||
    entry.quantity <= 0
  ) {
    return null;
  }
  const safeQty = Math.max(1, Math.min(99, Math.floor(entry.quantity)));
  const unitPrice = roundMoney(Number(entry.unitPrice ?? entry.basePrice ?? 0));
  const itemTotal = roundMoney(unitPrice * safeQty);
  const selectedVariants = Array.isArray(entry.selectedVariants)
    ? entry.selectedVariants
    : [];
  const selectedAddOns = Array.isArray(entry.selectedAddOns) ? entry.selectedAddOns : [];
  const selectedVariant =
    entry.selectedVariant && typeof entry.selectedVariant === 'object'
      ? entry.selectedVariant
      : selectedVariants.length > 0
      ? {
          id: selectedVariants.map((v) => `${v.groupId}:${v.optionName}`).join('|'),
          name: selectedVariants.map((v) => v.optionName).join(' / '),
          price: roundMoney(
            selectedVariants.reduce((sum, v) => sum + roundMoney(v.price), 0)
          ),
        }
      : null;

  return {
    cartItemId: entry.cartItemId,
    menuItemId: entry.menuItemId,
    categoryId: typeof entry.categoryId === 'string' ? entry.categoryId : '',
    name: entry.name,
    imageUrl: typeof entry.imageUrl === 'string' ? entry.imageUrl : '',
    basePrice: roundMoney(Number(entry.basePrice ?? unitPrice)),
    selectedVariant,
    selectedVariants,
    selectedAddOns,
    quantity: safeQty,
    specialInstructions:
      typeof entry.specialInstructions === 'string' ? entry.specialInstructions : '',
    unitPrice,
    itemTotal,
    lineTotal: itemTotal,
  };
}

function emitCartUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CART_UPDATED_EVENT));
  }
}

function readCartByStorageKey(storageKey: string): RestaurantCart | null {
  if (typeof window === 'undefined' || !storageKey) return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RestaurantCart>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.restaurantId !== 'string' ||
      !parsed.restaurantId
    ) {
      return null;
    }

    const items = Array.isArray(parsed.items)
      ? parsed.items.map(normalizeCartItem).filter((x): x is CartItem => x !== null)
      : [];
    const totals = computeCartTotals(items);

    return {
      restaurantId: parsed.restaurantId,
      restaurantSlug:
        typeof parsed.restaurantSlug === 'string' ? parsed.restaurantSlug : '',
      restaurantName:
        typeof parsed.restaurantName === 'string' ? parsed.restaurantName : '',
      tableId: typeof parsed.tableId === 'string' && parsed.tableId ? parsed.tableId : null,
      tableNumber:
        typeof parsed.tableNumber === 'number' && Number.isInteger(parsed.tableNumber)
          ? parsed.tableNumber
          : null,
      tableName:
        typeof parsed.tableName === 'string' && parsed.tableName ? parsed.tableName : null,
      qrToken: typeof parsed.qrToken === 'string' && parsed.qrToken ? parsed.qrToken : null,
      currency:
        typeof parsed.currency === 'string' && parsed.currency ? parsed.currency : 'INR',
      items,
      subtotal: totals.subtotal,
      itemCount: totals.totalItemCount,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function writeCartRecord(storageKey: string, cart: RestaurantCart): RestaurantCart {
  if (typeof window === 'undefined') return cart;
  try {
    if (cart.items.length === 0) {
      window.localStorage.removeItem(storageKey);
      const activeKey = window.localStorage.getItem(ACTIVE_CART_POINTER_KEY);
      if (activeKey === storageKey) {
        window.localStorage.removeItem(ACTIVE_CART_POINTER_KEY);
      }
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(cart));
      window.localStorage.setItem(ACTIVE_CART_POINTER_KEY, storageKey);
    }
  } catch {
    // Ignore storage quota / private mode restrictions gracefully
  }
  emitCartUpdated();
  return cart;
}

function buildCartObject(context: CartContextMeta, items: CartItem[]): RestaurantCart {
  const totals = computeCartTotals(items);
  return {
    restaurantId: context.restaurantId,
    restaurantSlug: context.restaurantSlug,
    restaurantName: context.restaurantName,
    tableId: context.tableId || null,
    tableNumber: context.tableNumber ?? null,
    tableName: context.tableName || null,
    qrToken: context.qrToken || null,
    currency: context.currency || 'INR',
    items,
    subtotal: totals.subtotal,
    itemCount: totals.totalItemCount,
    updatedAt: Date.now(),
  };
}

export function getActiveCart(): RestaurantCart | null {
  if (typeof window === 'undefined') return null;
  try {
    const activeKey = window.localStorage.getItem(ACTIVE_CART_POINTER_KEY);
    if (!activeKey) return null;
    const cart = readCartByStorageKey(activeKey);
    if (!cart || cart.items.length === 0) {
      window.localStorage.removeItem(ACTIVE_CART_POINTER_KEY);
      return null;
    }
    return cart;
  } catch {
    return null;
  }
}

export function getCart(
  restaurantId: string,
  tableId: string | null = null
): RestaurantCart | null {
  if (!restaurantId) return null;
  const key = buildCartStorageKey(restaurantId, tableId);
  const direct = readCartByStorageKey(key);
  if (direct && direct.items.length > 0) return direct;

  // If browsing with a verified tableId, check if active cart belongs to same restaurant & same table
  const active = getActiveCart();
  if (active && active.restaurantId === restaurantId && active.tableId === (tableId || null)) {
    return active;
  }
  return null;
}

export function checkRestaurantConflict(
  targetRestaurantId: string
): CartRestaurantConflict {
  const active = getActiveCart();
  if (!active || active.items.length === 0 || active.restaurantId === targetRestaurantId) {
    return {
      hasConflict: false,
      existingRestaurantId: null,
      existingRestaurantName: null,
      existingRestaurantSlug: null,
      existingItemCount: 0,
    };
  }
  return {
    hasConflict: true,
    existingRestaurantId: active.restaurantId,
    existingRestaurantName: active.restaurantName || 'another restaurant',
    existingRestaurantSlug: active.restaurantSlug || null,
    existingItemCount: active.itemCount,
  };
}

export function clearActiveCart(): void {
  if (typeof window === 'undefined') return;
  try {
    const activeKey = window.localStorage.getItem(ACTIVE_CART_POINTER_KEY);
    if (activeKey) {
      window.localStorage.removeItem(activeKey);
    }
    window.localStorage.removeItem(ACTIVE_CART_POINTER_KEY);
  } catch {
    // Ignore restricted storage environments
  }
  emitCartUpdated();
}

export function clearCart(restaurantId: string, tableId: string | null = null): void {
  if (typeof window === 'undefined' || !restaurantId) return;
  const key = buildCartStorageKey(restaurantId, tableId);
  try {
    window.localStorage.removeItem(key);
    const activeKey = window.localStorage.getItem(ACTIVE_CART_POINTER_KEY);
    if (activeKey === key) {
      window.localStorage.removeItem(ACTIVE_CART_POINTER_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  emitCartUpdated();
}

export function addToCart(context: CartContextMeta, newItem: CartItem): RestaurantCart {
  const key = buildCartStorageKey(context.restaurantId, context.tableId);
  const existing = readCartByStorageKey(key);
  const currentItems = existing?.items ?? [];
  const idx = currentItems.findIndex((item) => item.cartItemId === newItem.cartItemId);

  let nextItems: CartItem[];
  if (idx >= 0) {
    const prev = currentItems[idx];
    const mergedQty = Math.min(99, prev.quantity + newItem.quantity);
    const itemTotal = roundMoney(prev.unitPrice * mergedQty);
    const merged: CartItem = {
      ...prev,
      quantity: mergedQty,
      itemTotal,
      lineTotal: itemTotal,
    };
    nextItems = currentItems.map((entry, i) => (i === idx ? merged : entry));
  } else {
    nextItems = [...currentItems, newItem];
  }

  return writeCartRecord(key, buildCartObject(context, nextItems));
}

export function updateCartItemQuantity(
  context: CartContextMeta,
  cartItemId: string,
  quantity: number
): RestaurantCart {
  const key = buildCartStorageKey(context.restaurantId, context.tableId);
  const existing = readCartByStorageKey(key);
  const currentItems = existing?.items ?? [];

  if (quantity <= 0) {
    const filtered = currentItems.filter((item) => item.cartItemId !== cartItemId);
    return writeCartRecord(key, buildCartObject(context, filtered));
  }

  const safeQty = Math.min(99, Math.floor(quantity));
  const nextItems = currentItems.map((item) => {
    if (item.cartItemId !== cartItemId) return item;
    const itemTotal = roundMoney(item.unitPrice * safeQty);
    return {
      ...item,
      quantity: safeQty,
      itemTotal,
      lineTotal: itemTotal,
    };
  });

  return writeCartRecord(key, buildCartObject(context, nextItems));
}

/**
 * Replaces an edited cart line with its updated configuration.
 * If the edited configuration now matches another line's deterministic cartItemId, merges quantities cleanly.
 */
export function updateCartItem(
  context: CartContextMeta,
  previousCartItemId: string,
  updatedItem: CartItem
): RestaurantCart {
  const key = buildCartStorageKey(context.restaurantId, context.tableId);
  const existing = readCartByStorageKey(key);
  const currentItems = existing?.items ?? [];

  const withoutOld = currentItems.filter((item) => item.cartItemId !== previousCartItemId);
  const duplicateIdx = withoutOld.findIndex(
    (item) => item.cartItemId === updatedItem.cartItemId
  );

  let nextItems: CartItem[];
  if (duplicateIdx >= 0) {
    const target = withoutOld[duplicateIdx];
    const mergedQty = Math.min(99, target.quantity + updatedItem.quantity);
    const itemTotal = roundMoney(updatedItem.unitPrice * mergedQty);
    nextItems = withoutOld.map((entry, i) =>
      i === duplicateIdx
        ? {
            ...updatedItem,
            quantity: mergedQty,
            itemTotal,
            lineTotal: itemTotal,
          }
        : entry
    );
  } else {
    const originalIdx = currentItems.findIndex(
      (item) => item.cartItemId === previousCartItemId
    );
    if (originalIdx >= 0) {
      nextItems = [
        ...withoutOld.slice(0, originalIdx),
        updatedItem,
        ...withoutOld.slice(originalIdx),
      ];
    } else {
      nextItems = [...withoutOld, updatedItem];
    }
  }

  return writeCartRecord(key, buildCartObject(context, nextItems));
}

export function removeFromCart(
  context: CartContextMeta,
  cartItemId: string
): RestaurantCart {
  const key = buildCartStorageKey(context.restaurantId, context.tableId);
  const existing = readCartByStorageKey(key);
  const currentItems = existing?.items ?? [];
  const filtered = currentItems.filter((item) => item.cartItemId !== cartItemId);
  return writeCartRecord(key, buildCartObject(context, filtered));
}

export function replaceCartItems(
  context: CartContextMeta,
  items: CartItem[]
): RestaurantCart {
  const key = buildCartStorageKey(context.restaurantId, context.tableId);
  return writeCartRecord(key, buildCartObject(context, items));
}

/**
 * Keeps cart metadata synced when a guest opens the same restaurant with a verified table QR
 * (migrates browse cart to table-scoped key only within the exact same restaurantId).
 */
export function syncCartContext(context: CartContextMeta): RestaurantCart | null {
  if (typeof window === 'undefined' || !context.restaurantId) return null;
  const targetKey = buildCartStorageKey(context.restaurantId, context.tableId);
  const existingTarget = readCartByStorageKey(targetKey);
  if (existingTarget && existingTarget.items.length > 0) {
    const refreshed = buildCartObject(context, existingTarget.items);
    return writeCartRecord(targetKey, refreshed);
  }

  if (context.tableId) {
    const browseKey = buildCartStorageKey(context.restaurantId, null);
    const browseCart = readCartByStorageKey(browseKey);
    if (browseCart && browseCart.items.length > 0) {
      try {
        window.localStorage.removeItem(browseKey);
      } catch {
        // Ignore
      }
      return writeCartRecord(targetKey, buildCartObject(context, browseCart.items));
    }
  }

  return null;
}

export function getCartItemCount(cart: RestaurantCart | null): number {
  return cart ? cart.itemCount : 0;
}

export function getCartTotal(cart: RestaurantCart | null): number {
  return cart ? cart.subtotal : 0;
}

export function validateCart(cart: RestaurantCart | null): {
  valid: boolean;
  error?: string;
} {
  if (!cart || cart.items.length === 0) {
    return { valid: false, error: 'Your cart is empty.' };
  }
  if (!cart.restaurantId || !cart.restaurantSlug) {
    return { valid: false, error: 'Restaurant context is missing from your cart.' };
  }
  for (const item of cart.items) {
    if (!item.menuItemId || item.quantity < 1 || item.quantity > 99) {
      return { valid: false, error: 'One or more items in your cart are invalid.' };
    }
  }
  return { valid: true };
}

export const cartService = {
  getCart,
  getActiveCart,
  checkRestaurantConflict,
  addToCart,
  updateCartItem,
  updateCartItemQuantity,
  removeFromCart,
  replaceCartItems,
  clearCart,
  clearActiveCart,
  syncCartContext,
  getCartItemCount,
  getCartTotal,
  validateCart,
};
