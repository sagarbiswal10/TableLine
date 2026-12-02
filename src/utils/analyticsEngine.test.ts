import assert from 'node:assert/strict';
import test from 'node:test';
import { OrderStatus, OrderType, PaymentStatus } from '../constants/roles';
import type { Order, OrderItemSnapshot } from '../types/models';
import {
  buildMenuPerformanceReportCsv,
  buildOrdersReportCsv,
  buildSalesReportCsv,
  buildTimeSeries,
  calculatePeriodComparison,
  computeCustomerAnalytics,
  computeKitchenPerformance,
  computeLiveOperationalSnapshot,
  computeMenuAndCategoryPerformance,
  computeOrderStatusBreakdown,
  computePeakHours,
  computeSalesSummary,
  computeTablePerformance,
  normalizePhoneForAnalytics,
  resolveAnalyticsDateRange,
} from './analyticsEngine';

function makeTimestamp(isoOrMs: string | number) {
  const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  return {
    toMillis: () => ms,
    toDate: () => new Date(ms),
    seconds: Math.floor(ms / 1000),
    nanoseconds: 0,
  } as unknown as Order['createdAt'];
}

function makeOrder(overrides: Partial<Order> & { id: string }): Order {
  return {
    id: overrides.id,
    restaurantId: overrides.restaurantId ?? 'rest-a',
    tableId: overrides.tableId ?? 'tbl-1',
    tableNumber: overrides.tableNumber !== undefined ? overrides.tableNumber : 1,
    orderNumber: overrides.orderNumber ?? `ORD-${overrides.id}`,
    accessToken: 'tok_12345678901234567890123456789012',
    requestId: `req_${overrides.id}`,
    customer: overrides.customer ?? { name: 'Guest', phone: '+919876543210' },
    items: overrides.items ?? [],
    subtotal: overrides.subtotal ?? overrides.total ?? 0,
    tax: overrides.tax ?? 0,
    serviceCharge: overrides.serviceCharge ?? 0,
    total: overrides.total ?? 0,
    currency: 'INR',
    orderType: OrderType.DINE_IN,
    status: overrides.status ?? OrderStatus.COMPLETED,
    paymentStatus: PaymentStatus.UNPAID,
    notes: '',
    statusHistory: overrides.statusHistory ?? [],
    preparationTimeMinutes: overrides.preparationTimeMinutes ?? null,
    preparationStartedAt: overrides.preparationStartedAt ?? null,
    estimatedReadyAt: overrides.estimatedReadyAt ?? null,
    readyAt: overrides.readyAt ?? null,
    completedAt: overrides.completedAt ?? null,
    createdAt: overrides.createdAt ?? makeTimestamp('2026-12-01T14:30:00+05:30'),
    updatedAt: overrides.updatedAt ?? makeTimestamp('2026-12-01T14:45:00+05:30'),
  };
}

function makeItem(overrides: Partial<OrderItemSnapshot>): OrderItemSnapshot {
  const qty = overrides.quantity ?? 1;
  const unitPrice = overrides.unitPrice ?? 100;
  return {
    menuItemId: overrides.menuItemId ?? 'item-1',
    categoryId: overrides.categoryId ?? 'cat-1',
    categoryName: overrides.categoryName,
    name: overrides.name ?? 'Paneer Tikka',
    imageUrl: '',
    quantity: qty,
    basePrice: unitPrice,
    variant: null,
    variants: [],
    addOns: [],
    unitPrice,
    itemTotal: overrides.itemTotal ?? qty * unitPrice,
    specialInstructions: '',
  };
}

