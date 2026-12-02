import test from 'node:test';
import assert from 'node:assert/strict';
import { appendSlugSuffix, generateSlug, isValidSlug } from './slug';

test('generateSlug normalizes spaces, casing, punctuation, and ampersands', () => {
  assert.equal(generateSlug('The Food Corner'), 'the-food-corner');
  assert.equal(generateSlug('  Spice & Grill Café!!  '), 'spice-and-grill-cafe');
  assert.equal(generateSlug('ABC---Bistro___24'), 'abc-bistro-24');
});

test('generateSlug handles diacritics and enforces max length without trailing hyphens', () => {
  assert.equal(generateSlug('Crème Brûlée Kitchen'), 'creme-brulee-kitchen');
  const longName = 'A very long restaurant name '.repeat(6);
  const slug = generateSlug(longName);
  assert.ok(slug.length <= 80);
  assert.ok(!slug.endsWith('-'));
  assert.equal(isValidSlug(slug), true);
});

test('isValidSlug rejects invalid lengths, uppercase, spaces, and edge hyphens', () => {
  assert.equal(isValidSlug('a'), false);
  assert.equal(isValidSlug('Abc-Cafe'), false);
  assert.equal(isValidSlug('-leading'), false);
  assert.equal(isValidSlug('trailing-'), false);
  assert.equal(isValidSlug('double--hyphen'), false);
  assert.equal(isValidSlug('the-food-corner'), true);
});

test('appendSlugSuffix keeps combined slug valid and within 80 characters', () => {
  assert.equal(appendSlugSuffix('the-food-corner', 2), 'the-food-corner-2');
  const base = 'a'.repeat(79);
  const suffixed = appendSlugSuffix(base, '104');
  assert.ok(suffixed.length <= 80);
  assert.equal(isValidSlug(suffixed), true);
});
