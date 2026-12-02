import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveDeterministicOrderId,
  FixedWindowRateLimiter,
  isSafeHttpOrRelativeUrl,
  sanitizeErrorForLogs,
} from './serverSecurity';
import {
  buildCanonicalUrl,
  buildPublicMenuSeoMetadata,
  isPrivateOrOperationalRoute,
} from './seo';
import {
  recalculateAndValidateOrderItems,
  type RequestedOrderItemInput,
} from './orderUtils';
import { calculateCountdownState } from './orderLifecycle';
import { hasPermission } from '../services/permissionService';
import { MemberStatus, UserRole } from '../constants/roles';
import type { MenuItem } from '../types/models';

test('deterministic order ID prevents duplicate creation across retries and restarts', () => {
  const id1 = deriveDeterministicOrderId('rest_alpha', 'req_1234567890abcdef');
  const id2 = deriveDeterministicOrderId('rest_alpha', 'req_1234567890abcdef');
  const idDifferentReq = deriveDeterministicOrderId('rest_alpha', 'req_different_987654');
  const idDifferentTenant = deriveDeterministicOrderId('rest_beta', 'req_1234567890abcdef');

  assert.equal(id1, id2);
  assert.notEqual(id1, idDifferentReq);
  assert.notEqual(id1, idDifferentTenant);
  assert.match(id1, /^ord_[a-f0-9]{24}$/);
});

test('URL validation blocks javascript:, data:, vbscript:, and control characters', () => {
  assert.equal(isSafeHttpOrRelativeUrl(''), true);
  assert.equal(isSafeHttpOrRelativeUrl('https://firebasestorage.googleapis.com/v0/b/app/o/logo.png'), true);
  assert.equal(isSafeHttpOrRelativeUrl('http://localhost:3000/menu/test'), true);
  assert.equal(isSafeHttpOrRelativeUrl('/assets/menu/dish.webp'), true);

  assert.equal(isSafeHttpOrRelativeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpOrRelativeUrl('JAVASCRIPT:void(0)'), false);
  assert.equal(isSafeHttpOrRelativeUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpOrRelativeUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeHttpOrRelativeUrl('https://example.com/\nfoo'), false);
});

test('server error log sanitizer strips bearer tokens, API keys, and emails', () => {
  const raw = new Error(
    'Upstream failed with Bearer eyJhbGciOiJSUzI1NiJ9.secret.sig key=AIzaSyDummyKey123456789012345 for owner@restaurant.com'
  );
  const sanitized = sanitizeErrorForLogs(raw);
  assert.ok(!sanitized.includes('eyJhbGciOiJSUzI1NiJ9'));
  assert.ok(!sanitized.includes('AIzaSyDummyKey'));
  assert.ok(!sanitized.includes('owner@restaurant.com'));
  assert.ok(sanitized.includes('Bearer [REDACTED]'));
  assert.ok(sanitized.includes('[REDACTED_API_KEY]'));
  assert.ok(sanitized.includes('[REDACTED_EMAIL]'));
});

test('fixed-window rate limiter enforces quota and resets cleanly after window expires', () => {
  const limiter = new FixedWindowRateLimiter(100);
  const t0 = 1_700_000_000_000;

  assert.equal(limiter.check('orders:1.2.3.4', 2, 60_000, t0).allowed, true);
  assert.equal(limiter.check('orders:1.2.3.4', 2, 60_000, t0 + 1000).allowed, true);

  const blocked = limiter.check('orders:1.2.3.4', 2, 60_000, t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 58);

  // Different IP is unaffected
  assert.equal(limiter.check('orders:5.6.7.8', 2, 60_000, t0 + 2000).allowed, true);

  // Original IP allowed again after window elapses
  assert.equal(limiter.check('orders:1.2.3.4', 2, 60_000, t0 + 61_000).allowed, true);
});

