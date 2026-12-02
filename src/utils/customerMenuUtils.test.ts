import test from 'node:test';
import assert from 'node:assert/strict';
import { OrderStatus } from '../constants/roles';
import type { CartItem, MenuCategory, MenuItem } from '../types/models';
import {
  FAVORITES_CATEGORY_ID,
  appendRecentlyViewedId,
  buildPriceChangeNotice,
  detectLiveOrderUpdateNotification,
  filterAndSortMenuItems,
  formatReadyAroundTime,
  toggleFavoriteIdList,
} from './customerMenuUtils';

function makeItem(overrides: Partial<MenuItem> & { id: string; name: string; price: number }): MenuItem {
  return {
    id: overrides.id,
    restaurantId: 'rest_1',
    categoryId: overrides.categoryId ?? 'cat_mains',
    name: overrides.name,
    description: overrides.description ?? '',
    price: overrides.price,
    imageUrl: '',
    isAvailable: overrides.isAvailable ?? true,
    isPublished: overrides.isPublished ?? true,
    isVegetarian: overrides.isVegetarian ?? false,
    isVegan: overrides.isVegan ?? false,
    isSpicy: overrides.isSpicy ?? false,
    tags: overrides.tags ?? [],
    variants: [],
    addOns: [],
    featured: overrides.featured ?? false,
    sortOrder: overrides.sortOrder ?? 0,
    createdAt: null,
    updatedAt: null,
  };
}

function makeCartItem(id: string, name: string, unitPrice: number): CartItem {
  return {
    cartItemId: `${id}:::::`,
    menuItemId: id,
    categoryId: 'cat_mains',
    name,
    imageUrl: '',
    basePrice: unitPrice,
    selectedVariant: null,
    selectedVariants: [],
    selectedAddOns: [],
    quantity: 1,
    specialInstructions: '',
    unitPrice,
    itemTotal: unitPrice,
    lineTotal: unitPrice,
  };
}

test('filterAndSortMenuItems searches across name, description, category name, and tags', () => {
  const categories = new Map<string, Pick<MenuCategory, 'id' | 'name'>>([
    ['cat_starters', { id: 'cat_starters', name: 'Starters' }],
    ['cat_mains', { id: 'cat_mains', name: 'Curries' }],
  ]);

  const items: MenuItem[] = [
    makeItem({
      id: 'i1',
      name: 'Paneer Tikka',
      description: 'Chargrilled cottage cheese',
      categoryId: 'cat_starters',
      price: 280,
      tags: ['tandoor', 'smoky'],
      sortOrder: 1,
    }),
    makeItem({
      id: 'i2',
      name: 'Butter Chicken',
      description: 'Rich tomato makhani gravy',
      categoryId: 'cat_mains',
      price: 360,
      tags: ['bestseller'],
      sortOrder: 2,
    }),
    makeItem({
      id: 'i3',
      name: 'Hidden Draft Dish',
      price: 100,
      isPublished: false,
      sortOrder: 0,
    }),
  ];

  // Never includes unpublished items
  assert.equal(
    filterAndSortMenuItems(items, categories, { searchQuery: '', selectedCategoryId: 'all' }).length,
    2
  );

  // Match by name
  assert.deepEqual(
    filterAndSortMenuItems(items, categories, { searchQuery: 'paneer', selectedCategoryId: 'all' }).map((i) => i.id),
    ['i1']
  );

  // Match by description
  assert.deepEqual(
    filterAndSortMenuItems(items, categories, { searchQuery: 'makhani', selectedCategoryId: 'all' }).map((i) => i.id),
    ['i2']
  );

  // Match by category name
  assert.deepEqual(
    filterAndSortMenuItems(items, categories, { searchQuery: 'curries', selectedCategoryId: 'all' }).map((i) => i.id),
    ['i2']
  );

  // Match by tag
  assert.deepEqual(
    filterAndSortMenuItems(items, categories, { searchQuery: 'smoky', selectedCategoryId: 'all' }).map((i) => i.id),
    ['i1']
  );
});

test('filterAndSortMenuItems supports price sorting and Favorites filter', () => {
  const categories = new Map<string, Pick<MenuCategory, 'id' | 'name'>>([
    ['cat_mains', { id: 'cat_mains', name: 'Mains' }],
  ]);

  const items: MenuItem[] = [
    makeItem({ id: 'i1', name: 'Dal Tadka', price: 220, sortOrder: 1 }),
    makeItem({ id: 'i2', name: 'Biryani', price: 340, sortOrder: 2 }),
    makeItem({ id: 'i3', name: 'Roti', price: 45, sortOrder: 3 }),
  ];

  assert.deepEqual(
    filterAndSortMenuItems(items, categories, {
      searchQuery: '',
      selectedCategoryId: 'all',
      sortBy: 'price_asc',
    }).map((i) => i.id),
    ['i3', 'i1', 'i2']
  );

  assert.deepEqual(
    filterAndSortMenuItems(items, categories, {
      searchQuery: '',
      selectedCategoryId: 'all',
      sortBy: 'price_desc',
    }).map((i) => i.id),
    ['i2', 'i1', 'i3']
  );

  assert.deepEqual(
    filterAndSortMenuItems(items, categories, {
      searchQuery: '',
      selectedCategoryId: FAVORITES_CATEGORY_ID,
      favoriteIds: new Set(['i2']),
    }).map((i) => i.id),
    ['i2']
  );
});

