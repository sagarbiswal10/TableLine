import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice, parseNumericPrice } from './currency';

test('formatPrice formats INR whole numbers and decimals cleanly', () => {
  assert.equal(formatPrice(180, 'INR'), '₹180');
  assert.equal(formatPrice(1250, 'INR'), '₹1,250');
  assert.equal(formatPrice(180.5, 'INR'), '₹180.50');
  assert.equal(formatPrice(0, 'INR'), '₹0');
});

test('parseNumericPrice converts clean numeric strings and rejects invalid inputs', () => {
  assert.equal(parseNumericPrice('280'), 280);
  assert.equal(parseNumericPrice(' 1,250.50 '), 1250.5);
  assert.equal(Number.isNaN(parseNumericPrice('-50')), true);
  assert.equal(Number.isNaN(parseNumericPrice('₹280')), true);
  assert.equal(Number.isNaN(parseNumericPrice('')), true);
});