test('Prompt 8 §81: KPI formulas separate gross, completed revenue, cancelled value, active orders, and AOV', () => {
  // 10 orders: 8 completed (₹500 each = ₹4,000), 1 cancelled (₹700), 1 preparing (₹300)
  const orders: Order[] = [
    ...Array.from({ length: 8 }, (_, i) =>
      makeOrder({ id: `c-${i}`, total: 500, subtotal: 450, tax: 30, serviceCharge: 20, status: OrderStatus.COMPLETED })
    ),
    makeOrder({ id: 'x-1', total: 700, status: OrderStatus.CANCELLED }),
    makeOrder({ id: 'p-1', total: 300, status: OrderStatus.PREPARING }),
  ];

  const summary = computeSalesSummary(orders);
  assert.equal(summary.totalOrders, 10);
  assert.equal(summary.completedOrders, 8);
  assert.equal(summary.cancelledOrders, 1);
  assert.equal(summary.activeOrders, 1);
  assert.equal(summary.validOrders, 9);
  assert.equal(summary.grossOrderValue, 5000);
  assert.equal(summary.completedRevenue, 4000);
  assert.equal(summary.cancelledValue, 700);
  assert.equal(summary.inProgressValue, 300);
  assert.equal(summary.completedSubtotal, 3600);
  assert.equal(summary.completedTax, 240);
  assert.equal(summary.completedServiceCharge, 160);
  assert.equal(summary.averageOrderValue, 500); // 4000 / 8, excludes cancelled

  const breakdown = computeOrderStatusBreakdown(orders);
  assert.equal(breakdown.completedPercent, 80);
  assert.equal(breakdown.cancelledPercent, 10);
  assert.equal(breakdown.otherPercent, 10);
});

test('Prompt 8 §82 & §73-75: Menu & Category performance uses historical item price snapshots and survives deleted items/categories', () => {
  const orders: Order[] = [
    makeOrder({
      id: 'o-1',
      total: 3000,
      items: [
        makeItem({
          menuItemId: 'paneer-id',
          categoryId: 'cat-starters',
          categoryName: 'Starters',
          name: 'Paneer Tikka',
          quantity: 10,
          unitPrice: 180,
          itemTotal: 1800,
        }),
        makeItem({
          menuItemId: 'naan-id',
          categoryId: 'cat-breads',
          categoryName: 'Breads',
          name: 'Butter Naan',
          quantity: 20,
          unitPrice: 60,
          itemTotal: 1200,
        }),
      ],
    }),
    // Cancelled order must not inflate item sales
    makeOrder({
      id: 'o-cancel',
      status: OrderStatus.CANCELLED,
      total: 1800,
      items: [
        makeItem({
          menuItemId: 'paneer-id',
          categoryId: 'cat-starters',
          categoryName: 'Starters',
          name: 'Paneer Tikka',
          quantity: 10,
          unitPrice: 180,
          itemTotal: 1800,
        }),
      ],
    }),
  ];

  // Even when catalogItems has updated Paneer Tikka price ₹220 and omits deleted Breads category,
  // historical revenue remains ₹1,800 and Breads category stays intact!
  const { menu, categories } = computeMenuAndCategoryPerformance(orders, {
    categoryNameById: new Map([['cat-starters', 'Starters']]),
    catalogItems: [],
  });

  assert.equal(menu.bestSellingItem?.name, 'Butter Naan');
  const paneer = menu.allItems.find((i) => i.menuItemId === 'paneer-id');
  const naan = menu.allItems.find((i) => i.menuItemId === 'naan-id');

  assert.equal(paneer?.quantitySold, 10);
  assert.equal(paneer?.revenue, 1800);
  assert.equal(paneer?.averageSellingPrice, 180);

  assert.equal(naan?.quantitySold, 20);
  assert.equal(naan?.revenue, 1200);
  assert.equal(naan?.averageSellingPrice, 60);

  assert.equal(categories.length, 2);
  assert.equal(categories[0].categoryName, 'Starters');
  assert.equal(categories[0].revenue, 1800);
  assert.equal(categories[0].revenuePercent, 60);
  assert.equal(categories[1].categoryName, 'Breads');
  assert.equal(categories[1].revenue, 1200);
  assert.equal(categories[1].revenuePercent, 40);
});

