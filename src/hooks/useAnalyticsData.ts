import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  analyticsService,
  type AnalyticsDataset,
} from '../services/analyticsService';
import type { AnalyticsDateRangeSelection, Restaurant } from '../types/models';
import {
  DEFAULT_ANALYTICS_TIMEZONE,
  resolveAnalyticsDateRange,
  sanitizeTimeZone,
} from '../utils/analyticsEngine';

export interface UseAnalyticsDataOptions {
  restaurant: Pick<Restaurant, 'restaurantId' | 'timezone'> | null;
  selection: AnalyticsDateRangeSelection;
  enabled?: boolean;
  includeCatalog?: boolean;
}

export function useAnalyticsData({
  restaurant,
  selection,
  enabled = true,
  includeCatalog = true,
}: UseAnalyticsDataOptions) {
  const [dataset, setDataset] = useState<AnalyticsDataset | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(enabled && restaurant));
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef<number>(0);

  const restaurantId = restaurant?.restaurantId ?? null;
  const restaurantTz = sanitizeTimeZone(restaurant?.timezone || DEFAULT_ANALYTICS_TIMEZONE);

  const resolvedRange = useMemo(
    () => resolveAnalyticsDateRange(selection, restaurantTz),
    [selection.preset, selection.customStartDate, selection.customEndDate, restaurantTz]
  );

  const loadData = useCallback(
    async (forceRefresh: boolean = false) => {
      if (!enabled || !restaurantId) {
        setDataset(null);
        setLoading(false);
        setRefreshing(false);
        setError(null);
        return;
      }

      const reqId = ++requestIdRef.current;
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const result = await analyticsService.fetchAnalyticsDataset(
          { restaurantId, timezone: restaurantTz },
          selection,
          { forceRefresh, includeCatalog }
        );
        if (requestIdRef.current !== reqId) return;
        setDataset(result);
        setError(null);
      } catch (err) {
        if (requestIdRef.current !== reqId) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to load analytics. Please retry.';
        setError(msg);
      } finally {
        if (requestIdRef.current === reqId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      enabled,
      restaurantId,
      restaurantTz,
      selection.preset,
      selection.customStartDate,
      selection.customEndDate,
      includeCatalog,
    ]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const refresh = useCallback(() => {
    return loadData(true);
  }, [loadData]);

  const derived = useMemo(() => {
    if (!dataset) return null;
    const dashboard = analyticsService.getDashboardSummary(dataset);
    const ordersBreakdown = analyticsService.getOrderAnalytics(dataset);
    const { menu, categories } = analyticsService.getMenuPerformance(dataset);
    const peakHours = analyticsService.getPeakHours(dataset);
    const tables = analyticsService.getTablePerformance(dataset);
    const customers = analyticsService.getCustomerAnalytics(dataset);
    const kitchen = analyticsService.getKitchenPerformance(dataset);

    return {
      dashboard,
      ordersBreakdown,
      menu,
      categories,
      peakHours,
      tables,
      customers,
      kitchen,
    };
  }, [dataset]);

  return {
    dataset,
    range: dataset?.range ?? resolvedRange,
    derived,
    loading,
    refreshing,
    error,
    refresh,
  };
}
