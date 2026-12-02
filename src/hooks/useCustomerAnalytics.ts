import { useMemo } from 'react';
import { analyticsService, type AnalyticsDataset } from '../services/analyticsService';

export function useCustomerAnalytics(dataset: AnalyticsDataset | null) {
  return useMemo(() => {
    if (!dataset) return null;
    return analyticsService.getCustomerAnalytics(dataset);
  }, [dataset]);
}
