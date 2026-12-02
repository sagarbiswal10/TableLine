import { useEffect, useMemo, useState } from 'react';
import { useOrders } from './useOrders';
import { useAnalyticsData } from './useAnalyticsData';
import type { AnalyticsDateRangeSelection, Restaurant } from '../types/models';
import { computeLiveOperationalSnapshot } from '../utils/analyticsEngine';
import { getSyncedNowMs } from '../services/orderService';

export interface UseDashboardAnalyticsOptions {
  restaurant: Restaurant | null;
  selection: AnalyticsDateRangeSelection;
  canViewAnalytics: boolean;
  canViewOrders: boolean;
}

/**
 * Combines bounded historical analytics (for the selected date range) with
 * real-time active orders & live kitchen countdown status (computed in-memory
 * every 15 seconds without writing to Firestore).
 */
export function useDashboardAnalytics({
  restaurant,
  selection,
  canViewAnalytics,
  canViewOrders,
}: UseDashboardAnalyticsOptions) {
  const analytics = useAnalyticsData({
    restaurant,
    selection,
    enabled: Boolean(restaurant && (canViewAnalytics || canViewOrders)),
    includeCatalog: true,
  });

  const {
    orders: liveTodayOrders,
    loading: liveOrdersLoading,
    error: liveOrdersError,
  } = useOrders({
    restaurantId: canViewOrders && restaurant ? restaurant.restaurantId : null,
    datePreset: 'today',
  });

  // In-memory 15-second tick for live kitchen remaining time calculation (zero Firestore writes)
  const [nowMs, setNowMs] = useState<number>(() => getSyncedNowMs());
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(getSyncedNowMs());
    }, 15_000);
    return () => clearInterval(interval);
  }, []);

  const liveSnapshot = useMemo(
    () => computeLiveOperationalSnapshot(liveTodayOrders, nowMs),
    [liveTodayOrders, nowMs]
  );

  // Recent orders: prefer live today's stream when viewing Today, otherwise selected period orders
  const recentOrders = useMemo(() => {
    if (selection.preset === 'today' && liveTodayOrders.length > 0) {
      return liveTodayOrders.slice(0, 8);
    }
    return (analytics.dataset?.orders ?? []).slice(0, 8);
  }, [selection.preset, liveTodayOrders, analytics.dataset]);

  return {
    ...analytics,
    liveTodayOrders,
    liveOrdersLoading,
    liveOrdersError,
    liveSnapshot,
    recentOrders,
  };
}
