import { useMemo } from 'react';
import { analyticsService, type AnalyticsDataset } from '../services/analyticsService';

export function useKitchenAnalytics(dataset: AnalyticsDataset | null) {
  return useMemo(() => {
    if (!dataset) return null;
    return analyticsService.getKitchenPerformance(dataset);
  }, [dataset]);
}
