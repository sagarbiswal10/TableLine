import { OrderStatus } from '../constants/roles';
import type {
  AnalyticsDatePreset,
  AnalyticsDateRangeSelection,
  MenuItem,
  Order,
} from '../types/models';
import { toEpochMs } from './orderLifecycle';

export const DEFAULT_ANALYTICS_TIMEZONE = 'Asia/Kolkata';
export const MAX_CUSTOM_RANGE_DAYS = 180;

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function roundOneDecimal(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

export function sanitizeTimeZone(tz?: string | null): string {
  const candidate = (tz || '').trim() || DEFAULT_ANALYTICS_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return DEFAULT_ANALYTICS_TIMEZONE;
  }
}

export interface ZonedDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number;
  second: number;
  weekdayIndex: number; // 0=Sunday .. 6=Saturday
  dateKey: string; // YYYY-MM-DD
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export const WEEKDAY_NAMES: readonly string[] = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function pad2(n: number): string {
  return String(Math.trunc(n)).padStart(2, '0');
}

export function getZonedDateParts(date: Date, timeZone: string): ZonedDateParts {
  const safeTz = sanitizeTimeZone(timeZone);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const getNum = (type: string): number => {
    const val = parts.find((p) => p.type === type)?.value ?? '0';
    const parsed = Number.parseInt(val, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const year = getNum('year');
  const month = getNum('month');
  const day = getNum('day');
  const rawHour = getNum('hour');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = getNum('minute');
  const second = getNum('second');
  const weekdayShort = parts.find((p) => p.type === 'weekday')?.value ?? 'Sun';
  const weekdayIndex = WEEKDAY_MAP[weekdayShort] ?? 0;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekdayIndex,
    dateKey: `${year}-${pad2(month)}-${pad2(day)}`,
  };
}

/**
 * Converts a wall-clock date/time in a target IANA timezone (e.g. Asia/Kolkata)
 * into its exact UTC epoch milliseconds.
 */
export function zonedWallTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timeZone: string
): number {
  const safeTz = sanitizeTimeZone(timeZone);
  const targetUtcAsIfUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  let guess = targetUtcAsIfUtc;

  // Two-pass convergence handles half-hour zones (IST +05:30) and DST transitions accurately
  for (let i = 0; i < 3; i += 1) {
    const actual = getZonedDateParts(new Date(guess), safeTz);
    const actualAsUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
      ms
    );
    const diff = targetUtcAsIfUtc - actualAsUtc;
    if (diff === 0) break;
    guess += diff;
  }

  return guess;
}

export function addCalendarDays(
  year: number,
  month: number,
  day: number,
  deltaDays: number
): { year: number; month: number; day: number; dateKey: string } {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const dy = d.getUTCDate();
  return { year: y, month: m, day: dy, dateKey: `${y}-${pad2(m)}-${pad2(dy)}` };
}

export function parseDateKey(
  dateKey?: string | null
): { year: number; month: number; day: number } | null {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey.trim())) return null;
  const [y, m, d] = dateKey.trim().split('-').map((n) => Number.parseInt(n, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return { year: y, month: m, day: d };
}

export function daysBetweenDateKeys(startKey: string, endKey: string): number {
  const s = parseDateKey(startKey);
  const e = parseDateKey(endKey);
  if (!s || !e) return 1;
  const diffMs = Date.UTC(e.year, e.month - 1, e.day) - Date.UTC(s.year, s.month - 1, s.day);
  return Math.max(1, Math.floor(diffMs / 86_400_000) + 1);
}

export type ChartGranularity = 'hour' | 'day' | 'week';

export interface ResolvedAnalyticsDateRange {
  preset: AnalyticsDatePreset;
  timeZone: string;
  startDateKey: string;
  endDateKey: string;
  startMs: number;
  endMs: number;
  dayCount: number;
  previousStartDateKey: string;
  previousEndDateKey: string;
  previousStartMs: number;
  previousEndMs: number;
  label: string;
  comparisonLabel: string;
  granularity: ChartGranularity;
}

export const ANALYTICS_PRESET_LABELS: Record<AnalyticsDatePreset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  last_7_days: 'Last 7 Days',
  last_30_days: 'Last 30 Days',
  this_month: 'This Month',
  last_month: 'Last Month',
  custom: 'Custom Range',
};

