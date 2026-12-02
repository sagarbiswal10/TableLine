import { useCallback, useEffect, useState } from 'react';
import type { CartItem, RestaurantCart } from '../types/models';
import {
  CART_UPDATED_EVENT,
  cartService,
  type CartContextMeta,
  type CartRestaurantConflict,
} from '../services/cartService';

export interface PendingCartConflict {
  conflict: CartRestaurantConflict;
  pendingItem: CartItem;
}

/**
 * Reactive cart hook supporting:
 * - Restaurant-scoped mode (on /menu/:restaurantSlug) with cross-restaurant cart protection
 * - Active-cart mode (on /cart and /checkout) resolving the current device's active restaurant cart
 */
export function useCart(context?: CartContextMeta | null) {
  const restaurantId = context?.restaurantId ?? null;
  const tableId = context?.tableId ?? null;

  const readCurrentCart = useCallback((): RestaurantCart | null => {
    if (restaurantId) {
      return cartService.getCart(restaurantId, tableId);
    }
    return cartService.getActiveCart();
  }, [restaurantId, tableId]);

  const [cart, setCart] = useState<RestaurantCart | null>(() => readCurrentCart());
  const [pendingConflict, setPendingConflict] = useState<PendingCartConflict | null>(null);

  // Sync context metadata (e.g. when table context resolves on the menu page)
  useEffect(() => {
    if (context?.restaurantId) {
      const synced = cartService.syncCartContext(context);
      setCart(synced ?? cartService.getCart(context.restaurantId, context.tableId));
    } else {
      setCart(cartService.getActiveCart());
    }
  }, [
    context?.restaurantId,
    context?.restaurantSlug,
    context?.restaurantName,
    context?.tableId,
    context?.tableNumber,
    context?.tableName,
    context?.qrToken,
    context?.currency,
  ]);

  // Listen to storage & custom cart update events
  useEffect(() => {
    const sync = () => setCart(readCurrentCart());
    window.addEventListener(CART_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CART_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [readCurrentCart]);

  const activeMeta: CartContextMeta | null = context ?? (cart
    ? {
        restaurantId: cart.restaurantId,
        restaurantSlug: cart.restaurantSlug,
        restaurantName: cart.restaurantName,
        tableId: cart.tableId,
        tableNumber: cart.tableNumber,
        tableName: cart.tableName,
        qrToken: cart.qrToken,
        currency: cart.currency,
      }
    : null);

  const addItem = useCallback(
    (item: CartItem): { added: boolean; conflict?: CartRestaurantConflict } => {
      if (!activeMeta) return { added: false };
      const conflict = cartService.checkRestaurantConflict(activeMeta.restaurantId);
      if (conflict.hasConflict) {
        setPendingConflict({ conflict, pendingItem: item });
        return { added: false, conflict };
      }
      const next = cartService.addToCart(activeMeta, item);
      setCart(next);
      return { added: true };
    },
    [activeMeta]
  );

  const resolveConflictClearAndAdd = useCallback(() => {
    if (!pendingConflict || !activeMeta) return;
    cartService.clearActiveCart();
    const next = cartService.addToCart(activeMeta, pendingConflict.pendingItem);
    setCart(next);
    setPendingConflict(null);
  }, [pendingConflict, activeMeta]);

  const dismissConflict = useCallback(() => {
    setPendingConflict(null);
  }, []);

  const updateQuantity = useCallback(
    (cartItemId: string, quantity: number) => {
      if (!activeMeta) return;
      const next = cartService.updateCartItemQuantity(activeMeta, cartItemId, quantity);
      setCart(next.items.length > 0 ? next : null);
    },
    [activeMeta]
  );

  const editItem = useCallback(
    (previousCartItemId: string, updatedItem: CartItem) => {
      if (!activeMeta) return;
      const next = cartService.updateCartItem(activeMeta, previousCartItemId, updatedItem);
      setCart(next.items.length > 0 ? next : null);
    },
    [activeMeta]
  );

  const removeItem = useCallback(
    (cartItemId: string) => {
      if (!activeMeta) return;
      const next = cartService.removeFromCart(activeMeta, cartItemId);
      setCart(next.items.length > 0 ? next : null);
    },
    [activeMeta]
  );

  const replaceItems = useCallback(
    (items: CartItem[]) => {
      if (!activeMeta) return;
      const next = cartService.replaceCartItems(activeMeta, items);
      setCart(next.items.length > 0 ? next : null);
    },
    [activeMeta]
  );

  const clearCart = useCallback(() => {
    if (!activeMeta) {
      cartService.clearActiveCart();
      setCart(null);
      return;
    }
    cartService.clearCart(activeMeta.restaurantId, activeMeta.tableId);
    setCart(null);
  }, [activeMeta]);

  return {
    cart,
    items: cart?.items ?? [],
    itemCount: cartService.getCartItemCount(cart),
    subtotal: cartService.getCartTotal(cart),
    pendingConflict,
    addItem,
    resolveConflictClearAndAdd,
    dismissConflict,
    updateQuantity,
    editItem,
    removeItem,
    replaceItems,
    clearCart,
  };
}
