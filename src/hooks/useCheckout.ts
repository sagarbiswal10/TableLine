import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CartItem,
  PublicOrderView,
  PublicRestaurant,
  RestaurantCart,
} from '../types/models';
import { orderService } from '../services/orderService';
import { normalizeOrderingSettings } from '../services/restaurantStatusService';
import { buildPriceChangeNotice } from '../utils/customerMenuUtils';
import {
  generateIdempotencyKey,
  sanitizeOrderText,
  validateCustomerName,
  validateIndianPhone,
  type UnavailableItemDetail,
} from '../utils/orderUtils';

export interface CheckoutFieldErrors {
  name?: string;
  phone?: string;
}

export interface UseCheckoutOptions {
  cart: RestaurantCart | null;
  onReplaceCartItems: (items: CartItem[]) => void;
  onClearCart?: () => void;
}

export function useCheckout({
  cart,
  onReplaceCartItems,
}: UseCheckoutOptions) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({});

  const [validating, setValidating] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [restaurant, setRestaurant] = useState<PublicRestaurant | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [blockingStatus, setBlockingStatus] = useState<
    'none' | 'ordering-paused' | 'restaurant-closed' | 'restaurant-unavailable' | 'table-unavailable'
  >('none');
  const [priceChangedNotice, setPriceChangedNotice] = useState<string | null>(null);
  const [priceReviewRequired, setPriceReviewRequired] = useState(false);
  const [unavailableItems, setUnavailableItems] = useState<UnavailableItemDetail[]>([]);

  // Persist idempotency key per cart fingerprint in sessionStorage so refreshes or
  // network retries reuse the same requestId and never create duplicate orders.
  const CHECKOUT_REQ_STORAGE_KEY = 'tableline:checkout-request-id:v1';
  const cartFingerprint = cart
    ? `${cart.restaurantId}:${cart.tableId || ''}:${cart.items
        .map((i) => `${i.cartItemId}x${i.quantity}@${i.unitPrice}`)
        .join(',')}`
    : '';

  const resolveOrCreateRequestId = useCallback((fingerprint: string): string => {
    if (!fingerprint) return generateIdempotencyKey();
    if (typeof window !== 'undefined') {
      try {
        const raw = window.sessionStorage.getItem(CHECKOUT_REQ_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { fingerprint?: string; requestId?: string };
          if (parsed.fingerprint === fingerprint && typeof parsed.requestId === 'string' && parsed.requestId.length >= 8) {
            return parsed.requestId;
          }
        }
      } catch {
        // Ignore storage read errors
      }
    }
    const nextId = generateIdempotencyKey();
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(
          CHECKOUT_REQ_STORAGE_KEY,
          JSON.stringify({ fingerprint, requestId: nextId })
        );
      } catch {
        // Ignore storage write errors
      }
    }
    return nextId;
  }, []);

  const clearPersistedRequestId = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(CHECKOUT_REQ_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const requestIdRef = useRef<string>(resolveOrCreateRequestId(cartFingerprint));

  useEffect(() => {
    requestIdRef.current = resolveOrCreateRequestId(cartFingerprint);
  }, [cartFingerprint, resolveOrCreateRequestId]);

  const revalidateCart = useCallback(async () => {
    if (!cart || cart.items.length === 0) {
      setValidating(false);
      return;
    }

    setValidating(true);
    setBannerError(null);
    setBlockingStatus('none');
    setUnavailableItems([]);

    const result = await orderService.validateOrderBeforeCheckout(cart);
    setRestaurant(result.restaurant);

    if (result.status === 'ok') {
      setValidating(false);
      return;
    }

    if (result.status === 'price-changed' && result.itemValidation) {
      const notice = buildPriceChangeNotice(
        cart.items,
        result.itemValidation.refreshedCartItems,
        cart.currency || result.restaurant?.currency || 'INR'
      );
      onReplaceCartItems(result.itemValidation.refreshedCartItems);
      setPriceChangedNotice(notice);
      setPriceReviewRequired(true);
      setValidating(false);
      return;
    }

    if (result.status === 'item-unavailable' && result.itemValidation) {
      setUnavailableItems(result.itemValidation.unavailableItems);
      setBannerError(result.message);
      setValidating(false);
      return;
    }

    if (
      result.status === 'ordering-paused' ||
      result.status === 'restaurant-closed' ||
      result.status === 'restaurant-unavailable' ||
      result.status === 'table-unavailable'
    ) {
      setBlockingStatus(result.status);
      setBannerError(result.message);
      setValidating(false);
      return;
    }

    // Soft network/validation failure — allow retry without wiping cart
    setBannerError(result.message);
    setValidating(false);
  }, [cart?.restaurantId, cart?.restaurantSlug, cart?.tableId, cart?.qrToken]);

  useEffect(() => {
    void revalidateCart();
  }, [revalidateCart]);

  const removeUnavailableFromCart = useCallback(() => {
    if (!cart || unavailableItems.length === 0) return;
    const blockedIds = new Set(unavailableItems.map((u) => u.menuItemId));
    const remaining = cart.items.filter((item) => !blockedIds.has(item.menuItemId));
    onReplaceCartItems(remaining);
    setUnavailableItems([]);
    setBannerError(null);
  }, [cart, unavailableItems, onReplaceCartItems]);

  const acknowledgePriceChange = useCallback(() => {
    setPriceReviewRequired(false);
    setPriceChangedNotice(null);
  }, []);

  const orderingSettings = normalizeOrderingSettings(restaurant?.orderingSettings);

  const validateFields = useCallback((): {
    valid: boolean;
    normalizedName: string;
    normalizedPhone: string;
  } => {
    const trimmedName = customerName.trim();
    const trimmedPhone = customerPhone.trim();
    const nextErrors: CheckoutFieldErrors = {};

    let normalizedName = trimmedName;
    if (orderingSettings.requireCustomerName || trimmedName.length > 0) {
      const nameRes = validateCustomerName(customerName);
      if (!nameRes.valid) nextErrors.name = nameRes.error;
      normalizedName = nameRes.normalized;
    }

    let normalizedPhone = '';
    if (orderingSettings.requireCustomerPhone || trimmedPhone.length > 0) {
      const phoneRes = validateIndianPhone(customerPhone);
      if (!phoneRes.valid) nextErrors.phone = phoneRes.error;
      normalizedPhone = phoneRes.normalized;
    }

    setFieldErrors(nextErrors);
    return {
      valid: !nextErrors.name && !nextErrors.phone,
      normalizedName,
      normalizedPhone,
    };
  }, [
    customerName,
    customerPhone,
    orderingSettings.requireCustomerName,
    orderingSettings.requireCustomerPhone,
  ]);

  const placeOrder = useCallback(async (): Promise<PublicOrderView | null> => {
    if (submitting || !cart || cart.items.length === 0) return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setBannerError('You appear to be offline.');
      return null;
    }
    if (blockingStatus !== 'none') return null;

    if (unavailableItems.length > 0) {
      setBannerError(
        unavailableItems.length === 1
          ? unavailableItems[0].reason
          : 'One or more items in your cart are no longer available. Please review your cart.'
      );
      return null;
    }

    if (priceReviewRequired) {
      setBannerError('Please review the updated order total before placing your order.');
      return null;
    }

    const fieldCheck = validateFields();
    if (!fieldCheck.valid) {
      const firstError =
        (!fieldCheck.normalizedName && orderingSettings.requireCustomerName
          ? 'Please enter your name.'
          : null) ||
        'Please complete the required customer details above before placing your order.';
      setBannerError(firstError);
      return null;
    }

    setSubmitting(true);
    setBannerError(null);

    try {
      const response = await orderService.createOrder({
        restaurantId: cart.restaurantId,
        restaurantSlug: cart.restaurantSlug,
        tableId: cart.tableId,
        tableToken: cart.qrToken,
        items: cart.items,
        customer: {
          name: fieldCheck.normalizedName,
          phone: fieldCheck.normalizedPhone,
        },
        notes: orderingSettings.allowSpecialInstructions ? sanitizeOrderText(notes, 300) : '',
        requestId: requestIdRef.current,
        expectedSubtotal: cart.subtotal,
      });

      if (response.ok) {
        clearPersistedRequestId();
        orderService.saveSessionOrderRef(response.order);
        return response.order;
      }

      // Handle server-detected price changes cleanly without charging old price
      if (response.code === 'PRICE_CHANGED' && response.refreshedCartItems) {
        const notice = buildPriceChangeNotice(
          cart.items,
          response.refreshedCartItems,
          cart.currency || restaurant?.currency || 'INR'
        );
        onReplaceCartItems(response.refreshedCartItems);
        setPriceChangedNotice(notice);
        setPriceReviewRequired(true);
        clearPersistedRequestId();
        requestIdRef.current = generateIdempotencyKey();
        return null;
      }

      // Handle server-detected unavailable items cleanly
      if (response.code === 'ITEM_UNAVAILABLE') {
        if (response.unavailableItems && response.unavailableItems.length > 0) {
          setUnavailableItems(response.unavailableItems);
        }
        setBannerError(response.message);
        clearPersistedRequestId();
        requestIdRef.current = generateIdempotencyKey();
        return null;
      }

      if (response.code === 'ORDERING_PAUSED') {
        setBlockingStatus('ordering-paused');
      } else if (response.code === 'RESTAURANT_CLOSED') {
        setBlockingStatus('restaurant-closed');
      } else if (response.code === 'RESTAURANT_UNAVAILABLE') {
        setBlockingStatus('restaurant-unavailable');
      } else if (response.code === 'TABLE_UNAVAILABLE') {
        setBlockingStatus('table-unavailable');
      }

      setBannerError(
        response.code === 'ORDERING_PAUSED' || response.code === 'RESTAURANT_CLOSED'
          ? response.message || 'Ordering is currently unavailable.'
          : response.code === 'NETWORK_ERROR'
            ? "We couldn't confirm your order due to a connection issue. Check your connection and try again — duplicate orders are prevented automatically."
            : response.code === 'ORDER_CREATION_FAILED'
              ? "We couldn't place your order. Please try again."
              : response.message || "We couldn't place your order. Please try again."
      );
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [
    submitting,
    cart,
    blockingStatus,
    unavailableItems,
    priceReviewRequired,
    validateFields,
    notes,
    orderingSettings.allowSpecialInstructions,
    orderingSettings.requireCustomerName,
    restaurant?.currency,
    clearPersistedRequestId,
    onReplaceCartItems,
  ]);

  return {
    customerName,
    setCustomerName: (val: string) => {
      setCustomerName(val);
      if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
      if (bannerError) setBannerError(null);
    },
    customerPhone,
    setCustomerPhone: (val: string) => {
      setCustomerPhone(val);
      if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: undefined }));
      if (bannerError) setBannerError(null);
    },
    notes,
    setNotes,
    fieldErrors,
    validating,
    submitting,
    restaurant,
    bannerError,
    blockingStatus,
    priceChangedNotice,
    priceReviewRequired,
    unavailableItems,
    orderingSettings,
    revalidateCart,
    removeUnavailableFromCart,
    acknowledgePriceChange,
    placeOrder,
  };
}