export function resolveAnalyticsDateRange(
  selection: AnalyticsDateRangeSelection,
  timeZone: string = DEFAULT_ANALYTICS_TIMEZONE,
  now: Date = new Date()
): ResolvedAnalyticsDateRange {
  const tz = sanitizeTimeZone(timeZone);
  const todayParts = getZonedDateParts(now, tz);

  let start = { year: todayParts.year, month: todayParts.month, day: todayParts.day };
  let end = { year: todayParts.year, month: todayParts.month, day: todayParts.day };
  let comparisonLabel = 'vs yesterday';

  switch (selection.preset) {
    case 'today': {
      comparisonLabel = 'vs yesterday';
      break;
    }
    case 'yesterday': {
      const y = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, -1);
      start = y;
      end = y;
      comparisonLabel = 'vs day before';
      break;
    }
    case 'last_7_days': {
      start = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, -6);
      comparisonLabel = 'vs previous 7 days';
      break;
    }
    case 'last_30_days': {
      start = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, -29);
      comparisonLabel = 'vs previous 30 days';
      break;
    }
    case 'this_month': {
      start = { year: todayParts.year, month: todayParts.month, day: 1 };
      comparisonLabel = 'vs previous period';
      break;
    }
    case 'last_month': {
      const firstOfThisMonth = new Date(Date.UTC(todayParts.year, todayParts.month - 1, 1));
      const lastOfPrevMonth = new Date(firstOfThisMonth.getTime() - 86_400_000);
      const pmYear = lastOfPrevMonth.getUTCFullYear();
      const pmMonth = lastOfPrevMonth.getUTCMonth() + 1;
      const pmDays = lastOfPrevMonth.getUTCDate();
      start = { year: pmYear, month: pmMonth, day: 1 };
      end = { year: pmYear, month: pmMonth, day: pmDays };
      comparisonLabel = 'vs prior month';
      break;
    }
    case 'custom': {
      const parsedStart = parseDateKey(selection.customStartDate) ?? start;
      const parsedEnd = parseDateKey(selection.customEndDate) ?? parsedStart;
      const startUtc = Date.UTC(parsedStart.year, parsedStart.month - 1, parsedStart.day);
      const endUtc = Date.UTC(parsedEnd.year, parsedEnd.month - 1, parsedEnd.day);
      if (startUtc <= endUtc) {
        start = parsedStart;
        end = parsedEnd;
      } else {
        start = parsedEnd;
        end = parsedStart;
      }
      // Enforce maximum span so unbounded historical scans are never issued
      const spanDays =
        Math.floor(
          (Date.UTC(end.year, end.month - 1, end.day) -
            Date.UTC(start.year, start.month - 1, start.day)) /
            86_400_000
        ) + 1;
      if (spanDays > MAX_CUSTOM_RANGE_DAYS) {
        start = addCalendarDays(end.year, end.month, end.day, -(MAX_CUSTOM_RANGE_DAYS - 1));
      }
      comparisonLabel = 'vs previous period';
      break;
    }
  }

  const startDateKey = `${start.year}-${pad2(start.month)}-${pad2(start.day)}`;
  const endDateKey = `${end.year}-${pad2(end.month)}-${pad2(end.day)}`;
  const dayCount = daysBetweenDateKeys(startDateKey, endDateKey);

  const startMs = zonedWallTimeToUtcMs(start.year, start.month, start.day, 0, 0, 0, 0, tz);
  const endMs = zonedWallTimeToUtcMs(end.year, end.month, end.day, 23, 59, 59, 999, tz);

  const prevEnd = addCalendarDays(start.year, start.month, start.day, -1);
  const prevStart = addCalendarDays(prevEnd.year, prevEnd.month, prevEnd.day, -(dayCount - 1));

  const previousStartMs = zonedWallTimeToUtcMs(
    prevStart.year,
    prevStart.month,
    prevStart.day,
    0,
    0,
    0,
    0,
    tz
  );
  const previousEndMs = zonedWallTimeToUtcMs(
    prevEnd.year,
    prevEnd.month,
    prevEnd.day,
    23,
    59,
    59,
    999,
    tz
  );

  const granularity: ChartGranularity =
    dayCount <= 1 ? 'hour' : dayCount <= 35 ? 'day' : 'week';

  const label =
    selection.preset === 'custom'
      ? `${startDateKey} to ${endDateKey}`
      : ANALYTICS_PRESET_LABELS[selection.preset];

  return {
    preset: selection.preset,
    timeZone: tz,
    startDateKey,
    endDateKey,
    startMs,
    endMs,
    dayCount,
    previousStartDateKey: prevStart.dateKey,
    previousEndDateKey: prevEnd.dateKey,
    previousStartMs,
    previousEndMs,
    label,
    comparisonLabel,
    granularity,
  };
}

// -----------------------------------------------------------------------------
// Period Comparison (Safe against zero division / Infinity)
// -----------------------------------------------------------------------------
export interface PeriodComparison {
  current: number;
  previous: number;
  percentChange: number | null;
  direction: 'up' | 'down' | 'flat' | 'none';
  formatted: string;
  comparisonLabel: string;
}

export function calculatePeriodComparison(
  current: number,
  previous: number,
  comparisonLabel: string
): PeriodComparison {
  const safeCurrent = Number.isFinite(current) ? current : 0;
  const safePrevious = Number.isFinite(previous) ? previous : 0;

  if (safePrevious <= 0) {
    return {
      current: safeCurrent,
      previous: 0,
      percentChange: null,
      direction: 'none',
      formatted: 'No previous-period data',
      comparisonLabel,
    };
  }

  const rawPct = ((safeCurrent - safePrevious) / safePrevious) * 100;
  const rounded = roundOneDecimal(rawPct);

  if (rounded > 0) {
    return {
      current: safeCurrent,
      previous: safePrevious,
      percentChange: rounded,
      direction: 'up',
      formatted: `↑ ${Math.abs(rounded)}%`,
      comparisonLabel,
    };
  }
  if (rounded < 0) {
    return {
      current: safeCurrent,
      previous: safePrevious,
      percentChange: rounded,
      direction: 'down',
      formatted: `↓ ${Math.abs(rounded)}%`,
      comparisonLabel,
    };
  }
  return {
    current: safeCurrent,
    previous: safePrevious,
    percentChange: 0,
    direction: 'flat',
    formatted: '0%',
    comparisonLabel,
  };
}

// -----------------------------------------------------------------------------
// Sales & Revenue Summary (Strict Unified Formulas)
// -----------------------------------------------------------------------------
export interface SalesSummaryMetrics {
  totalOrders: number;
  validOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  activeOrders: number;
  grossOrderValue: number;
  completedRevenue: number;
  cancelledValue: number;
  inProgressValue: number;
  completedSubtotal: number;
  completedTax: number;
  completedServiceCharge: number;
  averageOrderValue: number;
}

const ACTIVE_STATUS_SET = new Set<OrderStatus>([
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
]);