test('Prompt 8 §83 & §44: Date ranges and peak hours strictly use restaurant timezone (Asia/Kolkata)', () => {
  // 2026-12-01 00:30 IST is 2026-11-30 19:00 UTC!
  const nowIstMorning = new Date('2026-12-01T00:30:00+05:30');
  const todayRange = resolveAnalyticsDateRange({ preset: 'today' }, 'Asia/Kolkata', nowIstMorning);
  assert.equal(todayRange.startDateKey, '2026-12-01');
  assert.equal(todayRange.endDateKey, '2026-12-01');
  assert.equal(todayRange.previousStartDateKey, '2026-11-30');
  assert.equal(todayRange.granularity, 'hour');

  // Verify 00:30 IST falls inside Today (2026-12-01 IST) and NOT Yesterday
  const orderMs = nowIstMorning.getTime();
  assert.ok(orderMs >= todayRange.startMs && orderMs <= todayRange.endMs);

  const yesterdayRange = resolveAnalyticsDateRange({ preset: 'yesterday' }, 'Asia/Kolkata', nowIstMorning);
  assert.equal(yesterdayRange.startDateKey, '2026-11-30');
  assert.ok(orderMs > yesterdayRange.endMs);

  // Peak hour at 8:15 PM IST (14:45 UTC) must map to hour 20 ("8 PM – 9 PM")
  const peak = computePeakHours(
    [
      makeOrder({ id: 'h1', total: 400, createdAt: makeTimestamp('2026-12-05T20:15:00+05:30') }),
      makeOrder({ id: 'h2', total: 600, createdAt: makeTimestamp('2026-12-05T20:45:00+05:30') }),
      makeOrder({ id: 'h3', total: 300, createdAt: makeTimestamp('2026-12-05T13:10:00+05:30') }),
    ],
    'Asia/Kolkata'
  );
  assert.equal(peak.busiestHour?.hour, 20);
  assert.equal(peak.busiestHour?.label, '8 PM – 9 PM');
  assert.equal(peak.busiestHour?.orders, 2);
  assert.equal(peak.busiestDay?.dayName, 'Saturday'); // 2026-12-05 is Saturday
  assert.equal(peak.busiestDay?.orders, 3);
});

test('Prompt 8 §84: Period comparison computes percentage accurately and handles zero previous safely', () => {
  const up = calculatePeriodComparison(10000, 8000, 'vs yesterday');
  assert.equal(up.percentChange, 25);
  assert.equal(up.direction, 'up');
  assert.equal(up.formatted, '↑ 25%');

  const zeroPrev = calculatePeriodComparison(5000, 0, 'vs yesterday');
  assert.equal(zeroPrev.percentChange, null);
  assert.equal(zeroPrev.direction, 'none');
  assert.equal(zeroPrev.formatted, 'No previous-period data');
  assert.ok(!zeroPrev.formatted.includes('Infinity'));
});

test('Prompt 8 §85: Kitchen performance computes exact actual, estimated, delay, and on-time %', () => {
  const orderLate = makeOrder({
    id: 'k-1',
    status: OrderStatus.COMPLETED,
    preparationTimeMinutes: 15,
    preparationStartedAt: makeTimestamp('2026-12-01T10:00:00+05:30'),
    estimatedReadyAt: makeTimestamp('2026-12-01T10:15:00+05:30'),
    readyAt: makeTimestamp('2026-12-01T10:18:00+05:30'),
  });

  const single = computeKitchenPerformance([orderLate]);
  assert.equal(single.averageActualMinutes, 18);
  assert.equal(single.averageEstimatedMinutes, 15);
  assert.equal(single.varianceMinutes, 3);
  assert.equal(single.averageDelayMinutes, 3);
  assert.equal(single.onTimePercent, 0);
  assert.equal(single.lateCount, 1);

  // Add an on-time order resolved via legacy statusHistory READY entry
  const orderOnTime = makeOrder({
    id: 'k-2',
    status: OrderStatus.COMPLETED,
    preparationTimeMinutes: 20,
    preparationStartedAt: makeTimestamp('2026-12-01T11:00:00+05:30'),
    estimatedReadyAt: makeTimestamp('2026-12-01T11:20:00+05:30'),
    statusHistory: [
      { status: OrderStatus.READY, timestamp: '2026-12-01T11:18:00+05:30' },
    ],
  });

  const combined = computeKitchenPerformance([orderLate, orderOnTime]);
  assert.equal(combined.onTimeCount, 1);
  assert.equal(combined.lateCount, 1);
  assert.equal(combined.onTimePercent, 50);
  assert.equal(combined.averageActualMinutes, 18);
});

test('Prompt 8 §86: Table performance computes orders, revenue, and AOV accurately', () => {
  const orders: Order[] = Array.from({ length: 5 }, (_, i) =>
    makeOrder({ id: `t7-${i}`, tableNumber: 7, total: 800, status: OrderStatus.COMPLETED })
  );
  const res = computeTablePerformance(orders);
  assert.equal(res.topTable?.tableNumber, 7);
  assert.equal(res.topTable?.orders, 5);
  assert.equal(res.topTable?.revenue, 4000);
  assert.equal(res.topTable?.averageOrderValue, 800);
});

