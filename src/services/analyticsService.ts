import {
  Timestamp,
  collection,
  doc,
  getDocs,
  limit as fbLimit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getCategories } from './categoryService';
import { getMenuItems } from './menuService';
import type {
  AnalyticsDateRangeSelection,
  MenuCategory,
  MenuItem,
  Order,
  Restaurant,
} from '../types/models';
import {
  buildMenuPerformanceReportCsv,
  buildOrdersReportCsv,
  buildSalesReportCsv,
  buildTimeSeries,
  calculatePeriodComparison,
  computeCustomerAnalytics,
  computeKitchenPerformance,
  computeMenuAndCategoryPerformance,
  computeOrderStatusBreakdown,
  computePeakHours,
  computeSalesSummary,
  computeTablePerformance,
  DEFAULT_ANALYTICS_TIMEZONE,
  resolveAnalyticsDateRange,
  sanitizeTimeZone,
  type CategoryPerformanceRow,
  type CustomerAnalyticsResult,
  type KitchenPerformanceResult,
  type MenuItemPerformanceRow,
  type MenuPerformanceResult,
  type OrderStatusBreakdown,
  type PeakHoursAnalytics,
  type PeriodComparison,
  type ResolvedAnalyticsDateRange,
  type SalesSummaryMetrics,
  type TablePerformanceResult,
  type TimeSeriesBucket,
} from '../utils/analyticsEngine';
import { toEpochMs } from '../utils/orderLifecycle';

const MAX_ORDERS_PER_RANGE = 1000;
const FALLBACK_MAX_ORDERS = 500;
const DATASET_CACHE_TTL_MS = 60_000;
const QUERY_TIMEOUT_MS = 12_000;

export interface AnalyticsDataset {
  restaurantId: string;
  range: ResolvedAnalyticsDateRange;
  orders: Order[];
  previousOrders: Order[];
  categories: MenuCategory[];
  catalogItems: MenuItem[];
  categoryNameById: Map<string, string>;
  truncated: boolean;
  usedFallbackQuery: boolean;
  fetchedAtMs: number;
}

interface CacheEntry {
  dataset: AnalyticsDataset;
  expiresAt: number;
}

const datasetCache = new Map<string, CacheEntry>();

function withTimeout<T>(promise: Promise<T>, ms: number = QUERY_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Analytics request timed out.')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isMissingIndexError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const message = (err as { message?: string })?.message ?? '';
  return (
    code === 'failed-precondition' ||
    message.toLowerCase().includes('requires an index') ||
    message.toLowerCase().includes('index')
  );
}

function normalizeOrderDoc(id: string, data: Record<string, unknown>): Order {
  return {
    ...(data as unknown as Order),
    id: (typeof data.id === 'string' && data.id) || id,
  };
}

/**
 * Bounded, restaurant-scoped Firestore query for orders within [startMs, endMs].
 * Falls back gracefully to a capped restaurantId query if the composite index
 * (restaurantId ASC, createdAt DESC) is still provisioning.
 */
export async function fetchOrdersForDateRange(
  restaurantId: string,
  startMs: number,
  endMs: number,
  maxLimit: number = MAX_ORDERS_PER_RANGE
): Promise<{ orders: Order[]; truncated: boolean; usedFallback: boolean }> {
  const ordersCol = collection(db, 'restaurants', restaurantId, 'orders');

  try {
    const q = query(
      ordersCol,
      where('restaurantId', '==', restaurantId),
      where('createdAt', '>=', Timestamp.fromMillis(startMs)),
      where('createdAt', '<=', Timestamp.fromMillis(endMs)),
      orderBy('createdAt', 'desc'),
      fbLimit(maxLimit)
    );
    const snap = await withTimeout(getDocs(q));
    const orders = snap.docs.map((d) =>
      normalizeOrderDoc(d.id, d.data() as Record<string, unknown>)
    );
    return {
      orders,
      truncated: snap.docs.length >= maxLimit,
      usedFallback: false,
    };
  } catch (err) {
    if (!isMissingIndexError(err)) {
      throw err;
    }

    // Bounded fallback (capped at 500 docs) so we never perform an unbounded scan
    const fallbackQuery = query(
      ordersCol,
      where('restaurantId', '==', restaurantId),
      fbLimit(FALLBACK_MAX_ORDERS)
    );
    const snap = await withTimeout(getDocs(fallbackQuery));
    const allOrders = snap.docs.map((d) =>
      normalizeOrderDoc(d.id, d.data() as Record<string, unknown>)
    );
    const filtered = allOrders
      .filter((order) => {
        const ms = toEpochMs(order.createdAt);
        return ms !== null && ms >= startMs && ms <= endMs;
      })
      .sort((a, b) => (toEpochMs(b.createdAt) ?? 0) - (toEpochMs(a.createdAt) ?? 0));

    return {
      orders: filtered,
      truncated: snap.docs.length >= FALLBACK_MAX_ORDERS,
      usedFallback: true,
    };
  }
}

export function clearAnalyticsCache(restaurantId?: string): void {
  if (!restaurantId) {
    datasetCache.clear();
    return;
  }
  for (const key of datasetCache.keys()) {
    if (key.startsWith(`${restaurantId}|`)) {
      datasetCache.delete(key);
    }
  }
}

