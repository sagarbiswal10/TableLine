import test from 'node:test';
import assert from 'node:assert/strict';
import { OrderStatus, OrderType, PaymentStatus } from '../constants/roles';
import type { Order } from '../types/models';
import {
  calculateAdjustedPreparationTime,
  calculateCountdownState,
  canCustomerCancelOrder,
  canTransitionOrderStatus,
  computeDailyOrderSummary,
  filterOrders,
  formatCountdownMMSS,
  sortOrdersForQueue,
  validatePreparationTimeMinutes,
} from './orderLifecycle';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord_1',
    restaurantId: 'rest_1',
    tableId: 'tbl_7',
    tableNumber: 7,
    orderNumber: 'ORD-10420',
    accessToken: 'a'.repeat(32),
    requestId: 'req_1234567890',
    customer: { name: 'Rahul Sharma', phone: '+919876543210' },
    items: [],
    subtotal: 560,
    tax: 0,
    serviceCharge: 0,
    total: 560,
    currency: 'INR',
    orderType: OrderType.DINE_IN,
    status: OrderStatus.PENDING,
    paymentStatus: PaymentStatus.UNPAID,
    notes: '',
    statusHistory: [],
    preparationTimeMinutes: null,
    preparationStartedAt: null,
    estimatedReadyAt: null,
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

test('order status transition state machine allows only valid transitions', () => {
  // Valid transitions
  assert.equal(canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.CONFIRMED), true);
  assert.equal(canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.CANCELLED), true);
  assert.equal(canTransitionOrderStatus(OrderStatus.CONFIRMED, OrderStatus.PREPARING), true);
  assert.equal(canTransitionOrderStatus(OrderStatus.PREPARING, OrderStatus.READY), true);
  assert.equal(canTransitionOrderStatus(OrderStatus.READY, OrderStatus.COMPLETED), true);

  // Invalid / skipped / reversed transitions
  assert.equal(canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.PREPARING), false);
  assert.equal(canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.READY), false);
  assert.equal(canTransitionOrderStatus(OrderStatus.PENDING, OrderStatus.COMPLETED), false);
  assert.equal(canTransitionOrderStatus(OrderStatus.CONFIRMED, OrderStatus.READY), false);
  assert.equal(canTransitionOrderStatus(OrderStatus.CONFIRMED, OrderStatus.COMPLETED), false);
  assert.equal(canTransitionOrderStatus(OrderStatus.CONFIRMED, OrderStatus.CANCELLED), false);
  assert.equal(canTransitionOrderStatus(OrderStatus.PREPARING, OrderStatus.COMPLETED), false);
  assert.equal(canTransitionOrderStatus(OrderStatus.READY, OrderStatus.PREPARING), false);
  assert.equal(canTransitionOrderStatus(OrderStatus.COMPLETED, OrderStatus.PREPARING), false);
  assert.equal(canTransitionOrderStatus(OrderStatus.CANCELLED, OrderStatus.PREPARING), false);
});

test('customer cancellation is permitted strictly while PENDING', () => {
  assert.equal(canCustomerCancelOrder(OrderStatus.PENDING), true);
  assert.equal(canCustomerCancelOrder(OrderStatus.CONFIRMED), false);
  assert.equal(canCustomerCancelOrder(OrderStatus.PREPARING), false);
  assert.equal(canCustomerCancelOrder(OrderStatus.READY), false);
  assert.equal(canCustomerCancelOrder(OrderStatus.COMPLETED), false);
  assert.equal(canCustomerCancelOrder(OrderStatus.CANCELLED), false);
});

test('preparation time validator accepts integers 1..180 and rejects invalid values', () => {
  assert.deepEqual(validatePreparationTimeMinutes(1), { valid: true, minutes: 1 });
  assert.deepEqual(validatePreparationTimeMinutes('15'), { valid: true, minutes: 15 });
  assert.deepEqual(validatePreparationTimeMinutes(180), { valid: true, minutes: 180 });

  assert.equal(validatePreparationTimeMinutes(0).valid, false);
  assert.equal(validatePreparationTimeMinutes(-5).valid, false);
  assert.equal(validatePreparationTimeMinutes(12.5).valid, false);
  assert.equal(validatePreparationTimeMinutes('12.5').valid, false);
  assert.equal(validatePreparationTimeMinutes(181).valid, false);
  assert.equal(validatePreparationTimeMinutes('').valid, false);
  assert.equal(validatePreparationTimeMinutes('abc').valid, false);
});

test('countdown calculation derives accurate MM:SS and urgency states from estimatedReadyAt', () => {
  const start = 1_700_000_000_000;
  const readyAt = start + 15 * 60_000;

  // Immediately after start: 15:00 normal
  const atStart = calculateCountdownState(readyAt, start);
  assert.equal(atStart.formattedTime, '15:00');
  assert.equal(atStart.urgency, 'normal');
  assert.equal(atStart.isExpired, false);

  // Customer refreshes after 4 minutes -> ~11:00 remaining
  const after4Min = calculateCountdownState(readyAt, start + 4 * 60_000);
  assert.equal(after4Min.formattedTime, '11:00');
  assert.equal(after4Min.urgency, 'normal');

  // 4 min 32 sec remaining -> warning state ("Almost ready")
  const warning = calculateCountdownState(readyAt, readyAt - (4 * 60 + 32) * 1000);
  assert.equal(warning.formattedTime, '04:32');
  assert.equal(warning.urgency, 'warning');
  assert.equal(warning.statusLabel, 'Almost ready');

  // 58 sec remaining -> urgent state
  const urgent = calculateCountdownState(readyAt, readyAt - 58 * 1000);
  assert.equal(urgent.formattedTime, '00:58');
  assert.equal(urgent.urgency, 'urgent');

  // Reaches 00:00 -> expired without auto-transitioning
  const expired = calculateCountdownState(readyAt, readyAt + 5000);
  assert.equal(expired.formattedTime, '00:00');
  assert.equal(expired.remainingSeconds, 0);
  assert.equal(expired.isExpired, true);
  assert.equal(expired.statusLabel, 'Preparation time reached');

  assert.equal(formatCountdownMMSS(0), '00:00');
  assert.equal(formatCountdownMMSS(59), '00:59');
  assert.equal(formatCountdownMMSS(1200), '20:00');
});