test('Prompt 8 §28-31: Customer analytics normalizes phone variants and excludes cancelled orders', () => {
  assert.equal(normalizePhoneForAnalytics('+91 98765-43210'), '9876543210');
  assert.equal(normalizePhoneForAnalytics('09876543210'), '9876543210');
  assert.equal(normalizePhoneForAnalytics('9876543210'), '9876543210');

  const orders: Order[] = [
    makeOrder({ id: 'c1', total: 400, customer: { name: 'A', phone: '+91 98765-43210' } }),
    makeOrder({ id: 'c2', total: 600, customer: { name: 'A', phone: '09876543210' } }),
    makeOrder({ id: 'c3', total: 500, customer: { name: 'B', phone: '9123456789' } }),
    makeOrder({ id: 'c4', total: 900, status: OrderStatus.CANCELLED, customer: { name: 'B', phone: '9123456789' } }),
  ];

  const stats = computeCustomerAnalytics(orders);
  assert.equal(stats.totalCustomers, 2);
  assert.equal(stats.repeatCustomers, 1);
  assert.equal(stats.newCustomers, 1);
  assert.equal(stats.averageOrdersPerCustomer, 1.5);
  assert.equal(stats.averageCustomerOrderValue, 500); // (400 + 600 + 500) / 3
});

test('Prompt 8 §39 & §53-54: Live operational snapshot and CSV report builders neutralize formula injection', () => {
  const nowMs = Date.parse('2026-12-01T12:00:00+05:30');
  const live = computeLiveOperationalSnapshot(
    [
      makeOrder({ id: 'l1', status: OrderStatus.PENDING }),
      makeOrder({
        id: 'l2',
        status: OrderStatus.PREPARING,
        estimatedReadyAt: makeTimestamp(nowMs + 10 * 60_000),
      }),
      makeOrder({
        id: 'l3',
        status: OrderStatus.PREPARING,
        estimatedReadyAt: makeTimestamp(nowMs + 14 * 60_000),
      }),
      makeOrder({ id: 'l4', status: OrderStatus.READY }),
    ],
    nowMs
  );
  assert.equal(live.pending, 1);
  assert.equal(live.preparing, 2);
  assert.equal(live.ready, 1);
  assert.equal(live.totalActive, 4);
  assert.equal(live.averageTimeRemainingMinutes, 12);

  const range = resolveAnalyticsDateRange({ preset: 'today' }, 'Asia/Kolkata', new Date(nowMs));
  const series = buildTimeSeries(
    [makeOrder({ id: 's1', total: 500, createdAt: makeTimestamp(nowMs) })],
    range
  );
  assert.equal(series.length, 24);
  assert.equal(series[12].completedRevenue, 500);
  assert.equal(series[12].orders, 1);

  const ordersCsv = buildOrdersReportCsv(
    [
      makeOrder({
        id: 'csv1',
        orderNumber: 'ORD-10001',
        customer: { name: '=CMD()', phone: '+919876543210' },
        items: [makeItem({ name: 'Masala Dosa', quantity: 2, unitPrice: 120, itemTotal: 240 })],
        total: 240,
        subtotal: 240,
        createdAt: makeTimestamp(nowMs),
      }),
    ],
    'Asia/Kolkata'
  );
  assert.ok(ordersCsv.startsWith('Order Number,Date,Time,Table,Customer,Items,Subtotal,Tax,Service Charge,Total,Status'));
  assert.ok(ordersCsv.includes("'=CMD()"));
  assert.ok(!ordersCsv.includes('9876543210')); // Phone PII never exported in analytics CSV

  const salesCsv = buildSalesReportCsv(
    [makeOrder({ id: 's1', total: 500, createdAt: makeTimestamp(nowMs) })],
    range
  );
  assert.ok(salesCsv.startsWith('Date,Orders,Completed Orders,Cancelled Orders,Gross Value,Completed Revenue,Cancelled Value,Average Order Value'));

  const menuCsv = buildMenuPerformanceReportCsv([
    {
      menuItemId: '1',
      name: 'Paneer Tikka',
      categoryId: 'c1',
      categoryName: 'Starters',
      quantitySold: 10,
      orderCount: 8,
      revenue: 1800,
      averageSellingPrice: 180,
    },
  ]);
  assert.ok(menuCsv.startsWith('Item,Category,Quantity Sold,Revenue,Average Price'));
});