/**
 * Fetches all required data for the selected date range (current orders, previous-period
 * orders for comparison, categories, and menu catalog) in a single parallel batch,
 * cached in-memory for 60s to avoid redundant Firestore reads across tabs/components.
 */
export async function fetchAnalyticsDataset(
  restaurant: Pick<Restaurant, 'restaurantId' | 'timezone'>,
  selection: AnalyticsDateRangeSelection,
  options?: { forceRefresh?: boolean; includeCatalog?: boolean }
): Promise<AnalyticsDataset> {
  const timeZone = sanitizeTimeZone(restaurant.timezone || DEFAULT_ANALYTICS_TIMEZONE);
  const range = resolveAnalyticsDateRange(selection, timeZone);
  const includeCatalog = options?.includeCatalog !== false;
  const rid = restaurant.restaurantId;
  const cacheKey = `${rid}|${range.startMs}|${range.endMs}|${range.timeZone}|${
    includeCatalog ? '1' : '0'
  }`;

  if (!options?.forceRefresh) {
    const cached = datasetCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.dataset;
    }
  }

  const [currentResult, previousResult, categories, catalogItems] = await Promise.all([
    fetchOrdersForDateRange(rid, range.startMs, range.endMs),
    fetchOrdersForDateRange(rid, range.previousStartMs, range.previousEndMs).catch(
      () => ({ orders: [] as Order[], truncated: false, usedFallback: false })
    ),
    includeCatalog ? getCategories(rid).catch(() => [] as MenuCategory[]) : Promise.resolve([] as MenuCategory[]),
    includeCatalog ? getMenuItems(rid).catch(() => [] as MenuItem[]) : Promise.resolve([] as MenuItem[]),
  ]);

  const categoryNameById = new Map<string, string>();
  for (const cat of categories) {
    if (cat.id && cat.name) {
      categoryNameById.set(cat.id, cat.name);
    }
  }

  const dataset: AnalyticsDataset = {
    restaurantId: rid,
    range,
    orders: currentResult.orders,
    previousOrders: previousResult.orders,
    categories,
    catalogItems,
    categoryNameById,
    truncated: currentResult.truncated || previousResult.truncated,
    usedFallbackQuery: currentResult.usedFallback || previousResult.usedFallback,
    fetchedAtMs: Date.now(),
  };

  datasetCache.set(cacheKey, {
    dataset,
    expiresAt: Date.now() + DATASET_CACHE_TTL_MS,
  });

  return dataset;
}

/**
 * Best-effort daily rollup writer to `restaurants/{restaurantId}/analyticsDaily/{YYYY-MM-DD}`.
 * Matches `isValidDailyAnalyticsDoc` in `firestore.rules` strictly.
 */
export async function syncDailyAnalyticsRollup(
  restaurantId: string,
  dateKey: string,
  dayOrders: readonly Order[],
  options?: { timezone?: string; currency?: string }
): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;

  const timeZone = sanitizeTimeZone(options?.timezone || DEFAULT_ANALYTICS_TIMEZONE);
  const currency = (options?.currency || dayOrders[0]?.currency || 'INR').trim().slice(0, 10) || 'INR';
  const sales = computeSalesSummary(dayOrders);
  const peakHours = computePeakHours(dayOrders, timeZone);

  let subtotalTotal = 0;
  let taxTotal = 0;
  let serviceChargeTotal = 0;
  for (const order of dayOrders) {
    if (order.status === 'CANCELLED') continue;
    subtotalTotal += Number.isFinite(order.subtotal) ? order.subtotal : 0;
    taxTotal += Number.isFinite(order.tax) ? order.tax : 0;
    serviceChargeTotal += Number.isFinite(order.serviceCharge) ? order.serviceCharge : 0;
  }

  const hourlyOrders: Record<string, number> = {};
  const hourlyRevenue: Record<string, number> = {};
  for (const bucket of peakHours.hourly) {
    if (bucket.orders > 0 || bucket.revenue > 0) {
      const key = String(bucket.hour).padStart(2, '0');
      hourlyOrders[key] = bucket.orders;
      hourlyRevenue[key] = Math.round(bucket.revenue * 100) / 100;
    }
  }

  const payload = {
    restaurantId,
    date: dateKey,
    timezone: timeZone.slice(0, 64),
    currency,
    orderCount: sales.totalOrders,
    completedOrders: sales.completedOrders,
    cancelledOrders: sales.cancelledOrders,
    grossOrderValue: sales.grossOrderValue,
    completedRevenue: sales.completedRevenue,
    cancelledValue: sales.cancelledValue,
    subtotalTotal: Math.round(subtotalTotal * 100) / 100,
    taxTotal: Math.round(taxTotal * 100) / 100,
    serviceChargeTotal: Math.round(serviceChargeTotal * 100) / 100,
    hourlyOrders,
    hourlyRevenue,
    updatedAt: serverTimestamp(),
  };

  const docRef = doc(db, 'restaurants', restaurantId, 'analyticsDaily', dateKey);
  await setDoc(docRef, payload);
}

