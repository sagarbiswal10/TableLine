import { OrderStatus } from '../constants/roles';
import type { Order } from '../types/models';

export const ALLOWED_STATUS_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.PREPARING],
  [OrderStatus.PREPARING]: [OrderStatus.READY],
  [OrderStatus.READY]: [OrderStatus.COMPLETED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
};

export const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
];

export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
];

export const PREP_TIME_PRESETS: readonly number[] = [5, 10, 15, 20, 25, 30, 45, 60];
export const PREP_TIME_MIN_MINUTES = 1;
export const PREP_TIME_MAX_MINUTES = 180;

export const REJECTION_REASONS: readonly string[] = [
  'Out of stock',
  'Kitchen busy',
  'Restaurant closing',
  'Other',
];

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  const allowed = ALLOWED_STATUS_TRANSITIONS[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return TERMINAL_ORDER_STATUSES.includes(status);
}

export function canCustomerCancelOrder(status: OrderStatus): boolean {
  return status === OrderStatus.PENDING;
}

export interface PrepTimeValidationResult {
  valid: boolean;
  minutes: number | null;
  error?: string;
}

/**
 * Validates kitchen preparation time:
 * Accepts whole integer minutes between 1 and 180 inclusive.
 * Rejects 0, negative values, decimals, empty inputs, and values above 180.
 */
export function validatePreparationTimeMinutes(raw: unknown): PrepTimeValidationResult {
  if (raw === null || raw === undefined || raw === '') {
    return {
      valid: false,
      minutes: null,
      error: 'Please enter a preparation time between 1 and 180 minutes.',
    };
  }

  const str = typeof raw === 'string' ? raw.trim() : String(raw);
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    return {
      valid: false,
      minutes: null,
      error: 'Preparation time must be a whole number between 1 and 180 minutes.',
    };
  }

  const num = Number(str);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return {
      valid: false,
      minutes: null,
      error: 'Please enter a whole number of minutes (no decimals).',
    };
  }

  if (num < PREP_TIME_MIN_MINUTES) {
    return {
      valid: false,
      minutes: null,
      error: `Preparation time must be at least ${PREP_TIME_MIN_MINUTES} minute.`,
    };
  }

  if (num > PREP_TIME_MAX_MINUTES) {
    return {
      valid: false,
      minutes: null,
      error: `Preparation time cannot exceed ${PREP_TIME_MAX_MINUTES} minutes.`,
    };
  }

  return {
    valid: true,
    minutes: num,
  };
}

export type TimestampLike =
  | { toMillis?: () => number; seconds?: number; nanoseconds?: number }
  | Date
  | string
  | number
  | null
  | undefined;

export function toEpochMs(value: TimestampLike): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      const ms = value.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof value.seconds === 'number' && Number.isFinite(value.seconds)) {
      const nanos = typeof value.nanoseconds === 'number' ? value.nanoseconds : 0;
      return Math.round(value.seconds * 1000 + nanos / 1_000_000);
    }
  }
  return null;
}

export type TimerUrgency = 'normal' | 'warning' | 'urgent' | 'expired';

