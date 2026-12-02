import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeImportSummary,
  filterMenuItems,
  hasDuplicateCategoryName,
  normalizeExtractedMenu,
  POOR_QUALITY_WARNING,
  reorderByIndex,
  validateImageUploadFile,
  validateMenuImageFile,
  validateMenuScanFile,
} from './menuHelpers';
import type { MenuCategory, MenuItem } from '../types/models';

test('validateMenuImageFile accepts JPG/JPEG/PNG/WEBP and returns exact error messages for invalid or oversized files', () => {
  assert.equal(validateMenuImageFile({ type: 'image/jpeg', size: 1024, name: 'menu.jpg' }).valid, true);
  assert.equal(validateMenuImageFile({ type: 'image/png', size: 1024, name: 'menu.png' }).valid, true);
  assert.equal(validateMenuImageFile({ type: 'image/webp', size: 1024, name: 'menu.webp' }).valid, true);

  const badType = validateMenuImageFile({ type: 'text/plain', size: 100, name: 'notes.txt' });
  assert.equal(badType.valid, false);
  assert.equal(badType.error, 'Please upload JPG, PNG, JPEG or WEBP.');

  const tooBig = validateMenuImageFile({ type: 'image/jpeg', size: 15 * 1024 * 1024, name: 'huge.jpg' });
  assert.equal(tooBig.valid, false);
  assert.equal(tooBig.error, 'Image is too large. Please upload a smaller image.');
});

test('validateMenuScanFile accepts JPG/PNG/WEBP/PDF within size cap and rejects unsupported types', () => {
  assert.equal(validateMenuScanFile({ type: 'application/pdf', size: 1024 }).valid, true);
  assert.equal(validateMenuScanFile({ type: 'image/webp', size: 2048 }).valid, true);
  const badType = validateMenuScanFile({ type: 'text/plain', size: 100 });
  assert.equal(badType.valid, false);
  assert.equal(badType.error, 'Please upload JPG, PNG, WEBP or PDF.');
  const tooBig = validateMenuScanFile({ type: 'application/pdf', size: 15 * 1024 * 1024 });
  assert.equal(tooBig.valid, false);
});

test('validateImageUploadFile rejects PDF and oversized images', () => {
  assert.equal(validateImageUploadFile({ type: 'image/jpeg', size: 500_000 }).valid, true);
  assert.equal(validateImageUploadFile({ type: 'application/pdf', size: 500_000 }).valid, false);
  assert.equal(validateImageUploadFile({ type: 'image/png', size: 6 * 1024 * 1024 }).valid, false);
});

test('hasDuplicateCategoryName catches case-insensitive duplicates while ignoring self on edit', () => {
  const cats = [
    { id: 'c1', name: 'Starters' },
    { id: 'c2', name: 'Main Course' },
  ];
  assert.equal(hasDuplicateCategoryName(cats, ' starters '), true);
  assert.equal(hasDuplicateCategoryName(cats, 'Starters', 'c1'), false);
  assert.equal(hasDuplicateCategoryName(cats, 'Desserts'), false);
});

test('reorderByIndex reassigns clean ascending numeric sortOrders', () => {
  const list = [
    { id: 'a', sortOrder: 10 },
    { id: 'b', sortOrder: 20 },
    { id: 'c', sortOrder: 30 },
  ];
  const reordered = reorderByIndex(list, 2, 0);
  assert.deepEqual(
    reordered.map((x) => [x.id, x.sortOrder]),
    [
      ['c', 10],
      ['a', 20],
      ['b', 30],
    ]
  );
});