// -----------------------------------------------------------------------------
// Structured Analytics Facade Derivations
// -----------------------------------------------------------------------------
export interface DashboardAnalyticsSummary {
  sales: SalesSummaryMetrics;
  previousSales: SalesSummaryMetrics;
  comparisons: {
    completedRevenue: PeriodComparison;
    totalOrders: PeriodComparison;
    completedOrders: PeriodComparison;
    cancelledOrders: PeriodComparison;
    averageOrderValue: PeriodComparison;
  };
  timeSeries: TimeSeriesBucket[];
}

export function getDashboardSummary(dataset: AnalyticsDataset): DashboardAnalyticsSummary {
  const sales = computeSalesSummary(dataset.orders);
  const previousSales = computeSalesSummary(dataset.previousOrders);
  const cmpLabel = dataset.range.comparisonLabel;

  return {
    sales,
    previousSales,
    comparisons: {
      completedRevenue: calculatePeriodComparison(
        sales.completedRevenue,
        previousSales.completedRevenue,
        cmpLabel
      ),
      totalOrders: calculatePeriodComparison(sales.totalOrders, previousSales.totalOrders, cmpLabel),
      completedOrders: calculatePeriodComparison(
        sales.completedOrders,
        previousSales.completedOrders,
        cmpLabel
      ),
      cancelledOrders: calculatePeriodComparison(
        sales.cancelledOrders,
        previousSales.cancelledOrders,
        cmpLabel
      ),
      averageOrderValue: calculatePeriodComparison(
        sales.averageOrderValue,
        previousSales.averageOrderValue,
        cmpLabel
      ),
    },
    timeSeries: buildTimeSeries(dataset.orders, dataset.range),
  };
}

export function getSalesAnalytics(dataset: AnalyticsDataset) {
  return getDashboardSummary(dataset);
}

export function getOrderAnalytics(dataset: AnalyticsDataset): OrderStatusBreakdown {
  return computeOrderStatusBreakdown(dataset.orders);
}

export function getMenuPerformance(dataset: AnalyticsDataset): {
  menu: MenuPerformanceResult;
  categories: CategoryPerformanceRow[];
} {
  return computeMenuAndCategoryPerformance(dataset.orders, {
    categoryNameById: dataset.categoryNameById,
    catalogItems: dataset.catalogItems,
  });
}

export function getCategoryPerformance(dataset: AnalyticsDataset): CategoryPerformanceRow[] {
  return getMenuPerformance(dataset).categories;
}

export function getCustomerAnalytics(dataset: AnalyticsDataset): CustomerAnalyticsResult {
  return computeCustomerAnalytics(dataset.orders);
}

export function getTablePerformance(dataset: AnalyticsDataset): TablePerformanceResult {
  return computeTablePerformance(dataset.orders);
}

export function getKitchenPerformance(dataset: AnalyticsDataset): KitchenPerformanceResult {
  return computeKitchenPerformance(dataset.orders);
}

export function getPeakHours(dataset: AnalyticsDataset): PeakHoursAnalytics {
  return computePeakHours(dataset.orders, dataset.range.timeZone);
}

// -----------------------------------------------------------------------------
// Safe CSV Report Export Helpers
// -----------------------------------------------------------------------------
function sanitizeFilenameSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportOrdersReport(
  restaurantSlug: string,
  orders: readonly Order[],
  range: ResolvedAnalyticsDateRange
): void {
  const csv = buildOrdersReportCsv(orders, range.timeZone);
  const slug = sanitizeFilenameSegment(restaurantSlug || 'restaurant');
  const filename = `${slug}-orders-${range.startDateKey}_to_${range.endDateKey}.csv`;
  triggerCsvDownload(csv, filename);
}

export function exportSalesReport(
  restaurantSlug: string,
  orders: readonly Order[],
  range: ResolvedAnalyticsDateRange
): void {
  const csv = buildSalesReportCsv(orders, range);
  const slug = sanitizeFilenameSegment(restaurantSlug || 'restaurant');
  const filename = `${slug}-sales-${range.startDateKey}_to_${range.endDateKey}.csv`;
  triggerCsvDownload(csv, filename);
}

export function exportMenuReport(
  restaurantSlug: string,
  items: readonly MenuItemPerformanceRow[],
  range: ResolvedAnalyticsDateRange
): void {
  const csv = buildMenuPerformanceReportCsv(items);
  const slug = sanitizeFilenameSegment(restaurantSlug || 'restaurant');
  const filename = `${slug}-menu-performance-${range.startDateKey}_to_${range.endDateKey}.csv`;
  triggerCsvDownload(csv, filename);
}

export const analyticsService = {
  fetchOrdersForDateRange,
  fetchAnalyticsDataset,
  clearAnalyticsCache,
  syncDailyAnalyticsRollup,
  getDashboardSummary,
  getSalesAnalytics,
  getOrderAnalytics,
  getMenuPerformance,
  getCategoryPerformance,
  getCustomerAnalytics,
  getTablePerformance,
  getKitchenPerformance,
  getPeakHours,
  exportOrdersReport,
  exportSalesReport,
  exportMenuReport,
};