export function computeSalesSummary(orders: readonly Order[]): SalesSummaryMetrics {
  let totalOrders = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let activeOrders = 0;

  let grossOrderValue = 0;
  let completedRevenue = 0;
  let cancelledValue = 0;
  let inProgressValue = 0;
  let completedSubtotal = 0;
  let completedTax = 0;
  let completedServiceCharge = 0;

  for (const order of orders) {
    totalOrders += 1;
    const total = Number.isFinite(order.total) ? Math.max(0, order.total) : 0;
    const subtotal = Number.isFinite(order.subtotal) ? Math.max(0, order.subtotal) : total;
    const tax = Number.isFinite(order.tax) ? Math.max(0, order.tax) : 0;
    const serviceCharge = Number.isFinite(order.serviceCharge)
      ? Math.max(0, order.serviceCharge)
      : 0;

    grossOrderValue += total;

    if (order.status === OrderStatus.COMPLETED) {
      completedOrders += 1;
      completedRevenue += total;
      completedSubtotal += subtotal;
      completedTax += tax;
      completedServiceCharge += serviceCharge;
    } else if (order.status === OrderStatus.CANCELLED) {
      cancelledOrders += 1;
      cancelledValue += total;
    } else if (ACTIVE_STATUS_SET.has(order.status)) {
      activeOrders += 1;
      inProgressValue += total;
    }
  }

  const validOrders = totalOrders - cancelledOrders;
  const averageOrderValue =
    completedOrders > 0 ? roundMoney(completedRevenue / completedOrders) : 0;

  return {
    totalOrders,
    validOrders,
    completedOrders,
    cancelledOrders,
    activeOrders,
    grossOrderValue: roundMoney(grossOrderValue),
    completedRevenue: roundMoney(completedRevenue),
    cancelledValue: roundMoney(cancelledValue),
    inProgressValue: roundMoney(inProgressValue),
    completedSubtotal: roundMoney(completedSubtotal),
    completedTax: roundMoney(completedTax),
    completedServiceCharge: roundMoney(completedServiceCharge),
    averageOrderValue,
  };
}

// -----------------------------------------------------------------------------
// Time Series Chart Buckets (Hour / Day / Week in Restaurant Timezone)
// -----------------------------------------------------------------------------
export interface TimeSeriesBucket {
  key: string;
  label: string;
  shortLabel: string;
  tooltipLabel: string;
  orders: number;
  completedOrders: number;
  cancelledOrders: number;
  completedRevenue: number;
  grossValue: number;
  cancelledValue: number;
}

