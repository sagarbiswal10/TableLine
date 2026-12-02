import { useEffect, useState } from 'react';
import type { PublicOrderView, PublicRestaurant } from '../types/models';
import { fetchPublicRestaurantBySlug } from '../services/customerMenuService';
import { orderService } from '../services/orderService';

export type OrderViewStatus = 'loading' | 'ready' | 'not-found' | 'error';

export interface UseOrderOptions {
  orderId: string;
  queryRestaurantId?: string | null;
  queryAccessToken?: string | null;
  initialOrder?: PublicOrderView | null;
}

/**
 * Resolves a customer's own order securely using an opaque access token
 * (from URL params or current browser sessionStorage) and subscribes to live Firestore updates.
 */
export function useOrder({
  orderId,
  queryRestaurantId,
  queryAccessToken,
  initialOrder = null,
}: UseOrderOptions) {
  const [status, setStatus] = useState<OrderViewStatus>(
    initialOrder ? 'ready' : 'loading'
  );
  const [order, setOrder] = useState<PublicOrderView | null>(initialOrder);
  const [restaurant, setRestaurant] = useState<PublicRestaurant | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const sessionRef = orderService.findSessionOrderRef(orderId);
  const restaurantId =
    initialOrder?.restaurantId ||
    queryRestaurantId?.trim() ||
    sessionRef?.restaurantId ||
    null;
  const accessToken =
    initialOrder?.accessToken ||
    queryAccessToken?.trim() ||
    sessionRef?.accessToken ||
    null;

  useEffect(() => {
    if (!restaurantId || !accessToken) {
      if (!initialOrder) {
        setStatus('not-found');
        setOrder(null);
      }
      return;
    }

    let cancelled = false;
    if (!initialOrder) {
      setStatus('loading');
    }
    setSyncWarning(null);
    setErrorMessage(null);

    const unsubscribe = orderService.subscribeToOrder(
      restaurantId,
      accessToken,
      (liveOrder) => {
        if (cancelled) return;
        if (!liveOrder) {
          if (!initialOrder) {
            setOrder(null);
            setStatus('not-found');
          }
          return;
        }
        if (orderId && liveOrder.orderId !== orderId) {
          setOrder(null);
          setStatus('not-found');
          return;
        }
        orderService.saveSessionOrderRef(liveOrder);
        setOrder(liveOrder);
        setStatus('ready');
        setSyncWarning(null);
      },
      (msg) => {
        if (cancelled) return;
        if (initialOrder) {
          setSyncWarning(msg);
        } else {
          setErrorMessage('Unable to load order status.');
          setStatus('error');
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [orderId, restaurantId, accessToken, initialOrder, retryTick]);

  // Load restaurant storefront theme so Order Confirmation renders with the restaurant's own theme
  const restaurantSlug = order?.restaurantSlug || sessionRef?.restaurantSlug || null;
  useEffect(() => {
    if (!restaurantSlug) return;
    let cancelled = false;
    void fetchPublicRestaurantBySlug(restaurantSlug)
      .then((pub) => {
        if (!cancelled && pub) setRestaurant(pub);
      })
      .catch(() => {
        // Gracefully use default theme if storefront metadata fails to load
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantSlug]);

  return {
    status,
    order,
    restaurant,
    syncWarning,
    errorMessage,
    retry: () => setRetryTick((t) => t + 1),
  };
}
