import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultBusinessHours,
  formatTime12Hour,
  getRestaurantOperatingStatus,
  isOvernightWindow,
  validateTimeWindow,
  validateWeeklyBusinessHours,
} from './restaurantStatusService';
import type { WeeklyBusinessHours } from '../types/models';

/**
 * Helper: Creates an exact UTC Date corresponding to an Asia/Kolkata (UTC+05:30) wall-clock time.
 * Example: istDate(2026, 6, 15, 9, 0) -> Monday, June 15, 2026 at 09:00 IST.
 */
function istDate(year: number, month1Based: number, day: number, hour: number, minute: number): Date {
  const utcMs = Date.UTC(year, month1Based - 1, day, hour, minute) - (5 * 60 + 30) * 60 * 1000;
  return new Date(utcMs);
}

test('standard business hours (10:00–23:00 Asia/Kolkata): 9:00 AM CLOSED, 12:00 PM OPEN, 11:30 PM CLOSED', () => {
  const hours = createDefaultBusinessHours();
  // Monday June 15, 2026
  hours.monday = { enabled: true, windows: [{ open: '10:00', close: '23:00' }] };

  const restaurant = {
    timezone: 'Asia/Kolkata',
    businessHours: hours,
    manualStatusOverride: 'AUTOMATIC' as const,
  };

  const at9am = getRestaurantOperatingStatus(restaurant, istDate(2026, 6, 15, 9, 0));
  assert.equal(at9am.restaurantStatus, 'CLOSED');
  assert.equal(at9am.orderingStatus, 'CLOSED');
  assert.equal(at9am.canOrder, false);

  const at12pm = getRestaurantOperatingStatus(restaurant, istDate(2026, 6, 15, 12, 0));
  assert.equal(at12pm.restaurantStatus, 'OPEN');
  assert.equal(at12pm.orderingStatus, 'OPEN');
  assert.equal(at12pm.canOrder, true);

  const at1130pm = getRestaurantOperatingStatus(restaurant, istDate(2026, 6, 15, 23, 30));
  assert.equal(at1130pm.restaurantStatus, 'CLOSED');
  assert.equal(at1130pm.orderingStatus, 'CLOSED');
  assert.equal(at1130pm.canOrder, false);
});

test('overnight schedule (18:00–01:00 Asia/Kolkata): 11:00 PM OPEN, 12:30 AM OPEN (spillover), 2:00 AM CLOSED', () => {
  const hours = createDefaultBusinessHours();
  // Monday 18:00 -> Tuesday 01:00; Tuesday closed
  hours.monday = { enabled: true, windows: [{ open: '18:00', close: '01:00' }] };
  hours.tuesday = { enabled: false, windows: [] };

  const restaurant = {
    timezone: 'Asia/Kolkata',
    businessHours: hours,
    manualStatusOverride: 'AUTOMATIC' as const,
  };

  assert.equal(isOvernightWindow({ open: '18:00', close: '01:00' }), true);

  // Monday 23:00 IST -> OPEN
  const mon11pm = getRestaurantOperatingStatus(restaurant, istDate(2026, 6, 15, 23, 0));
  assert.equal(mon11pm.restaurantStatus, 'OPEN');
  assert.equal(mon11pm.canOrder, true);

  // Tuesday 00:30 IST -> still OPEN due to Monday's overnight spill-over
  const tue1230am = getRestaurantOperatingStatus(restaurant, istDate(2026, 6, 16, 0, 30));
  assert.equal(tue1230am.restaurantStatus, 'OPEN');
  assert.equal(tue1230am.canOrder, true);

  // Tuesday 02:00 IST -> CLOSED
  const tue2am = getRestaurantOperatingStatus(restaurant, istDate(2026, 6, 16, 2, 0));
  assert.equal(tue2am.restaurantStatus, 'CLOSED');
  assert.equal(tue2am.canOrder, false);
});

