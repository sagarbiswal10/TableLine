import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { OrderStatus } from '../constants/roles';
import { orderService } from '../services/orderService';
import type { Order } from '../types/models';
import {
  ACTIVE_ORDER_STATUSES,
  playNewOrderChime,
  type OrderSortOrder,
} from '../utils/orderLifecycle';

const KITCHEN_SOUND_KEY = 'tableline:kitchen-sound-enabled:v1';
const KITCHEN_SORT_KEY = 'tableline:kitchen-sort-order:v1';

function readKitchenSound(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(KITCHEN_SOUND_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function readKitchenSort(): OrderSortOrder {
  if (typeof window === 'undefined') return 'oldest';
  try {
    const raw = window.localStorage.getItem(KITCHEN_SORT_KEY);
    return raw === 'newest' ? 'newest' : 'oldest';
  } catch {
    return 'oldest';
  }
}

/**
 * Restaurant-scoped real-time hook dedicated to the Kitchen Display System.
 * Keeps active operational orders (PENDING, CONFIRMED, PREPARING, READY) live
 * and plays a single chime only for genuinely new PENDING orders.
 */
export function useKitchenOrders(restaurantId: string | null) {
  const [allTodayOrders, setAllTodayOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(readKitchenSound);
  const [sortOrder, setSortOrderState] = useState<OrderSortOrder>(readKitchenSort);
  const [latestNewOrderNumber, setLatestNewOrderNumber] = useState<string | null>(null);
  const [newOrderCount, setNewOrderCount] = useState<number>(0);

  const seenPendingIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef<boolean>(false);
  const soundEnabledRef = useRef<boolean>(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const setSoundEnabled = useCallback((next: boolean) => {
    setSoundEnabledState(next);
    try {
      window.localStorage.setItem(KITCHEN_SOUND_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setSortOrder = useCallback((next: OrderSortOrder) => {
    setSortOrderState(next);
    try {
      window.localStorage.setItem(KITCHEN_SORT_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const dismissNewOrderAlert = useCallback(() => {
    setNewOrderCount(0);
    setLatestNewOrderNumber(null);
  }, []);

  useEffect(() => {
    seenPendingIdsRef.current.clear();
    initializedRef.current = false;
    setNewOrderCount(0);
    setLatestNewOrderNumber(null);

    if (!restaurantId) {
      setAllTodayOrders([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    void orderService.syncServerClockOffset();

    const unsubscribe = orderService.subscribeToActiveKitchenOrders(
      restaurantId,
      (liveOrders) => {
        const pendingOrders = liveOrders.filter((o) => o.status === OrderStatus.PENDING);

        if (!initializedRef.current) {
          for (const po of pendingOrders) {
            seenPendingIdsRef.current.add(po.id);
          }
          initializedRef.current = true;
        } else {
          const fresh: Order[] = [];
          for (const po of pendingOrders) {
            if (!seenPendingIdsRef.current.has(po.id)) {
              seenPendingIdsRef.current.add(po.id);
              fresh.push(po);
            }
          }
          if (fresh.length > 0) {
            setNewOrderCount((prev) => prev + fresh.length);
            setLatestNewOrderNumber(fresh[0].orderNumber);
            if (soundEnabledRef.current) {
              playNewOrderChime();
            }
          }
        }

        setAllTodayOrders(liveOrders);
        setLoading(false);
        setError(null);
      },
      (errMessage) => {
        setError(errMessage);
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [restaurantId]);

  const activeOrders = useMemo(
    () => allTodayOrders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status)),
    [allTodayOrders]
  );

  return {
    orders: activeOrders,
    loading,
    error,
    soundEnabled,
    setSoundEnabled,
    sortOrder,
    setSortOrder,
    newOrderCount,
    latestNewOrderNumber,
    dismissNewOrderAlert,
  };
}
