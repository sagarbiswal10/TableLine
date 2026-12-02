import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CartItem,
  MenuCategory,
  MenuItem,
  PublicRestaurant,
  SessionOrderReference,
} from '../types/models';
import {
  fetchPublicCustomerMenu,
  fetchPublicMenuItem,
  saveTableSessionToken,
} from '../services/customerMenuService';
import type { CartContextMeta } from '../services/cartService';
import { orderService } from '../services/orderService';
import { computeCartTotals } from '../utils/cartPricing';
import { useCart } from './useCart';
import { useTableContext } from './useTableContext';

export type CustomerMenuStatus =
  | 'loading'
  | 'ready'
  | 'not-found'
  | 'unpublished'
  | 'error';

export interface GroupedMenuSection {
  category: MenuCategory;
  items: MenuItem[];
}

export function useRestaurantMenu(restaurantSlug: string, tableToken: string | null) {
  const [status, setStatus] = useState<CustomerMenuStatus>('loading');
  const [restaurant, setRestaurant] = useState<PublicRestaurant | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [unavailableMessage, setUnavailableMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  useEffect(() => {
    if (restaurantSlug && tableToken) {
      saveTableSessionToken(restaurantSlug, tableToken);
    }
  }, [restaurantSlug, tableToken]);

  const loadMenu = useCallback(async () => {
    setStatus('loading');
    setErrorMessage('');
    const result = await fetchPublicCustomerMenu(restaurantSlug);

    if (result.status === 'ready') {
      setRestaurant(result.restaurant);
      setCategories(result.categories);
      setItems(result.items);
      setStatus('ready');
    } else if (result.status === 'not-found') {
      setRestaurant(null);
      setCategories([]);
      setItems([]);
      setStatus('not-found');
    } else if (result.status === 'unpublished') {
      setRestaurant(null);
      setCategories([]);
      setItems([]);
      setStatus('unpublished');
    } else {
      setRestaurant(null);
      setCategories([]);
      setItems([]);
      setErrorMessage(result.message);
      setStatus('error');
    }
  }, [restaurantSlug]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  // Verify QR table context scoped strictly to this restaurant
  const tableContext = useTableContext(restaurant?.restaurantId ?? null, tableToken);

  const cartMeta: CartContextMeta | null = useMemo(() => {
    if (!restaurant) return null;
    return {
      restaurantId: restaurant.restaurantId,
      restaurantSlug: restaurant.slug,
      restaurantName: restaurant.name,
      tableId: tableContext.isValid ? tableContext.tableId : null,
      tableNumber: tableContext.isValid ? tableContext.tableNumber : null,
      tableName: tableContext.isValid ? tableContext.tableName : null,
      qrToken: tableContext.isValid ? tableContext.qrToken : null,
      currency: restaurant.currency || 'INR',
    };
  }, [restaurant, tableContext]);

  const cartHook = useCart(cartMeta);

  const recentSessionOrder: SessionOrderReference | null = useMemo(() => {
    if (!restaurant) return null;
    const refs = orderService.getSessionOrderRefs(restaurant.restaurantId);
    return refs.length > 0 ? refs[0] : null;
  }, [restaurant]);

  const categoriesById = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat])),
    [categories]
  );

  const visibleCategories = useMemo(
    () =>
      categories
        .filter((cat) => cat.isActive && cat.isPublished)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (!item.isPublished) return false;
      if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      const catName = categoriesById.get(item.categoryId)?.name.toLowerCase() ?? '';
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        catName.includes(q) ||
        item.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [items, searchQuery, selectedCategoryId, categoriesById]);

  const groupedSections: GroupedMenuSection[] = useMemo(() => {
    const targetCategories =
      selectedCategoryId === 'all'
        ? visibleCategories
        : visibleCategories.filter((cat) => cat.id === selectedCategoryId);

    return targetCategories
      .map((category) => ({
        category,
        items: filteredItems
          .filter((item) => item.categoryId === category.id)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      }))
      .filter((section) => section.items.length > 0);
  }, [visibleCategories, filteredItems, selectedCategoryId]);

  const cartTotals = useMemo(() => computeCartTotals(cartHook.items), [cartHook.items]);

  /**
   * Verifies item existence, restaurantId, published status, and availability
   * before adding to cart. Shows "This item is currently unavailable." if disabled.
   */
  const addToCart = useCallback(
    async (cartItem: CartItem): Promise<boolean> => {
      if (!restaurant) return false;
      setUnavailableMessage(null);

      const localItem = items.find((i) => i.id === cartItem.menuItemId);
      if (
        !localItem ||
        localItem.restaurantId !== restaurant.restaurantId ||
        !localItem.isPublished ||
        !localItem.isAvailable
      ) {
        setUnavailableMessage('This item is currently unavailable.');
        return false;
      }

      // Live verification against Firestore so recently disabled items are blocked immediately
      const liveItem = await fetchPublicMenuItem(
        restaurant.restaurantId,
        cartItem.menuItemId
      );
      if (liveItem && (!liveItem.isPublished || !liveItem.isAvailable)) {
        setItems((prev) =>
          prev.map((entry) => (entry.id === liveItem.id ? liveItem : entry))
        );
        setUnavailableMessage('This item is currently unavailable.');
        return false;
      }

      const result = cartHook.addItem(cartItem);
      return result.added;
    },
    [restaurant, items, cartHook]
  );

  return {
    status,
    restaurant,
    categories: visibleCategories,
    items,
    filteredItems,
    groupedSections,
    errorMessage,
    unavailableMessage,
    clearUnavailableMessage: () => setUnavailableMessage(null),
    searchQuery,
    setSearchQuery,
    selectedCategoryId,
    setSelectedCategoryId,
    tableContext,
    recentSessionOrder,
    cartItems: cartHook.items,
    cartTotals,
    pendingConflict: cartHook.pendingConflict,
    resolveConflictClearAndAdd: cartHook.resolveConflictClearAndAdd,
    dismissConflict: cartHook.dismissConflict,
    addToCart,
    editCartItem: cartHook.editItem,
    updateCartQuantity: cartHook.updateQuantity,
    removeFromCart: cartHook.removeItem,
    clearCart: cartHook.clearCart,
    reload: loadMenu,
  };
}
