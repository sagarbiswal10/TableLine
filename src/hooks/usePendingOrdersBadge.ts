import { useEffect, useState } from 'react';
import { orderService } from '../services/orderService';

/**
 * Lightweight real-time listener returning the live PENDING orders count for the Admin sidebar badge.
 */
export function usePendingOrdersBadge(restaurantId: string | null): number {
  const [count, setCount] = useState<number>(0);

  useEffect(() => {
    if (!restaurantId) {
      setCount(0);
      return;
    }

    const unsubscribe = orderService.subscribeToPendingOrderCount(
      restaurantId,
      (nextCount) => setCount(nextCount),
      () => {
        // Keep last known count on transient network hiccups
      }
    );

    return () => {
      unsubscribe();
    };
  }, [restaurantId]);

  return count;
}