export interface CountdownState {
  remainingSeconds: number;
  formattedTime: string;
  isExpired: boolean;
  urgency: TimerUrgency;
  statusLabel: string;
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Pure countdown calculation derived exclusively from estimatedReadyAt and current server-aligned time.
 * Never depends on local mount time or mutates order status when reaching 00:00.
 */
export function calculateCountdownState(
  estimatedReadyAtMs: number | null,
  nowMs: number
): CountdownState {
  if (estimatedReadyAtMs === null || !Number.isFinite(estimatedReadyAtMs)) {
    return {
      remainingSeconds: 0,
      formattedTime: '00:00',
      isExpired: false,
      urgency: 'normal',
      statusLabel: '',
    };
  }

  const diffMs = estimatedReadyAtMs - nowMs;
  if (diffMs <= 0) {
    return {
      remainingSeconds: 0,
      formattedTime: '00:00',
      isExpired: true,
      urgency: 'expired',
      statusLabel: 'Preparation time reached',
    };
  }

  const remainingSeconds = Math.ceil(diffMs / 1000);
  const formattedTime = formatCountdownMMSS(remainingSeconds);

  if (remainingSeconds <= 60) {
    return {
      remainingSeconds,
      formattedTime,
      isExpired: false,
      urgency: 'urgent',
      statusLabel: 'Almost ready',
    };
  }

  if (remainingSeconds <= 5 * 60) {
    return {
      remainingSeconds,
      formattedTime,
      isExpired: false,
      urgency: 'warning',
      statusLabel: 'Almost ready',
    };
  }

  return {
    remainingSeconds,
    formattedTime,
    isExpired: false,
    urgency: 'normal',
    statusLabel: 'In progress',
  };
}

export interface AdjustedTimerCalculation {
  newEstimatedReadyAtMs: number;
  newTotalDurationMinutes: number;
  deltaMinutes: number;
  isSignificantChange: boolean;
}

/**
 * Computes new estimatedReadyAt and duration when kitchen extends (+N min) or resets (Set New Time)
 * an active PREPARING order.
 * - EXTEND: preserves remaining time (adds additionalMinutes to max(nowMs, currentEstimatedReadyAtMs))
 * - SET: sets new remaining time from nowMs + targetMinutes
 */
export function calculateAdjustedPreparationTime(params: {
  mode: 'EXTEND' | 'SET';
  minutes: number;
  nowMs: number;
  currentEstimatedReadyAtMs: number | null;
  preparationStartedAtMs: number | null;
}): AdjustedTimerCalculation {
  const { mode, minutes, nowMs, currentEstimatedReadyAtMs, preparationStartedAtMs } = params;
  const clampedMinutes = Math.max(
    PREP_TIME_MIN_MINUTES,
    Math.min(PREP_TIME_MAX_MINUTES, Math.round(minutes))
  );

  const baselineNow = Math.max(0, nowMs);
  let newEstimatedReadyAtMs: number;

  if (mode === 'EXTEND') {
    const baseTarget =
      currentEstimatedReadyAtMs !== null && currentEstimatedReadyAtMs > baselineNow
        ? currentEstimatedReadyAtMs
        : baselineNow;
    newEstimatedReadyAtMs = baseTarget + clampedMinutes * 60_000;
  } else {
    newEstimatedReadyAtMs = baselineNow + clampedMinutes * 60_000;
  }

  const maxAllowedReadyAt = baselineNow + PREP_TIME_MAX_MINUTES * 60_000;
  if (newEstimatedReadyAtMs > maxAllowedReadyAt) {
    newEstimatedReadyAtMs = maxAllowedReadyAt;
  }

  const previousEffectiveMs = currentEstimatedReadyAtMs ?? baselineNow;
  const deltaMinutes = Math.round((newEstimatedReadyAtMs - previousEffectiveMs) / 60_000);

  const startMs = preparationStartedAtMs ?? baselineNow;
  const rawTotalDuration = Math.max(
    1,
    Math.round((newEstimatedReadyAtMs - startMs) / 60_000)
  );
  const newTotalDurationMinutes = Math.min(240, Math.max(1, rawTotalDuration));

  const isSignificantChange = mode === 'SET' || Math.abs(deltaMinutes) >= 15;

  return {
    newEstimatedReadyAtMs,
    newTotalDurationMinutes,
    deltaMinutes,
    isSignificantChange,
  };
}

export function formatRelativeOrderTime(createdAt: TimestampLike, nowMs: number = Date.now()): string {
  const ms = toEpochMs(createdAt);
  if (ms === null) return 'Just now';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ${diffMin % 60}m ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function formatOrderClockTime(value: TimestampLike): string {
  const ms = toEpochMs(value);
  if (ms === null) return '—';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatOrderDateTime(value: TimestampLike): string {
  const ms = toEpochMs(value);
  if (ms === null) return '—';
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export type DatePreset = 'today' | 'yesterday' | 'custom' | 'all';

export function getDateRangeBounds(
  preset: DatePreset,
  customDateIso?: string,
  referenceDate: Date = new Date()
): { startMs: number | null; endMs: number | null } {
  if (preset === 'all') {
    return { startMs: null, endMs: null };
  }

  if (preset === 'custom' && customDateIso && /^\d{4}-\d{2}-\d{2}$/.test(customDateIso)) {
    const [y, m, d] = customDateIso.split('-').map(Number);
    const start = new Date(y, m - 1, d, 0, 0, 0, 0);
    const end = new Date(y, m - 1, d, 23, 59, 59, 999);
    return { startMs: start.getTime(), endMs: end.getTime() };
  }

  const base = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    0,
    0,
    0,
    0
  );

  if (preset === 'yesterday') {
    base.setDate(base.getDate() - 1);
  }

  const end = new Date(base.getTime());
  end.setHours(23, 59, 59, 999);

  return { startMs: base.getTime(), endMs: end.getTime() };
}

export interface OrderFilterCriteria {
  status: 'ALL' | OrderStatus;
  tableNumber: 'ALL' | string;
  search: string;
  datePreset: DatePreset;
  customDate?: string;
  referenceDate?: Date;
}

export function filterOrders(orders: readonly Order[], criteria: OrderFilterCriteria): Order[] {
  const { startMs, endMs } = getDateRangeBounds(
    criteria.datePreset,
    criteria.customDate,
    criteria.referenceDate
  );
  const query = criteria.search.trim().toLowerCase();

  return orders.filter((order) => {
    if (criteria.status !== 'ALL' && order.status !== criteria.status) {
      return false;
    }

    if (criteria.tableNumber !== 'ALL') {
      if (criteria.tableNumber === 'NO_TABLE') {
        if (order.tableNumber !== null) return false;
      } else if (String(order.tableNumber ?? '') !== criteria.tableNumber) {
        return false;
      }
    }

    if (startMs !== null && endMs !== null) {
      const createdMs = toEpochMs(order.createdAt);
      if (createdMs !== null && (createdMs < startMs || createdMs > endMs)) {
        return false;
      }
    }

    if (query) {
      const haystack = [
        order.orderNumber,
        order.customer?.name ?? '',
        order.customer?.phone ?? '',
        order.tableNumber !== null ? `table ${order.tableNumber}` : '',
        order.tableNumber !== null ? String(order.tableNumber) : '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export type OrderSortOrder = 'oldest' | 'newest';

export function sortOrdersForQueue(
  orders: readonly Order[],
  sortOrder: OrderSortOrder,
  options?: { prioritizePreparingUrgency?: boolean }
): Order[] {
  const copy = [...orders];
  copy.sort((a, b) => {
    if (
      options?.prioritizePreparingUrgency &&
      a.status === OrderStatus.PREPARING &&
      b.status === OrderStatus.PREPARING
    ) {
      const aReady = toEpochMs(a.estimatedReadyAt) ?? Number.MAX_SAFE_INTEGER;
      const bReady = toEpochMs(b.estimatedReadyAt) ?? Number.MAX_SAFE_INTEGER;
      if (aReady !== bReady) return aReady - bReady;
    }
    const aMs = toEpochMs(a.createdAt) ?? 0;
    const bMs = toEpochMs(b.createdAt) ?? 0;
    return sortOrder === 'oldest' ? aMs - bMs : bMs - aMs;
  });
  return copy;
}

export interface DailyOrderSummary {
  totalOrders: number;
  pending: number;
  confirmed: number;
  preparing: number;
  ready: number;
  completed: number;
  cancelled: number;
  revenue: number;
}

/**
 * Summarizes daily operational order metrics.
 * Revenue counts valid non-cancelled orders (and excludes CANCELLED orders).
 */
export function computeDailyOrderSummary(orders: readonly Order[]): DailyOrderSummary {
  let pending = 0;
  let confirmed = 0;
  let preparing = 0;
  let ready = 0;
  let completed = 0;
  let cancelled = 0;
  let revenue = 0;

  for (const order of orders) {
    switch (order.status) {
      case OrderStatus.PENDING:
        pending += 1;
        break;
      case OrderStatus.CONFIRMED:
        confirmed += 1;
        break;
      case OrderStatus.PREPARING:
        preparing += 1;
        break;
      case OrderStatus.READY:
        ready += 1;
        break;
      case OrderStatus.COMPLETED:
        completed += 1;
        break;
      case OrderStatus.CANCELLED:
        cancelled += 1;
        break;
    }

    if (order.status !== OrderStatus.CANCELLED && Number.isFinite(order.total)) {
      revenue += order.total;
    }
  }

  return {
    totalOrders: orders.length,
    pending,
    confirmed,
    preparing,
    ready,
    completed,
    cancelled,
    revenue: Math.round(revenue * 100) / 100,
  };
}

/**
 * Plays a crisp, unobtrusive two-tone kitchen notification chime using Web Audio API.
 * Safe no-op in environments where AudioContext is unavailable or blocked before gesture.
 */
export function playNewOrderChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playTone(880, 0, 0.22, 0.14);
    playTone(1174.66, 0.16, 0.3, 0.14);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Gracefully ignore audio autoplay restrictions
  }
}
