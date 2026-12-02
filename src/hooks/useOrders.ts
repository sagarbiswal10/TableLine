import { useCallback, useEffect, useRef, useState } from 'react';
import { OrderStatus } from '../constants/roles';
import { orderService } from '../services/orderService';
import type { Order } from '../types/models';
import { playNewOrderChime, type DatePreset } from '../utils/orderLifecycle';

const SOUND_STORAGE_KEY = 'tableline:orders-sound-enabled:v1';

function readSoundPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export interface UseOrdersOptions {
  restaurantId: string | null;
  datePreset: DatePreset;
  customDate?: string;
}

export function useOrders({ restaurantId, datePreset, customDate }: UseOrdersOptions) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(readSoundPreference);
  const [newOrderAlertCount, setNewOrderAlertCount] = useState<number>(0);

  const seenPendingIdsRef = useRef<Set<string>>(new Set());
  const initialSnapshotHandledRef = useRef<boolean>(false);
  const soundEnabledRef = useRef<boolean>(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const setSoundEnabled = useCallback((next: boolean) => {
    setSoundEnabledState(next);
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage failures
    }
  }, []);

  const dismissNewOrderAlert = useCallback(() => {
    setNewOrderAlertCount(0);
  }, []);

  useEffect(() => {
    seenPendingIdsRef.current.clear();
    initialSnapshotHandledRef.current = false;
    setNewOrderAlertCount(0);

    if (!restaurantId) {
      setOrders([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    void orderService.syncServerClockOffset();

    const unsubscribe = orderService.subscribeToOrders(
      restaurantId,
      { datePreset, customDate, maxLimit: 250 },
      (liveOrders) => {
        const pendingOrders = liveOrders.filter((o) => o.status === OrderStatus.PENDING);

        if (!initialSnapshotHandledRef.current) {
          for (const po of pendingOrders) {
            seenPendingIdsRef.current.add(po.id);
          }
          initialSnapshotHandledRef.current = true;
        } else {
          let newlyArrived = 0;
          for (const po of pendingOrders) {
            if (!seenPendingIdsRef.current.has(po.id)) {
              seenPendingIdsRef.current.add(po.id);
              newlyArrived += 1;
            }
          }
          if (newlyArrived > 0) {
            setNewOrderAlertCount((prev) => prev + newlyArrived);
            if (soundEnabledRef.current) {
              playNewOrderChime();
            }
          }
        }

        setOrders(liveOrders);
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
  }, [restaurantId, datePreset, customDate]);

  return {
    orders,
    loading,
    error,
    soundEnabled,
    setSoundEnabled,
    newOrderAlertCount,
    dismissNewOrderAlert,
  };
}
