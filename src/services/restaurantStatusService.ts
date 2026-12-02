import type {
  DayBusinessHours,
  DayOfWeek,
  ManualStatusOverride,
  OperatingStatusResult,
  OrderingSettings,
  TimeWindow,
  WeeklyBusinessHours,
} from '../types/models';

export const DAYS_OF_WEEK: readonly DayOfWeek[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export const DAY_LABELS: Record<DayOfWeek, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

export const DAY_SHORT_LABELS: Record<DayOfWeek, string> = {
  monday: 'Mon',
  tuesday: 'Tue',
  wednesday: 'Wed',
  thursday: 'Thu',
  friday: 'Fri',
  saturday: 'Sat',
  sunday: 'Sun',
};

export const ORDERING_PAUSE_PRESETS = [
  'Kitchen busy',
  'High demand',
  'Temporary issue',
] as const;

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function createDefaultBusinessHours(): WeeklyBusinessHours {
  const day = (): DayBusinessHours => ({
    enabled: true,
    windows: [{ open: '09:00', close: '22:00' }],
  });
  return {
    monday: day(),
    tuesday: day(),
    wednesday: day(),
    thursday: day(),
    friday: day(),
    saturday: day(),
    sunday: day(),
  };
}

export const DEFAULT_ORDERING_SETTINGS: OrderingSettings = {
  enableDineInOrdering: true,
  enableCounterOrdering: false,
  allowOrderingWhenClosed: false,
  requireTableForDineIn: false,
  requireCustomerName: true,
  requireCustomerPhone: true,
  allowSpecialInstructions: true,
  allowKitchenPauseOrdering: false,
  orderingPaused: false,
  orderingPauseReason: '',
  orderingPausedAt: null,
  orderingPausedBy: null,
};

export function normalizeOrderingSettings(
  raw?: Partial<OrderingSettings> | null
): OrderingSettings {
  return {
    enableDineInOrdering:
      raw?.enableDineInOrdering ?? DEFAULT_ORDERING_SETTINGS.enableDineInOrdering,
    enableCounterOrdering:
      raw?.enableCounterOrdering ?? DEFAULT_ORDERING_SETTINGS.enableCounterOrdering,
    allowOrderingWhenClosed:
      raw?.allowOrderingWhenClosed ?? DEFAULT_ORDERING_SETTINGS.allowOrderingWhenClosed,
    requireTableForDineIn:
      raw?.requireTableForDineIn ?? DEFAULT_ORDERING_SETTINGS.requireTableForDineIn,
    requireCustomerName:
      raw?.requireCustomerName ?? DEFAULT_ORDERING_SETTINGS.requireCustomerName,
    requireCustomerPhone:
      raw?.requireCustomerPhone ?? DEFAULT_ORDERING_SETTINGS.requireCustomerPhone,
    allowSpecialInstructions:
      raw?.allowSpecialInstructions ?? DEFAULT_ORDERING_SETTINGS.allowSpecialInstructions,
    allowKitchenPauseOrdering:
      raw?.allowKitchenPauseOrdering ?? DEFAULT_ORDERING_SETTINGS.allowKitchenPauseOrdering,
    orderingPaused: raw?.orderingPaused ?? DEFAULT_ORDERING_SETTINGS.orderingPaused,
    orderingPauseReason:
      typeof raw?.orderingPauseReason === 'string'
        ? raw.orderingPauseReason.trim().slice(0, 140)
        : '',
    orderingPausedAt: raw?.orderingPausedAt ?? null,
    orderingPausedBy: raw?.orderingPausedBy ?? null,
  };
}

export function normalizeBusinessHours(
  raw?: Partial<WeeklyBusinessHours> | null
): WeeklyBusinessHours {
  const defaults = createDefaultBusinessHours();
  if (!raw || typeof raw !== 'object') return defaults;

  const result = {} as WeeklyBusinessHours;
  for (const day of DAYS_OF_WEEK) {
    const entry = raw[day];
    if (!entry || typeof entry !== 'object') {
      result[day] = defaults[day];
      continue;
    }
    const cleanWindows: TimeWindow[] = Array.isArray(entry.windows)
      ? entry.windows
          .filter(
            (w): w is TimeWindow =>
              Boolean(w) &&
              typeof w.open === 'string' &&
              typeof w.close === 'string' &&
              TIME_24H_REGEX.test(w.open) &&
              TIME_24H_REGEX.test(w.close)
          )
          .slice(0, 6)
          .map((w) => ({ open: w.open, close: w.close }))
      : [];

    result[day] = {
      enabled: Boolean(entry.enabled),
      windows: cleanWindows,
    };
  }
  return result;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const match = TIME_24H_REGEX.exec(timeStr.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function isOvernightWindow(window: TimeWindow): boolean {
  const openMins = parseTimeToMinutes(window.open);
  const closeMins = parseTimeToMinutes(window.close);
  if (openMins === null || closeMins === null) return false;
  return openMins > closeMins;
}

export function formatTime12Hour(timeStr: string): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatWindowLabel(window: TimeWindow): string {
  const overnight = isOvernightWindow(window);
  return `${formatTime12Hour(window.open)} – ${formatTime12Hour(window.close)}${
    overnight ? ' (+1d)' : ''
  }`;
}

export function validateTimeWindow(window: TimeWindow): string | null {
  const openMins = parseTimeToMinutes(window.open);
  const closeMins = parseTimeToMinutes(window.close);
  if (openMins === null || closeMins === null) {
    return 'Enter valid opening and closing times in 24-hour HH:MM format.';
  }
  if (openMins === closeMins) {
    return 'Opening time and closing time cannot be identical.';
  }
  return null;
}

export function validateWeeklyBusinessHours(
  hours: WeeklyBusinessHours
): Partial<Record<DayOfWeek, string>> {
  const errors: Partial<Record<DayOfWeek, string>> = {};
  for (const day of DAYS_OF_WEEK) {
    const config = hours[day];
    if (!config.enabled) continue;
    if (!config.windows || config.windows.length === 0) {
      errors[day] = `Add at least one time window for ${DAY_LABELS[day]} or mark it closed.`;
      continue;
    }
    if (config.windows.length > 6) {
      errors[day] = 'Up to 6 time windows are supported per day.';
      continue;
    }
    for (const w of config.windows) {
      const err = validateTimeWindow(w);
      if (err) {
        errors[day] = err;
        break;
      }
    }
  }
  return errors;
}

const WEEKDAY_MAP: Record<string, DayOfWeek> = {
  monday: 'monday',
  tuesday: 'tuesday',
  wednesday: 'wednesday',
  thursday: 'thursday',
  friday: 'friday',
  saturday: 'saturday',
  sunday: 'sunday',
};

export function getPreviousDayOfWeek(day: DayOfWeek): DayOfWeek {
  const idx = DAYS_OF_WEEK.indexOf(day);
  return DAYS_OF_WEEK[(idx + 6) % 7];
}

export function isValidIanaTimezone(timezone: string): boolean {
  if (!timezone || typeof timezone !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function getZonedDayAndMinutes(
  nowDate: Date,
  timezone: string
): { day: DayOfWeek; minutes: number; timezoneUsed: string } {
  const safeTz = isValidIanaTimezone(timezone) ? timezone : DEFAULT_TIMEZONE;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(nowDate);
  let weekdayRaw = 'monday';
  let hour = 0;
  let minute = 0;

  for (const part of parts) {
    if (part.type === 'weekday') {
      weekdayRaw = part.value.toLowerCase();
    } else if (part.type === 'hour') {
      const parsed = Number(part.value);
      hour = parsed === 24 ? 0 : parsed;
    } else if (part.type === 'minute') {
      minute = Number(part.value);
    }
  }

  return {
    day: WEEKDAY_MAP[weekdayRaw] ?? 'monday',
    minutes: hour * 60 + minute,
    timezoneUsed: safeTz,
  };
}

export interface OperatingStatusRestaurantInput {
  isOpen?: boolean;
  timezone?: string;
  businessHours?: WeeklyBusinessHours | null;
  manualStatusOverride?: ManualStatusOverride | null;
  manualOverrideReason?: string | null;
  orderingSettings?: Partial<OrderingSettings> | null;
}

function findMatchingWindow(
  hours: WeeklyBusinessHours,
  day: DayOfWeek,
  currentMinutes: number
): TimeWindow | null {
  // 1. Check previous day's overnight spill-over past midnight (e.g. 18:00 -> 01:00 at 00:30)
  const prevDay = getPreviousDayOfWeek(day);
  const prevConfig = hours[prevDay];
  if (prevConfig?.enabled && Array.isArray(prevConfig.windows)) {
    for (const w of prevConfig.windows) {
      const openMins = parseTimeToMinutes(w.open);
      const closeMins = parseTimeToMinutes(w.close);
      if (openMins === null || closeMins === null) continue;
      if (openMins > closeMins && currentMinutes < closeMins) {
        return w;
      }
    }
  }

  // 2. Check today's enabled windows
  const todayConfig = hours[day];
  if (todayConfig?.enabled && Array.isArray(todayConfig.windows)) {
    for (const w of todayConfig.windows) {
      const openMins = parseTimeToMinutes(w.open);
      const closeMins = parseTimeToMinutes(w.close);
      if (openMins === null || closeMins === null) continue;

      if (openMins < closeMins) {
        if (currentMinutes >= openMins && currentMinutes < closeMins) {
          return w;
        }
      } else if (openMins > closeMins) {
        // Overnight shift starting today (e.g. 18:00 -> 01:00 at 23:00)
        if (currentMinutes >= openMins) {
          return w;
        }
      }
    }
  }

  return null;
}

function findNextOpenLabel(
  hours: WeeklyBusinessHours,
  currentDay: DayOfWeek,
  currentMinutes: number
): string | null {
  const startIdx = DAYS_OF_WEEK.indexOf(currentDay);
  for (let offset = 0; offset < 7; offset++) {
    const day = DAYS_OF_WEEK[(startIdx + offset) % 7];
    const config = hours[day];
    if (!config?.enabled || !config.windows.length) continue;

    const sortedWindows = [...config.windows]
      .map((w) => ({ w, openMins: parseTimeToMinutes(w.open) }))
      .filter((x): x is { w: TimeWindow; openMins: number } => x.openMins !== null)
      .sort((a, b) => a.openMins - b.openMins);

    for (const { w, openMins } of sortedWindows) {
      if (offset === 0 && openMins <= currentMinutes) continue;
      const dayLabel = offset === 0 ? 'today' : offset === 1 ? 'tomorrow' : DAY_LABELS[day];
      return `Opens ${dayLabel} at ${formatTime12Hour(w.open)}`;
    }
  }
  return null;
}

/**
 * Authoritative, timezone-aware restaurant operating & ordering status evaluator.
 * Safe for both browser client and Node.js server (`server.ts`).
 */
export function getRestaurantOperatingStatus(
  restaurant: OperatingStatusRestaurantInput | null | undefined,
  nowDate: Date = new Date()
): OperatingStatusResult {
  const orderingSettings = normalizeOrderingSettings(restaurant?.orderingSettings);
  const manualOverride: ManualStatusOverride =
    restaurant?.manualStatusOverride === 'FORCE_OPEN' ||
    restaurant?.manualStatusOverride === 'FORCE_CLOSED'
      ? restaurant.manualStatusOverride
      : 'AUTOMATIC';

  const timezone = restaurant?.timezone || DEFAULT_TIMEZONE;
  const hasSchedule = Boolean(restaurant?.businessHours);

  let restaurantStatus: 'OPEN' | 'CLOSED';
  let isManualOverride = false;
  let activeWindowLabel: string | null = null;
  let nextChangeLabel: string | null = null;

  if (manualOverride === 'FORCE_CLOSED') {
    restaurantStatus = 'CLOSED';
    isManualOverride = true;
  } else if (manualOverride === 'FORCE_OPEN') {
    restaurantStatus = 'OPEN';
    isManualOverride = true;
  } else if (hasSchedule && restaurant?.businessHours) {
    const normalizedHours = normalizeBusinessHours(restaurant.businessHours);
    const { day, minutes } = getZonedDayAndMinutes(nowDate, timezone);
    const matched = findMatchingWindow(normalizedHours, day, minutes);
    if (matched) {
      restaurantStatus = 'OPEN';
      activeWindowLabel = formatWindowLabel(matched);
      nextChangeLabel = `Open until ${formatTime12Hour(matched.close)}`;
    } else {
      restaurantStatus = 'CLOSED';
      nextChangeLabel = findNextOpenLabel(normalizedHours, day, minutes);
    }
  } else {
    // Legacy compatibility for restaurants created before businessHours was configured
    restaurantStatus = restaurant?.isOpen === false ? 'CLOSED' : 'OPEN';
  }

  const pauseReason = orderingSettings.orderingPauseReason || null;

  // Determine ordering status and whether customers can place orders
  if (!orderingSettings.enableDineInOrdering && !orderingSettings.enableCounterOrdering) {
    return {
      restaurantStatus,
      orderingStatus: 'CLOSED',
      canOrder: false,
      reason: 'Ordering is currently disabled for this restaurant.',
      isManualOverride,
      manualStatusOverride: manualOverride,
      pauseReason,
      activeWindowLabel,
      nextChangeLabel,
    };
  }

  if (orderingSettings.orderingPaused) {
    return {
      restaurantStatus,
      orderingStatus: 'PAUSED',
      canOrder: false,
      reason: pauseReason
        ? `Ordering is temporarily paused: ${pauseReason}.`
        : 'Ordering is temporarily paused.',
      isManualOverride,
      manualStatusOverride: manualOverride,
      pauseReason,
      activeWindowLabel,
      nextChangeLabel,
    };
  }

  if (restaurantStatus === 'CLOSED' && !orderingSettings.allowOrderingWhenClosed) {
    return {
      restaurantStatus,
      orderingStatus: 'CLOSED',
      canOrder: false,
      reason:
        isManualOverride && restaurant?.manualOverrideReason
          ? restaurant.manualOverrideReason
          : "We're currently closed. Please try again during business hours.",
      isManualOverride,
      manualStatusOverride: manualOverride,
      pauseReason,
      activeWindowLabel,
      nextChangeLabel,
    };
  }

  return {
    restaurantStatus,
    orderingStatus: 'OPEN',
    canOrder: true,
    reason: null,
    isManualOverride,
    manualStatusOverride: manualOverride,
    pauseReason,
    activeWindowLabel,
    nextChangeLabel,
  };
}
