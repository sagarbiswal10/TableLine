import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractJsonFromAiResponse,
  hasExtractedMenuItems,
  mergeRawMenuExtractions,
  parseMenuPrice,
} from './menuScannerParser';

test('parseMenuPrice converts currency strings to clean numbers and maps Market Price to null', () => {
  assert.equal(parseMenuPrice(220), 220);
  assert.equal(parseMenuPrice('₹220'), 220);
  assert.equal(parseMenuPrice('Rs. 220'), 220);
  assert.equal(parseMenuPrice('INR 220'), 220);
  assert.equal(parseMenuPrice('220/-'), 220);
  assert.equal(parseMenuPrice('₹1,250.50'), 1250.5);
  assert.equal(parseMenuPrice('$14.95'), 14.95);

  assert.equal(parseMenuPrice('Market Price'), null);
  assert.equal(parseMenuPrice('M.P.'), null);
  assert.equal(parseMenuPrice('Seasonal'), null);
  assert.equal(parseMenuPrice(''), null);
  assert.equal(parseMenuPrice(null), null);
  assert.equal(parseMenuPrice(undefined), null);
  assert.equal(parseMenuPrice(-10), null);
});

test('extractJsonFromAiResponse handles raw JSON, markdown fences, and explanatory text safely', () => {
  const clean = extractJsonFromAiResponse('{"restaurantName":"Spice Hub","categories":[]}');
  assert.equal(clean.ok, true);
  if (clean.ok) {
    assert.equal(clean.data.restaurantName, 'Spice Hub');
  }

  const fenced = extractJsonFromAiResponse(
    '```json\n{"restaurantName":"Cafe Verde","categories":[{"name":"Starters","items":[{"name":"Paneer Tikka","price":220}]}]}\n```'
  );
  assert.equal(fenced.ok, true);
  if (fenced.ok) {
    assert.equal(fenced.data.restaurantName, 'Cafe Verde');
  }

  const withProse = extractJsonFromAiResponse(
    'Here is the extracted menu JSON:\n{"restaurantName":"Bistro {1}","categories":[]}\nHope this helps!'
  );
  assert.equal(withProse.ok, true);
  if (withProse.ok) {
    assert.equal(withProse.data.restaurantName, 'Bistro {1}');
  }

  const broken = extractJsonFromAiResponse('Sorry, I cannot read this image.');
  assert.equal(broken.ok, false);
});

test('hasExtractedMenuItems distinguishes real menus from empty scans', () => {
  assert.equal(hasExtractedMenuItems({ categories: [] }), false);
  assert.equal(hasExtractedMenuItems({ categories: [{ name: 'Starters', items: [] }] }), false);
  assert.equal(
    hasExtractedMenuItems({
      categories: [{ name: 'Starters', items: [{ name: 'Paneer Tikka', price: 220 }] }],
    }),
    true
  );
});

test('mergeRawMenuExtractions combines multi-page menu results while preserving categories', () => {
  const merged = mergeRawMenuExtractions([
    {
      restaurantName: 'Royal Kitchen',
      categories: [
        { name: 'Starters', items: [{ name: 'Paneer Tikka', price: 220 }] },
      ],
    },
    {
      restaurantName: '',
      categories: [
        { name: 'starters', items: [{ name: 'Veg Manchurian', price: 180 }] },
        { name: 'Main Course', items: [{ name: 'Dal Tadka', price: 180 }] },
      ],
    },
  ]);

  assert.equal(merged.restaurantName, 'Royal Kitchen');
  const cats = merged.categories as Array<{ name: string; items: unknown[] }>;
  assert.equal(cats.length, 2);
  assert.equal(cats[0].name, 'Starters');
  assert.equal(cats[0].items.length, 2);
  assert.equal(cats[1].name, 'Main Course');
  assert.equal(cats[1].items.length, 1);
});