test('timer extension preserves remaining time and adds minutes accurately', () => {
  const start = 1_700_000_000_000;
  const now = start + 10 * 60_000 + 28_000; // 4:32 remaining from 15:00
  const currentEstimated = start + 15 * 60_000;

  const extended = calculateAdjustedPreparationTime({
    mode: 'EXTEND',
    minutes: 5,
    nowMs: now,
    currentEstimatedReadyAtMs: currentEstimated,
    preparationStartedAtMs: start,
  });

  // Remaining becomes 09:32
  const countdown = calculateCountdownState(extended.newEstimatedReadyAtMs, now);
  assert.equal(countdown.formattedTime, '09:32');
  assert.equal(extended.deltaMinutes, 5);
  assert.equal(extended.newTotalDurationMinutes, 20);
  assert.equal(extended.isSignificantChange, false);

  // Extending an already-expired order starts from now + additionalMinutes
  const expiredNow = currentEstimated + 120_000;
  const extendedExpired = calculateAdjustedPreparationTime({
    mode: 'EXTEND',
    minutes: 5,
    nowMs: expiredNow,
    currentEstimatedReadyAtMs: currentEstimated,
    preparationStartedAtMs: start,
  });
  assert.equal(
    calculateCountdownState(extendedExpired.newEstimatedReadyAtMs, expiredNow).formattedTime,
    '05:00'
  );

  // Set New Time explicitly sets new remaining duration from now
  const reset = calculateAdjustedPreparationTime({
    mode: 'SET',
    minutes: 25,
    nowMs: now,
    currentEstimatedReadyAtMs: currentEstimated,
    preparationStartedAtMs: start,
  });
  assert.equal(calculateCountdownState(reset.newEstimatedReadyAtMs, now).formattedTime, '25:00');
  assert.equal(reset.isSignificantChange, true);
});

test('daily summary computes revenue excluding cancelled orders and counts each status', () => {
  const orders = [
    makeOrder({ id: '1', status: OrderStatus.PENDING, total: 300 }),
    makeOrder({ id: '2', status: OrderStatus.CONFIRMED, total: 400 }),
    makeOrder({ id: '3', status: OrderStatus.PREPARING, total: 500 }),
    makeOrder({ id: '4', status: OrderStatus.READY, total: 200 }),
    makeOrder({ id: '5', status: OrderStatus.COMPLETED, total: 600 }),
    makeOrder({ id: '6', status: OrderStatus.CANCELLED, total: 999 }),
  ];

  const summary = computeDailyOrderSummary(orders);
  assert.equal(summary.totalOrders, 6);
  assert.equal(summary.pending, 1);
  assert.equal(summary.confirmed, 1);
  assert.equal(summary.preparing, 1);
  assert.equal(summary.ready, 1);
  assert.equal(summary.completed, 1);
  assert.equal(summary.cancelled, 1);
  assert.equal(summary.revenue, 2000); // 300+400+500+200+600, excludes 999 cancelled
});

test('filterOrders and sortOrdersForQueue work by search, table, status, and preparing urgency', () => {
  const now = new Date('2026-12-01T14:00:00Z');
  const o1 = makeOrder({
    id: 'o1',
    orderNumber: 'ORD-10001',
    tableNumber: 7,
    customer: { name: 'Rahul', phone: '+919876543210' },
    status: OrderStatus.PREPARING,
    estimatedReadyAt: { toMillis: () => now.getTime() + 10 * 60_000 } as unknown as Order['estimatedReadyAt'],
    createdAt: { toMillis: () => now.getTime() - 15 * 60_000 } as unknown as Order['createdAt'],
  });
  const o2 = makeOrder({
    id: 'o2',
    orderNumber: 'ORD-10002',
    tableNumber: 3,
    customer: { name: 'Priya', phone: '+919111122222' },
    status: OrderStatus.PREPARING,
    estimatedReadyAt: { toMillis: () => now.getTime() + 3 * 60_000 } as unknown as Order['estimatedReadyAt'],
    createdAt: { toMillis: () => now.getTime() - 5 * 60_000 } as unknown as Order['createdAt'],
  });

  const filtered = filterOrders([o1, o2], {
    status: 'ALL',
    tableNumber: '7',
    search: 'rahul',
    datePreset: 'today',
    referenceDate: now,
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'o1');

  // Urgent preparing order (3m remaining) sorts ahead of 10m remaining
  const prioritized = sortOrdersForQueue([o1, o2], 'oldest', {
    prioritizePreparingUrgency: true,
  });
  assert.equal(prioritized[0].id, 'o2');
  assert.equal(prioritized[1].id, 'o1');
});