test('SEO helpers mark operational routes noindex and generate zero-PII Restaurant JSON-LD', () => {
  assert.equal(isPrivateOrOperationalRoute('/admin/dashboard'), true);
  assert.equal(isPrivateOrOperationalRoute('/admin/orders'), true);
  assert.equal(isPrivateOrOperationalRoute('/kitchen'), true);
  assert.equal(isPrivateOrOperationalRoute('/login'), true);
  assert.equal(isPrivateOrOperationalRoute('/cart'), true);
  assert.equal(isPrivateOrOperationalRoute('/checkout'), true);
  assert.equal(isPrivateOrOperationalRoute('/order/ord_123'), true);

  assert.equal(isPrivateOrOperationalRoute('/'), false);
  assert.equal(isPrivateOrOperationalRoute('/menu/spice-garden'), false);

  assert.equal(
    buildCanonicalUrl('/menu/spice-garden', 'https://tableline.app/'),
    'https://tableline.app/menu/spice-garden'
  );

  const meta = buildPublicMenuSeoMetadata(
    {
      name: 'Spice Garden',
      slug: 'spice-garden',
      tagline: 'Fresh wood-fired coastal kitchen',
      description: 'Authentic regional dishes.',
      logoUrl: 'https://cdn.example.com/logo.png',
      coverImageUrl: 'https://cdn.example.com/cover.jpg',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
    },
    'https://tableline.app'
  );

  assert.equal(meta.robots, 'index, follow');
  assert.equal(meta.canonicalUrl, 'https://tableline.app/menu/spice-garden');
  assert.equal(meta.ogImage, 'https://cdn.example.com/cover.jpg');
  assert.equal(meta.jsonLd['@type'], 'Restaurant');
  assert.equal(meta.jsonLd.name, 'Spice Garden');
  assert.equal('telephone' in meta.jsonLd, false);
  assert.equal('email' in meta.jsonLd, false);
});

test('server-side order validation rejects cross-restaurant item tampering and recalculates tampered prices', () => {
  const menuItem: MenuItem = {
    id: 'item_paneer',
    restaurantId: 'rest_A',
    categoryId: 'cat_1',
    name: 'Paneer Tikka',
    description: 'Chargrilled cottage cheese',
    price: 340,
    imageUrl: '',
    isVegetarian: true,
    isVegan: false,
    isSpicy: true,
    isAvailable: true,
    isPublished: true,
    featured: false,
    sortOrder: 0,
    variants: [],
    addOns: [],
    tags: [],
    createdAt: null,
    updatedAt: null,
  };

  const catalog = new Map<string, MenuItem>([['item_paneer', menuItem]]);

  // Client tampers with displayedUnitPrice / expectedSubtotal to 1 instead of 340
  const tamperedRequest: RequestedOrderItemInput[] = [
    {
      menuItemId: 'item_paneer',
      name: 'Paneer Tikka',
      quantity: 2,
      selectedVariants: [],
      selectedAddOns: [],
      specialInstructions: '',
      displayedUnitPrice: 1,
    },
  ];

  const tamperedRes = recalculateAndValidateOrderItems('rest_A', tamperedRequest, catalog, {
    expectedSubtotal: 2,
  });
  assert.equal(tamperedRes.ok, false);
  assert.equal(tamperedRes.code, 'PRICE_CHANGED');
  assert.equal(tamperedRes.subtotal, 680);
  assert.equal(tamperedRes.total, 680);

  // Cross-restaurant item injection must be rejected
  const crossTenantRes = recalculateAndValidateOrderItems('rest_B', tamperedRequest, catalog);
  assert.equal(crossTenantRes.ok, false);
  assert.equal(crossTenantRes.code, 'ITEM_UNAVAILABLE');
});

test('deactivated staff lose all permissions immediately while active roles remain bounded', () => {
  assert.equal(
    hasPermission(
      { role: UserRole.OWNER, status: MemberStatus.INACTIVE },
      'manage_orders'
    ),
    false
  );
  assert.equal(
    hasPermission(
      { role: UserRole.ADMIN, status: MemberStatus.INACTIVE },
      'view_dashboard'
    ),
    false
  );
  assert.equal(
    hasPermission(
      { role: UserRole.KITCHEN, status: MemberStatus.ACTIVE },
      'manage_staff'
    ),
    false
  );
  assert.equal(
    hasPermission(
      { role: UserRole.KITCHEN, status: MemberStatus.ACTIVE },
      'access_kitchen'
    ),
    true
  );
});

test('overdue preparation countdown shows 00:00 expired state without mutating order status', () => {
  const now = 1_700_000_100_000;
  const expiredState = calculateCountdownState(now - 60_000, now);
  assert.equal(expiredState.isExpired, true);
  assert.equal(expiredState.remainingSeconds, 0);
  assert.equal(expiredState.formattedTime, '00:00');
  assert.equal(expiredState.urgency, 'expired');
});
