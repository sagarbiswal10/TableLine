import { useMemo } from 'react';
import { analyticsService, type AnalyticsDataset } from '../services/analyticsService';

export function useSalesAnalytics(dataset: AnalyticsDataset | null) {
  return useMemo(() => {
    if (!dataset) return null;
    return {
      summary: analyticsService.getSalesAnalytics(dataset),
      ordersBreakdown: analyticsService.getOrderAnalytics(dataset),
    };
  }, [dataset]);
}
