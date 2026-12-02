import { useMemo } from 'react';
import { analyticsService, type AnalyticsDataset } from '../services/analyticsService';

export function useMenuAnalytics(dataset: AnalyticsDataset | null) {
  return useMemo(() => {
    if (!dataset) return null;
    return analyticsService.getMenuPerformance(dataset);
  }, [dataset]);
}
