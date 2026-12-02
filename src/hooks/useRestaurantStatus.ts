import { useEffect, useMemo, useState } from 'react';
import {
  getRestaurantOperatingStatus,
  type OperatingStatusRestaurantInput,
} from '../services/restaurantStatusService';
import type { OperatingStatusResult } from '../types/models';

const STATUS_TICK_MS = 30_000;

/**
 * Evaluates live timezone-aware operating status (OPEN / PAUSED / CLOSED)
 * and ticks every 30 seconds so open/close transitions update automatically without reload.
 */
export function useRestaurantStatus(
  restaurant: OperatingStatusRestaurantInput | null | undefined
): OperatingStatusResult {
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setTick(Date.now());
    }, STATUS_TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  return useMemo(
    () => getRestaurantOperatingStatus(restaurant, new Date(tick)),
    [restaurant, tick]
  );
}