test('formatReadyAroundTime formats timestamp in restaurant timezone', () => {
  // 2026-01-15T15:05:00.000Z is 8:35 PM in Asia/Kolkata (+05:30)
  const formatted = formatReadyAroundTime('2026-01-15T15:05:00.000Z', 'Asia/Kolkata');
  assert.ok(formatted !== null);
  assert.match(formatted.toLowerCase(), /8:35\s*pm/);

  // Handles invalid timezone gracefully without throwing
  const fallback = formatReadyAroundTime('2026-01-15T15:05:00.000Z', 'Invalid/Timezone');
  assert.ok(fallback !== null && fallback.length > 0);
  assert.equal(formatReadyAroundTime(null, 'Asia/Kolkata'), null);
});

test('buildPriceChangeNotice reports exact old -> new price when a single item changed', () => {
  const prev = [makeCartItem('item_1', 'Masala Dosa', 180)];
  const refreshed = [makeCartItem('item_1', 'Masala Dosa', 220)];
  const msg = buildPriceChangeNotice(prev, refreshed, 'INR');
  assert.match(msg, /Price updated from .*180 to .*220\. Please review your cart\./);

  const prevMulti = [
    makeCartItem('item_1', 'Masala Dosa', 180),
    makeCartItem('item_2', 'Filter Coffee', 60),
  ];
  const refreshedMulti = [
    makeCartItem('item_1', 'Masala Dosa', 220),
    makeCartItem('item_2', 'Filter Coffee', 75),
  ];
  assert.equal(
    buildPriceChangeNotice(prevMulti, refreshedMulti, 'INR'),
    'Some item prices have changed. Please review your cart.'
  );
});

test('detectLiveOrderUpdateNotification detects status transitions and kitchen prep-time updates', () => {
  assert.equal(
    detectLiveOrderUpdateNotification(null, {
      status: OrderStatus.PENDING,
      preparationTimeMinutes: null,
      estimatedReadyAtMs: null,
    }),
    null
  );

  assert.deepEqual(
    detectLiveOrderUpdateNotification(
      { status: OrderStatus.PENDING, preparationTimeMinutes: null, estimatedReadyAtMs: null },
      { status: OrderStatus.CONFIRMED, preparationTimeMinutes: null, estimatedReadyAtMs: null }
    ),
    { tone: 'info', message: 'Order accepted' }
  );

  assert.deepEqual(
    detectLiveOrderUpdateNotification(
      { status: OrderStatus.CONFIRMED, preparationTimeMinutes: null, estimatedReadyAtMs: null },
      { status: OrderStatus.PREPARING, preparationTimeMinutes: 15, estimatedReadyAtMs: 1_000_000 }
    ),
    { tone: 'info', message: 'Your order is now being prepared' }
  );

  assert.deepEqual(
    detectLiveOrderUpdateNotification(
      { status: OrderStatus.PREPARING, preparationTimeMinutes: 15, estimatedReadyAtMs: 1_000_000 },
      { status: OrderStatus.PREPARING, preparationTimeMinutes: 25, estimatedReadyAtMs: 1_600_000 }
    ),
    { tone: 'warning', message: 'Preparation time has been updated to 25 minutes.' }
  );

  assert.deepEqual(
    detectLiveOrderUpdateNotification(
      { status: OrderStatus.PREPARING, preparationTimeMinutes: 25, estimatedReadyAtMs: 1_600_000 },
      { status: OrderStatus.READY, preparationTimeMinutes: 25, estimatedReadyAtMs: 1_600_000 }
    ),
    { tone: 'success', message: 'Your order is ready!' }
  );
});

test('toggleFavoriteIdList and appendRecentlyViewedId maintain deduped bounded lists', () => {
  let favs: string[] = [];
  favs = toggleFavoriteIdList(favs, 'a');
  favs = toggleFavoriteIdList(favs, 'b');
  assert.deepEqual(favs, ['b', 'a']);
  favs = toggleFavoriteIdList(favs, 'a');
  assert.deepEqual(favs, ['b']);

  let recent: string[] = [];
  for (let i = 1; i <= 10; i += 1) {
    recent = appendRecentlyViewedId(recent, `item_${i}`, 8);
  }
  assert.equal(recent.length, 8);
  assert.equal(recent[0], 'item_10');
  assert.equal(recent[7], 'item_3');

  // Re-viewing an existing item moves it to the front without duplicating
  recent = appendRecentlyViewedId(recent, 'item_5', 8);
  assert.equal(recent.length, 8);
  assert.equal(recent[0], 'item_5');
  assert.equal(recent.filter((id) => id === 'item_5').length, 1);
});