export function formatHour12(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${period}`;
}

export function formatHourWindowLabel(hour24: number): string {
  return `${formatHour12(hour24)} – ${formatHour12((hour24 + 1) % 24)}`;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatDateKeyShort(dateKey: string): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return dateKey;
  return `${parsed.day} ${MONTH_SHORT[parsed.month - 1]}`;
}

export function buildTimeSeries(
  orders: readonly Order[],
  range: ResolvedAnalyticsDateRange
): TimeSeriesBucket[] {
  const buckets = new Map<string, TimeSeriesBucket>();

  if (range.granularity === 'hour') {
    for (let h = 0; h < 24; h += 1) {
      const key = String(h);
      buckets.set(key, {
        key,
        label: formatHourWindowLabel(h),
        shortLabel: formatHour12(h),
        tooltipLabel: `${formatDateKeyShort(range.startDateKey)} · ${formatHourWindowLabel(h)}`,
        orders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        completedRevenue: 0,
        grossValue: 0,
        cancelledValue: 0,
      });
    }

    for (const order of orders) {
      const ms = toEpochMs(order.createdAt);
      if (ms === null) continue;
      const zoned = getZonedDateParts(new Date(ms), range.timeZone);
      const bucket = buckets.get(String(zoned.hour));
      if (!bucket) continue;
      const total = Number.isFinite(order.total) ? Math.max(0, order.total) : 0;
      bucket.orders += 1;
      bucket.grossValue = roundMoney(bucket.grossValue + total);
      if (order.status === OrderStatus.COMPLETED) {
        bucket.completedOrders += 1;
        bucket.completedRevenue = roundMoney(bucket.completedRevenue + total);
      } else if (order.status === OrderStatus.CANCELLED) {
        bucket.cancelledOrders += 1;
        bucket.cancelledValue = roundMoney(bucket.cancelledValue + total);
      }
    }

    return Array.from(buckets.values());
  }

  const parsedStart = parseDateKey(range.startDateKey);
  if (!parsedStart) return [];

  if (range.granularity === 'day') {
    for (let i = 0; i < range.dayCount; i += 1) {
      const cur = addCalendarDays(parsedStart.year, parsedStart.month, parsedStart.day, i);
      const short = formatDateKeyShort(cur.dateKey);
      buckets.set(cur.dateKey, {
        key: cur.dateKey,
        label: short,
        shortLabel: short,
        tooltipLabel: short,
        orders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        completedRevenue: 0,
        grossValue: 0,
        cancelledValue: 0,
      });
    }

    for (const order of orders) {
      const ms = toEpochMs(order.createdAt);
      if (ms === null) continue;
      const zoned = getZonedDateParts(new Date(ms), range.timeZone);
      const bucket = buckets.get(zoned.dateKey);
      if (!bucket) continue;
      const total = Number.isFinite(order.total) ? Math.max(0, order.total) : 0;
      bucket.orders += 1;
      bucket.grossValue = roundMoney(bucket.grossValue + total);
      if (order.status === OrderStatus.COMPLETED) {
        bucket.completedOrders += 1;
        bucket.completedRevenue = roundMoney(bucket.completedRevenue + total);
      } else if (order.status === OrderStatus.CANCELLED) {
        bucket.cancelledOrders += 1;
        bucket.cancelledValue = roundMoney(bucket.cancelledValue + total);
      }
    }

    return Array.from(buckets.values());
  }

  // Weekly buckets for ranges > 35 days
  const dateKeyToWeekKey = new Map<string, string>();
  const totalWeeks = Math.ceil(range.dayCount / 7);
  for (let w = 0; w < totalWeeks; w += 1) {
    const startOffset = w * 7;
    const endOffset = Math.min(range.dayCount - 1, startOffset + 6);
    const wStart = addCalendarDays(parsedStart.year, parsedStart.month, parsedStart.day, startOffset);
    const wEnd = addCalendarDays(parsedStart.year, parsedStart.month, parsedStart.day, endOffset);
    const weekKey = `${wStart.dateKey}_${wEnd.dateKey}`;
    const short = formatDateKeyShort(wStart.dateKey);
    const full = `${formatDateKeyShort(wStart.dateKey)} – ${formatDateKeyShort(wEnd.dateKey)}`;
    buckets.set(weekKey, {
      key: weekKey,
      label: full,
      shortLabel: short,
      tooltipLabel: full,
      orders: 0,
      completedOrders: 0,
      cancelledOrders: 0,
      completedRevenue: 0,
      grossValue: 0,
      cancelledValue: 0,
    });
    for (let d = startOffset; d <= endOffset; d += 1) {
      const dk = addCalendarDays(parsedStart.year, parsedStart.month, parsedStart.day, d).dateKey;
      dateKeyToWeekKey.set(dk, weekKey);
    }
  }

  for (const order of orders) {
    const ms = toEpochMs(order.createdAt);
    if (ms === null) continue;
    const zoned = getZonedDateParts(new Date(ms), range.timeZone);
    const weekKey = dateKeyToWeekKey.get(zoned.dateKey);
    if (!weekKey) continue;
    const bucket = buckets.get(weekKey);
    if (!bucket) continue;
    const total = Number.isFinite(order.total) ? Math.max(0, order.total) : 0;
    bucket.orders += 1;
    bucket.grossValue = roundMoney(bucket.grossValue + total);
    if (order.status === OrderStatus.COMPLETED) {
      bucket.completedOrders += 1;
      bucket.completedRevenue = roundMoney(bucket.completedRevenue + total);
    } else if (order.status === OrderStatus.CANCELLED) {
      bucket.cancelledOrders += 1;
      bucket.cancelledValue = roundMoney(bucket.cancelledValue + total);
    }
  }

  return Array.from(buckets.values());
}

// -----------------------------------------------------------------------------
// Order Status Breakdown & Distribution
// -----------------------------------------------------------------------------
export interface OrderStatusBreakdown {
  total: number;
  counts: Record<OrderStatus, number>;
  completedCount: number;
  cancelledCount: number;
  otherActiveCount: number;
  completedPercent: number;
  cancelledPercent: number;
  otherPercent: number;
}

export function computeOrderStatusBreakdown(orders: readonly Order[]): OrderStatusBreakdown {
  const counts: Record<OrderStatus, number> = {
    [OrderStatus.PENDING]: 0,
    [OrderStatus.CONFIRMED]: 0,
    [OrderStatus.PREPARING]: 0,
    [OrderStatus.READY]: 0,
    [OrderStatus.COMPLETED]: 0,
    [OrderStatus.CANCELLED]: 0,
  };

  for (const order of orders) {
    if (order.status in counts) {
      counts[order.status] += 1;
    }
  }

  const total = orders.length;
  const completedCount = counts[OrderStatus.COMPLETED];
  const cancelledCount = counts[OrderStatus.CANCELLED];
  const otherActiveCount =
    counts[OrderStatus.PENDING] +
    counts[OrderStatus.CONFIRMED] +
    counts[OrderStatus.PREPARING] +
    counts[OrderStatus.READY];

  const completedPercent = total > 0 ? roundOneDecimal((completedCount / total) * 100) : 0;
  const cancelledPercent = total > 0 ? roundOneDecimal((cancelledCount / total) * 100) : 0;
  const otherPercent =
    total > 0
      ? Math.max(0, roundOneDecimal(100 - completedPercent - cancelledPercent))
      : 0;

  return {
    total,
    counts,
    completedCount,
    cancelledCount,
    otherActiveCount,
    completedPercent,
    cancelledPercent,
    otherPercent,
  };
}

// -----------------------------------------------------------------------------
// Menu Performance & Category Performance (Snapshot-Authoritative)
// -----------------------------------------------------------------------------
export interface MenuItemPerformanceRow {
  menuItemId: string;
  name: string;
  categoryId: string;
  categoryName: string;
  quantitySold: number;
  orderCount: number;
  revenue: number;
  averageSellingPrice: number;
  statusTag?: 'Low Sales' | 'Needs Attention';
}

export interface MenuPerformanceResult {
  allItems: MenuItemPerformanceRow[];
  bestSellingItem: MenuItemPerformanceRow | null;
  lowPerformingItems: MenuItemPerformanceRow[];
  totalUnitsSold: number;
  totalItemRevenue: number;
}

export interface CategoryPerformanceRow {
  categoryId: string;
  categoryName: string;
  quantitySold: number;
  orderCount: number;
  revenue: number;
  revenuePercent: number;
}

export function computeMenuAndCategoryPerformance(
  orders: readonly Order[],
  options?: {
    categoryNameById?: ReadonlyMap<string, string>;
    catalogItems?: readonly MenuItem[];
  }
): {
  menu: MenuPerformanceResult;
  categories: CategoryPerformanceRow[];
} {
  const categoryNameById = options?.categoryNameById;
  const itemAgg = new Map<
    string,
    {
      menuItemId: string;
      name: string;
      categoryId: string;
      categoryName: string;
      quantitySold: number;
      orderIds: Set<string>;
      revenue: number;
    }
  >();

  const catAgg = new Map<
    string,
    {
      categoryId: string;
      categoryName: string;
      quantitySold: number;
      orderIds: Set<string>;
      revenue: number;
    }
  >();

  let totalUnitsSold = 0;
  let totalItemRevenue = 0;

  for (const order of orders) {
    if (order.status === OrderStatus.CANCELLED) continue;
    const items = Array.isArray(order.items) ? order.items : [];

    for (const item of items) {
      const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
      if (qty <= 0) continue;

      // Authoritative snapshot revenue: prefer itemTotal, fallback to unitPrice * qty
      const snapshotLineRevenue = Number.isFinite(item.itemTotal)
        ? Math.max(0, item.itemTotal)
        : roundMoney((Number.isFinite(item.unitPrice) ? item.unitPrice : 0) * qty);

      const resolvedCategoryId = (item.categoryId || '').trim() || 'uncategorized';
      const resolvedCategoryName =
        (item.categoryName || '').trim() ||
        categoryNameById?.get(resolvedCategoryId)?.trim() ||
        'Uncategorized';

      const itemKey = (item.menuItemId || '').trim() || `name:${item.name.trim().toLowerCase()}`;
      const existingItem = itemAgg.get(itemKey);
      if (existingItem) {
        existingItem.quantitySold += qty;
        existingItem.revenue = roundMoney(existingItem.revenue + snapshotLineRevenue);
        existingItem.orderIds.add(order.id);
        if (existingItem.categoryName === 'Uncategorized' && resolvedCategoryName !== 'Uncategorized') {
          existingItem.categoryName = resolvedCategoryName;
        }
      } else {
        itemAgg.set(itemKey, {
          menuItemId: item.menuItemId || itemKey,
          name: item.name || 'Unnamed Dish',
          categoryId: resolvedCategoryId,
          categoryName: resolvedCategoryName,
          quantitySold: qty,
          orderIds: new Set([order.id]),
          revenue: roundMoney(snapshotLineRevenue),
        });
      }

      const catKey =
        resolvedCategoryId !== 'uncategorized'
          ? resolvedCategoryId
          : `name:${resolvedCategoryName.toLowerCase()}`;
      const existingCat = catAgg.get(catKey);
      if (existingCat) {
        existingCat.quantitySold += qty;
        existingCat.revenue = roundMoney(existingCat.revenue + snapshotLineRevenue);
        existingCat.orderIds.add(order.id);
      } else {
        catAgg.set(catKey, {
          categoryId: resolvedCategoryId,
          categoryName: resolvedCategoryName,
          quantitySold: qty,
          orderIds: new Set([order.id]),
          revenue: roundMoney(snapshotLineRevenue),
        });
      }

      totalUnitsSold += qty;
      totalItemRevenue = roundMoney(totalItemRevenue + snapshotLineRevenue);
    }
  }

  const allItems: MenuItemPerformanceRow[] = Array.from(itemAgg.values())
    .map((entry) => ({
      menuItemId: entry.menuItemId,
      name: entry.name,
      categoryId: entry.categoryId,
      categoryName: entry.categoryName,
      quantitySold: entry.quantitySold,
      orderCount: entry.orderIds.size,
      revenue: roundMoney(entry.revenue),
      averageSellingPrice:
        entry.quantitySold > 0 ? roundMoney(entry.revenue / entry.quantitySold) : 0,
    }))
    .sort((a, b) => {
      if (b.quantitySold !== a.quantitySold) return b.quantitySold - a.quantitySold;
      return b.revenue - a.revenue;
    });

  const bestSellingItem = allItems.length > 0 ? allItems[0] : null;

  // Low Performing Items: active/published menu items with zero sales OR lowest-volume sold items
  const soldIds = new Set(allItems.map((i) => i.menuItemId));
  const zeroSaleCatalogRows: MenuItemPerformanceRow[] = (options?.catalogItems || [])
    .filter((m) => m.isPublished && m.isAvailable && !soldIds.has(m.id))
    .map((m) => ({
      menuItemId: m.id,
      name: m.name,
      categoryId: m.categoryId || 'uncategorized',
      categoryName: categoryNameById?.get(m.categoryId)?.trim() || 'Uncategorized',
      quantitySold: 0,
      orderCount: 0,
      revenue: 0,
      averageSellingPrice: roundMoney(m.price),
      statusTag: 'Needs Attention' as const,
    }));

  const soldAscending = [...allItems]
    .sort((a, b) => {
      if (a.quantitySold !== b.quantitySold) return a.quantitySold - b.quantitySold;
      return a.revenue - b.revenue;
    })
    .map((row) => ({
      ...row,
      statusTag: 'Low Sales' as const,
    }));

  // Only surface sold items as low-performing if there are multiple items sold (avoid labeling the sole bestseller as low sales)
  const lowPerformingPool =
    zeroSaleCatalogRows.length > 0
      ? [...zeroSaleCatalogRows, ...(allItems.length > 1 ? soldAscending : [])]
      : allItems.length > 1
      ? soldAscending
      : [];

  const lowPerformingItems = lowPerformingPool.slice(0, 8);

  const categories: CategoryPerformanceRow[] = Array.from(catAgg.values())
    .map((entry) => ({
      categoryId: entry.categoryId,
      categoryName: entry.categoryName,
      quantitySold: entry.quantitySold,
      orderCount: entry.orderIds.size,
      revenue: roundMoney(entry.revenue),
      revenuePercent:
        totalItemRevenue > 0 ? roundOneDecimal((entry.revenue / totalItemRevenue) * 100) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    menu: {
      allItems,
      bestSellingItem,
      lowPerformingItems,
      totalUnitsSold,
      totalItemRevenue,
    },
    categories,
  };
}

// -----------------------------------------------------------------------------
// Peak Ordering Hours & Busiest Day (Strictly Restaurant Timezone)
// -----------------------------------------------------------------------------
export interface HourlyDemandBucket {
  hour: number;
  label: string;
  shortLabel: string;
  orders: number;
  revenue: number;
}

export interface WeekdayDemandBucket {
  weekdayIndex: number;
  dayName: string;
  orders: number;
  revenue: number;
}

export interface PeakHoursAnalytics {
  hourly: HourlyDemandBucket[];
  weekdays: WeekdayDemandBucket[];
  busiestHour: HourlyDemandBucket | null;
  busiestDay: WeekdayDemandBucket | null;
  topHours: HourlyDemandBucket[];
}

export function computePeakHours(
  orders: readonly Order[],
  timeZone: string = DEFAULT_ANALYTICS_TIMEZONE
): PeakHoursAnalytics {
  const tz = sanitizeTimeZone(timeZone);
  const hourly: HourlyDemandBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: formatHourWindowLabel(hour),
    shortLabel: formatHour12(hour),
    orders: 0,
    revenue: 0,
  }));

  const weekdays: WeekdayDemandBucket[] = WEEKDAY_NAMES.map((dayName, weekdayIndex) => ({
    weekdayIndex,
    dayName,
    orders: 0,
    revenue: 0,
  }));

  for (const order of orders) {
    if (order.status === OrderStatus.CANCELLED) continue;
    const ms = toEpochMs(order.createdAt);
    if (ms === null) continue;
    const zoned = getZonedDateParts(new Date(ms), tz);
    const total = Number.isFinite(order.total) ? Math.max(0, order.total) : 0;
    const isCompleted = order.status === OrderStatus.COMPLETED;

    hourly[zoned.hour].orders += 1;
    if (isCompleted) {
      hourly[zoned.hour].revenue = roundMoney(hourly[zoned.hour].revenue + total);
    }

    weekdays[zoned.weekdayIndex].orders += 1;
    if (isCompleted) {
      weekdays[zoned.weekdayIndex].revenue = roundMoney(
        weekdays[zoned.weekdayIndex].revenue + total
      );
    }
  }

  const nonZeroHours = hourly.filter((h) => h.orders > 0);
  const sortedHours = [...nonZeroHours].sort((a, b) => {
    if (b.orders !== a.orders) return b.orders - a.orders;
    return b.revenue - a.revenue;
  });

  const nonZeroDays = weekdays.filter((d) => d.orders > 0);
  const sortedDays = [...nonZeroDays].sort((a, b) => {
    if (b.orders !== a.orders) return b.orders - a.orders;
    return b.revenue - a.revenue;
  });

  return {
    hourly,
    weekdays,
    busiestHour: sortedHours[0] ?? null,
    busiestDay: sortedDays[0] ?? null,
    topHours: sortedHours.slice(0, 5),
  };
}

// -----------------------------------------------------------------------------
// Table Performance
// -----------------------------------------------------------------------------
export interface TablePerformanceRow {
  tableKey: string;
  tableNumber: number | null;
  tableLabel: string;
  orders: number;
  completedOrders: number;
  revenue: number;
  averageOrderValue: number;
}

export interface TablePerformanceResult {
  tables: TablePerformanceRow[];
  topTable: TablePerformanceRow | null;
}

export function computeTablePerformance(orders: readonly Order[]): TablePerformanceResult {
  const tableAgg = new Map<
    string,
    {
      tableNumber: number | null;
      tableLabel: string;
      orders: number;
      completedOrders: number;
      completedRevenue: number;
    }
  >();

  for (const order of orders) {
    if (order.status === OrderStatus.CANCELLED) continue;
    const hasTable = typeof order.tableNumber === 'number' && Number.isFinite(order.tableNumber);
    const key = hasTable ? `table-${order.tableNumber}` : 'counter';
    const label = hasTable ? `Table ${order.tableNumber}` : 'Counter / Unassigned';
    const total = Number.isFinite(order.total) ? Math.max(0, order.total) : 0;
    const isCompleted = order.status === OrderStatus.COMPLETED;

    const existing = tableAgg.get(key);
    if (existing) {
      existing.orders += 1;
      if (isCompleted) {
        existing.completedOrders += 1;
        existing.completedRevenue = roundMoney(existing.completedRevenue + total);
      }
    } else {
      tableAgg.set(key, {
        tableNumber: hasTable ? order.tableNumber : null,
        tableLabel: label,
        orders: 1,
        completedOrders: isCompleted ? 1 : 0,
        completedRevenue: isCompleted ? roundMoney(total) : 0,
      });
    }
  }

  const tables: TablePerformanceRow[] = Array.from(tableAgg.entries())
    .map(([tableKey, entry]) => ({
      tableKey,
      tableNumber: entry.tableNumber,
      tableLabel: entry.tableLabel,
      orders: entry.orders,
      completedOrders: entry.completedOrders,
      revenue: roundMoney(entry.completedRevenue),
      averageOrderValue:
        entry.completedOrders > 0
          ? roundMoney(entry.completedRevenue / entry.completedOrders)
          : 0,
    }))
    .sort((a, b) => {
      if (b.revenue !== a.revenue) return b.revenue - a.revenue;
      return b.orders - a.orders;
    });

  // Prefer a numbered dining table as topTable if available
  const numberedTop = tables.find((t) => t.tableNumber !== null && t.revenue > 0) ?? null;
  const topTable = numberedTop ?? (tables[0] && tables[0].revenue > 0 ? tables[0] : null);

  return { tables, topTable };
}

// -----------------------------------------------------------------------------
// Customer Analytics (Aggregated & Privacy-Preserving — Zero Exposed Phone PII)
// -----------------------------------------------------------------------------
export function normalizePhoneForAnalytics(rawPhone?: string | null): string | null {
  if (!rawPhone || typeof rawPhone !== 'string') return null;
  const digitsOnly = rawPhone.replace(/\D/g, '');
  if (digitsOnly.length < 7) return null;
  // Normalize Indian country code / leading zero formats (+91, 91, 0) to canonical 10 digits
  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    return digitsOnly.slice(2);
  }
  if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    return digitsOnly.slice(1);
  }
  return digitsOnly;
}

export interface CustomerAnalyticsResult {
  totalCustomers: number;
  repeatCustomers: number;
  newCustomers: number;
  repeatRatePercent: number;
  averageOrdersPerCustomer: number;
  averageCustomerOrderValue: number;
  identifiedValidOrders: number;
  anonymousValidOrders: number;
  repeatDefinition: string;
}

export function computeCustomerAnalytics(orders: readonly Order[]): CustomerAnalyticsResult {
  // Map canonical identifier -> { validOrders, completedOrders, completedRevenue }
  // Anonymous orders (no phone) are tracked individually per order so we never merge unrelated guests
  const customerMap = new Map<
    string,
    { validOrders: number; completedOrders: number; completedRevenue: number; identified: boolean }
  >();

  let identifiedValidOrders = 0;
  let anonymousValidOrders = 0;
  let totalValidOrders = 0;
  let totalCompletedOrders = 0;
  let totalCompletedRevenue = 0;

  for (const order of orders) {
    if (order.status === OrderStatus.CANCELLED) continue;
    totalValidOrders += 1;

    const total = Number.isFinite(order.total) ? Math.max(0, order.total) : 0;
    const isCompleted = order.status === OrderStatus.COMPLETED;
    if (isCompleted) {
      totalCompletedOrders += 1;
      totalCompletedRevenue = roundMoney(totalCompletedRevenue + total);
    }

    const phoneKey = normalizePhoneForAnalytics(order.customer?.phone);
    const key = phoneKey ? `p:${phoneKey}` : `anon:${order.id}`;
    if (phoneKey) {
      identifiedValidOrders += 1;
    } else {
      anonymousValidOrders += 1;
    }

    const existing = customerMap.get(key);
    if (existing) {
      existing.validOrders += 1;
      if (isCompleted) {
        existing.completedOrders += 1;
        existing.completedRevenue = roundMoney(existing.completedRevenue + total);
      }
    } else {
      customerMap.set(key, {
        validOrders: 1,
        completedOrders: isCompleted ? 1 : 0,
        completedRevenue: isCompleted ? roundMoney(total) : 0,
        identified: Boolean(phoneKey),
      });
    }
  }

  let totalCustomers = 0;
  let repeatCustomers = 0;
  let newCustomers = 0;

  for (const entry of customerMap.values()) {
    totalCustomers += 1;
    if (entry.identified && entry.validOrders > 1) {
      repeatCustomers += 1;
    } else {
      newCustomers += 1;
    }
  }

  const repeatRatePercent =
    totalCustomers > 0 ? roundOneDecimal((repeatCustomers / totalCustomers) * 100) : 0;
  const averageOrdersPerCustomer =
    totalCustomers > 0 ? roundOneDecimal(totalValidOrders / totalCustomers) : 0;
  const averageCustomerOrderValue =
    totalCompletedOrders > 0 ? roundMoney(totalCompletedRevenue / totalCompletedOrders) : 0;

  return {
    totalCustomers,
    repeatCustomers,
    newCustomers,
    repeatRatePercent,
    averageOrdersPerCustomer,
    averageCustomerOrderValue,
    identifiedValidOrders,
    anonymousValidOrders,
    repeatDefinition:
      'Repeat customers are unique normalized phone numbers with 2 or more non-cancelled orders in the selected date range.',
  };
}

// -----------------------------------------------------------------------------
// Kitchen Performance (Honest Measurement — Never Fabricates Missing Timestamps)
// -----------------------------------------------------------------------------
export interface KitchenPerformanceResult {
  ordersCompleted: number;
  ordersCancelled: number;
  ordersMarkedReady: number;
  measuredPrepOrders: number;
  averageEstimatedMinutes: number | null;
  averageActualMinutes: number | null;
  varianceMinutes: number | null;
  onTimeEvaluatedOrders: number;
  onTimeCount: number;
  lateCount: number;
  onTimePercent: number | null;
  averageDelayMinutes: number | null;
  hasPrepTimingData: boolean;
  hasLegacyOrdersWithoutTiming: boolean;
}

export function extractOrderReadyAtMs(order: Order): number | null {
  const direct = toEpochMs(order.readyAt);
  if (direct !== null) return direct;
  if (Array.isArray(order.statusHistory)) {
    for (let i = order.statusHistory.length - 1; i >= 0; i -= 1) {
      const entry = order.statusHistory[i];
      if (entry && entry.status === OrderStatus.READY) {
        const ms = toEpochMs(entry.timestamp);
        if (ms !== null) return ms;
      }
    }
  }
  return null;
}

export function computeKitchenPerformance(orders: readonly Order[]): KitchenPerformanceResult {
  let ordersCompleted = 0;
  let ordersCancelled = 0;
  let ordersMarkedReady = 0;

  let measuredPrepOrders = 0;
  let actualSumMin = 0;

  let estimatedMeasuredCount = 0;
  let estimatedSumMin = 0;

  let varianceMatchedCount = 0;
  let varianceSumMin = 0;

  let onTimeEvaluatedOrders = 0;
  let onTimeCount = 0;
  let lateCount = 0;
  let lateDelaySumMin = 0;
  let hasLegacyOrdersWithoutTiming = false;

  for (const order of orders) {
    if (order.status === OrderStatus.COMPLETED) ordersCompleted += 1;
    if (order.status === OrderStatus.CANCELLED) ordersCancelled += 1;

    const readyMs = extractOrderReadyAtMs(order);
    const wasMarkedReady =
      readyMs !== null ||
      order.status === OrderStatus.READY ||
      order.status === OrderStatus.COMPLETED;
    if (wasMarkedReady) {
      ordersMarkedReady += 1;
    }

    const prepStartMs = toEpochMs(order.preparationStartedAt);
    const estReadyMs = toEpochMs(order.estimatedReadyAt);

    let estMinutesForOrder: number | null = null;
    if (prepStartMs !== null && estReadyMs !== null && estReadyMs >= prepStartMs) {
      estMinutesForOrder = (estReadyMs - prepStartMs) / 60_000;
    } else if (
      typeof order.preparationTimeMinutes === 'number' &&
      Number.isFinite(order.preparationTimeMinutes) &&
      order.preparationTimeMinutes > 0
    ) {
      estMinutesForOrder = order.preparationTimeMinutes;
    }

    if (prepStartMs !== null && readyMs !== null && readyMs >= prepStartMs) {
      const actualMin = (readyMs - prepStartMs) / 60_000;
      // Ignore extreme corrupted outliers > 24h
      if (actualMin <= 1440) {
        measuredPrepOrders += 1;
        actualSumMin += actualMin;

        if (estMinutesForOrder !== null) {
          estimatedMeasuredCount += 1;
          estimatedSumMin += estMinutesForOrder;
          varianceMatchedCount += 1;
          varianceSumMin += actualMin - estMinutesForOrder;
        }
      }
    } else if (wasMarkedReady) {
      hasLegacyOrdersWithoutTiming = true;
    }

    if (readyMs !== null && estReadyMs !== null) {
      onTimeEvaluatedOrders += 1;
      const diffMin = (readyMs - estReadyMs) / 60_000;
      if (diffMin <= 0) {
        onTimeCount += 1;
      } else {
        lateCount += 1;
        lateDelaySumMin += diffMin;
      }
    }
  }

  const averageActualMinutes =
    measuredPrepOrders > 0 ? roundOneDecimal(actualSumMin / measuredPrepOrders) : null;
  const averageEstimatedMinutes =
    estimatedMeasuredCount > 0 ? roundOneDecimal(estimatedSumMin / estimatedMeasuredCount) : null;
  const varianceMinutes =
    varianceMatchedCount > 0 ? roundOneDecimal(varianceSumMin / varianceMatchedCount) : null;
  const onTimePercent =
    onTimeEvaluatedOrders > 0
      ? roundOneDecimal((onTimeCount / onTimeEvaluatedOrders) * 100)
      : null;
  const averageDelayMinutes =
    lateCount > 0
      ? roundOneDecimal(lateDelaySumMin / lateCount)
      : onTimeEvaluatedOrders > 0
      ? 0
      : null;

  return {
    ordersCompleted,
    ordersCancelled,
    ordersMarkedReady,
    measuredPrepOrders,
    averageEstimatedMinutes,
    averageActualMinutes,
    varianceMinutes,
    onTimeEvaluatedOrders,
    onTimeCount,
    lateCount,
    onTimePercent,
    averageDelayMinutes,
    hasPrepTimingData: measuredPrepOrders > 0 || onTimeEvaluatedOrders > 0,
    hasLegacyOrdersWithoutTiming,
  };
}

// -----------------------------------------------------------------------------
// Live Operational Snapshot (Strictly Real-Time Active Orders — Never Historical)
// -----------------------------------------------------------------------------
export interface LiveOperationalSnapshot {
  pending: number;
  confirmed: number;
  preparing: number;
  ready: number;
  totalActive: number;
  preparingNow: number;
  averageTimeRemainingMinutes: number | null;
}

export function computeLiveOperationalSnapshot(
  liveOrders: readonly Order[],
  nowMs: number = Date.now()
): LiveOperationalSnapshot {
  let pending = 0;
  let confirmed = 0;
  let preparing = 0;
  let ready = 0;
  let remainingSumMin = 0;
  let remainingCount = 0;

  for (const order of liveOrders) {
    if (order.status === OrderStatus.PENDING) pending += 1;
    else if (order.status === OrderStatus.CONFIRMED) confirmed += 1;
    else if (order.status === OrderStatus.PREPARING) {
      preparing += 1;
      const estMs = toEpochMs(order.estimatedReadyAt);
      if (estMs !== null) {
        const remMin = Math.max(0, (estMs - nowMs) / 60_000);
        remainingSumMin += remMin;
        remainingCount += 1;
      }
    } else if (order.status === OrderStatus.READY) ready += 1;
  }

  return {
    pending,
    confirmed,
    preparing,
    ready,
    totalActive: pending + confirmed + preparing + ready,
    preparingNow: preparing,
    averageTimeRemainingMinutes:
      remainingCount > 0 ? Math.round(remainingSumMin / remainingCount) : null,
  };
}

// -----------------------------------------------------------------------------
// Safe CSV Report Export Builders (Formula-Injection Protected)
// -----------------------------------------------------------------------------
export function escapeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  // Prevent Excel/Sheets CSV formula injection
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

function toCsvLines(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}

export function buildOrdersReportCsv(
  orders: readonly Order[],
  timeZone: string = DEFAULT_ANALYTICS_TIMEZONE
): string {
  const tz = sanitizeTimeZone(timeZone);
  const headers = [
    'Order Number',
    'Date',
    'Time',
    'Table',
    'Customer',
    'Items',
    'Subtotal',
    'Tax',
    'Service Charge',
    'Total',
    'Status',
  ];

  const rows = orders.map((order) => {
    const ms = toEpochMs(order.createdAt);
    let dateStr = '';
    let timeStr = '';
    if (ms !== null) {
      const d = new Date(ms);
      const zoned = getZonedDateParts(d, tz);
      dateStr = zoned.dateKey;
      timeStr = `${pad2(zoned.hour)}:${pad2(zoned.minute)}`;
    }
    const tableStr =
      typeof order.tableNumber === 'number' ? `Table ${order.tableNumber}` : 'Counter';
    const customerName = order.customer?.name || 'Guest';
    const itemsSummary = (order.items || [])
      .map((i) => `${i.quantity}x ${i.name}`)
      .join('; ');

    return [
      order.orderNumber,
      dateStr,
      timeStr,
      tableStr,
      customerName,
      itemsSummary,
      roundMoney(order.subtotal),
      roundMoney(order.tax),
      roundMoney(order.serviceCharge),
      roundMoney(order.total),
      order.status,
    ];
  });

  return toCsvLines(headers, rows);
}

export function buildSalesReportCsv(
  orders: readonly Order[],
  range: ResolvedAnalyticsDateRange
): string {
  // Always group Sales CSV by daily buckets in restaurant timezone
  const dailyRange: ResolvedAnalyticsDateRange = {
    ...range,
    granularity: 'day',
  };
  const dailyBuckets = buildTimeSeries(orders, dailyRange);

  const headers = [
    'Date',
    'Orders',
    'Completed Orders',
    'Cancelled Orders',
    'Gross Value',
    'Completed Revenue',
    'Cancelled Value',
    'Average Order Value',
  ];

  const rows = dailyBuckets.map((b) => {
    const aov = b.completedOrders > 0 ? roundMoney(b.completedRevenue / b.completedOrders) : 0;
    return [
      b.key,
      b.orders,
      b.completedOrders,
      b.cancelledOrders,
      roundMoney(b.grossValue),
      roundMoney(b.completedRevenue),
      roundMoney(b.cancelledValue),
      aov,
    ];
  });

  return toCsvLines(headers, rows);
}

export function buildMenuPerformanceReportCsv(items: readonly MenuItemPerformanceRow[]): string {
  const headers = ['Item', 'Category', 'Quantity Sold', 'Revenue', 'Average Price'];
  const rows = items.map((item) => [
    item.name,
    item.categoryName,
    item.quantitySold,
    roundMoney(item.revenue),
    roundMoney(item.averageSellingPrice),
  ]);
  return toCsvLines(headers, rows);
}