test('filterMenuItems searches across name, description, and category and applies status/dietary filters', () => {
  const cats = new Map<string, MenuCategory>([
    [
      'c1',
      {
        id: 'c1',
        restaurantId: 'r1',
        name: 'Starters',
        description: '',
        imageUrl: '',
        sortOrder: 10,
        isActive: true,
        isPublished: true,
        createdAt: null,
        updatedAt: null,
      },
    ],
  ]);

  const items: MenuItem[] = [
    {
      id: 'i1',
      restaurantId: 'r1',
      categoryId: 'c1',
      name: 'Paneer Tikka',
      description: 'Char-grilled cottage cheese',
      price: 280,
      imageUrl: '',
      isVegetarian: true,
      isVegan: false,
      isSpicy: true,
      isAvailable: true,
      isPublished: true,
      featured: false,
      sortOrder: 10,
      variants: [],
      addOns: [],
      tags: ['Chef Special'],
      createdAt: null,
      updatedAt: null,
    },
    {
      id: 'i2',
      restaurantId: 'r1',
      categoryId: 'c1',
      name: 'Tofu Satay',
      description: 'Peanut glaze skewers',
      price: 260,
      imageUrl: '',
      isVegetarian: true,
      isVegan: true,
      isSpicy: false,
      isAvailable: false,
      isPublished: false,
      featured: false,
      sortOrder: 20,
      variants: [],
      addOns: [],
      tags: [],
      createdAt: null,
      updatedAt: null,
    },
  ];

  assert.equal(filterMenuItems(items, cats, 'starters', 'all').length, 2);
  assert.equal(filterMenuItems(items, cats, 'paneer', 'all').length, 1);
  assert.equal(filterMenuItems(items, cats, '', 'unavailable').map((i) => i.id).join(','), 'i2');
  assert.equal(filterMenuItems(items, cats, '', 'draft').map((i) => i.id).join(','), 'i2');
  assert.equal(filterMenuItems(items, cats, '', 'vegan').map((i) => i.id).join(','), 'i2');
  assert.equal(filterMenuItems(items, cats, '', 'spicy').map((i) => i.id).join(','), 'i1');
});

test('normalizeExtractedMenu preserves empty descriptions, handles Market Price as null, flags duplicates across scan and existing menu, and computes import summary', () => {
  const raw = {
    restaurantName: 'Spice Garden',
    qualityWarning: '',
    categories: [
      {
        name: 'Starters',
        description: '',
        items: [
          {
            name: 'Paneer Tikka',
            description: '',
            price: '₹280',
            variants: [
              { name: 'Portion', required: true, options: [{ name: 'Half', price: 180 }, { name: 'Full', price: 280 }] },
            ],
            addOns: [{ name: 'Extra Mint Chutney', price: 20, required: false }],
            isVegetarian: true,
            isVegan: false,
            isSpicy: false,
            isAvailable: true,
            tags: [],
            needsReview: false,
            reviewReason: '',
          },
          {
            name: 'Paneer Tikka',
            description: '',
            price: 280,
            variants: [],
            addOns: [],
            isVegetarian: true,
            isVegan: false,
            isSpicy: false,
            isAvailable: true,
            tags: [],
            needsReview: false,
            reviewReason: '',
          },
          {
            name: 'Catch of the Day',
            description: '',
            price: 'Market Price',
            variants: [],
            addOns: [],
            isVegetarian: false,
            isVegan: false,
            isSpicy: false,
            isAvailable: true,
            tags: [],
            needsReview: false,
            reviewReason: '',
          },
          {
            name: 'Dal Tadka',
            description: '',
            price: '180/-',
            variants: [],
            addOns: [],
            isVegetarian: null,
            isVegan: false,
            isSpicy: false,
            isAvailable: true,
            tags: [],
            needsReview: false,
            reviewReason: '',
          },
        ],
      },
    ],
  };

  const review = normalizeExtractedMenu(raw, {
    defaultCurrency: 'USD',
    existingCategories: [{ id: 'c-existing', name: 'Starters' }],
    existingItems: [{ categoryId: 'c-existing', name: 'Dal Tadka' }],
  });

  assert.equal(review.restaurantName, 'Spice Garden');
  assert.equal(review.categories.length, 1);
  assert.equal(review.categories[0].items.length, 4);
  assert.equal(review.categories[0].items[0].description, '');
  assert.equal(review.categories[0].items[0].price, 280);
  assert.equal(review.categories[0].items[0].currency, 'USD');

  // Duplicate in scan
  assert.equal(review.categories[0].items[1].isPossibleDuplicate, true);
  assert.equal(review.categories[0].items[1].duplicateSource, 'scan');
  assert.equal(review.categories[0].items[1].included, false);

  // Market Price -> null (never 0)
  assert.equal(review.categories[0].items[2].price, null);
  assert.equal(review.categories[0].items[2].needsReview, true);

  // Duplicate against existing Firestore menu item
  assert.equal(review.categories[0].items[3].isPossibleDuplicate, true);
  assert.equal(review.categories[0].items[3].duplicateSource, 'existing');
  assert.equal(review.categories[0].items[3].included, false);
  assert.equal(review.categories[0].items[3].isVegetarian, null);

  assert.equal(review.qualityWarning, POOR_QUALITY_WARNING);

  const summary = computeImportSummary(review);
  assert.deepEqual(summary, {
    categoriesCount: 1,
    itemsCount: 2,
    variantsCount: 1,
    addOnsCount: 1,
    flaggedCount: 1,
    duplicateCount: 2,
    missingPriceCount: 1,
  });
});