test('multiple daily split windows (11:00–15:00 and 18:00–23:00)', () => {
  const hours = createDefaultBusinessHours();
  hours.monday = {
    enabled: true,
    windows: [
      { open: '11:00', close: '15:00' },
      { open: '18:00', close: '23:00' },
    ],
  };

  const restaurant = { timezone: 'Asia/Kolkata', businessHours: hours };

  assert.equal(
    getRestaurantOperatingStatus(restaurant, istDate(2026, 6, 15, 13, 0)).restaurantStatus,
    'OPEN'
  );
  assert.equal(
    getRestaurantOperatingStatus(restaurant, istDate(2026, 6, 15, 16, 30)).restaurantStatus,
    'CLOSED'
  );
  assert.equal(
    getRestaurantOperatingStatus(restaurant, istDate(2026, 6, 15, 20, 0)).restaurantStatus,
    'OPEN'
  );
});

test('manual overrides (FORCE_CLOSED and FORCE_OPEN) supersede weekly schedule', () => {
  const hours = createDefaultBusinessHours();
  hours.monday = { enabled: true, windows: [{ open: '10:00', close: '23:00' }] };

  const forceClosed = getRestaurantOperatingStatus(
    {
      timezone: 'Asia/Kolkata',
      businessHours: hours,
      manualStatusOverride: 'FORCE_CLOSED',
    },
    istDate(2026, 6, 15, 13, 0)
  );
  assert.equal(forceClosed.restaurantStatus, 'CLOSED');
  assert.equal(forceClosed.orderingStatus, 'CLOSED');
  assert.equal(forceClosed.canOrder, false);
  assert.equal(forceClosed.isManualOverride, true);

  const forceOpen = getRestaurantOperatingStatus(
    {
      timezone: 'Asia/Kolkata',
      businessHours: hours,
      manualStatusOverride: 'FORCE_OPEN',
    },
    istDate(2026, 6, 15, 3, 0)
  );
  assert.equal(forceOpen.restaurantStatus, 'OPEN');
  assert.equal(forceOpen.orderingStatus, 'OPEN');
  assert.equal(forceOpen.canOrder, true);
  assert.equal(forceOpen.isManualOverride, true);
});

test('ordering paused blocks ordering even when restaurant is OPEN', () => {
  const hours = createDefaultBusinessHours();
  hours.monday = { enabled: true, windows: [{ open: '09:00', close: '23:00' }] };

  const paused = getRestaurantOperatingStatus(
    {
      timezone: 'Asia/Kolkata',
      businessHours: hours,
      orderingSettings: {
        orderingPaused: true,
        orderingPauseReason: 'Kitchen busy',
      },
    },
    istDate(2026, 6, 15, 13, 0)
  );
  assert.equal(paused.restaurantStatus, 'OPEN');
  assert.equal(paused.orderingStatus, 'PAUSED');
  assert.equal(paused.canOrder, false);
  assert.match(paused.reason ?? '', /Kitchen busy/);
});

test('allowOrderingWhenClosed permits ordering while restaurantStatus is CLOSED', () => {
  const hours = createDefaultBusinessHours();
  hours.monday = { enabled: false, windows: [] };

  const result = getRestaurantOperatingStatus(
    {
      timezone: 'Asia/Kolkata',
      businessHours: hours,
      orderingSettings: {
        allowOrderingWhenClosed: true,
      },
    },
    istDate(2026, 6, 15, 13, 0)
  );
  assert.equal(result.restaurantStatus, 'CLOSED');
  assert.equal(result.orderingStatus, 'OPEN');
  assert.equal(result.canOrder, true);
});

test('time window formatting and validation catch invalid & identical open/close times', () => {
  assert.equal(formatTime12Hour('00:30'), '12:30 AM');
  assert.equal(formatTime12Hour('18:00'), '6:00 PM');
  assert.equal(validateTimeWindow({ open: '18:00', close: '01:00' }), null);
  assert.ok(validateTimeWindow({ open: '10:00', close: '10:00' }));
  assert.ok(validateTimeWindow({ open: '25:00', close: '23:00' }));

  const broken: WeeklyBusinessHours = createDefaultBusinessHours();
  broken.wednesday = { enabled: true, windows: [] };
  const errs = validateWeeklyBusinessHours(broken);
  assert.ok(errs.wednesday);
  assert.equal(errs.monday, undefined);
});
