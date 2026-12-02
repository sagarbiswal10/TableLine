import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCartItem,
  calculateItemTotal,
  calculateItemUnitPrice,
  computeCartTotals,
  validateItemSelections,
} from './cartPricing';

describe('cartPricing', () => {
  it('calculates unit price and total accurately with variants, add-ons, and quantity', () => {
    const unit = calculateItemUnitPrice(
      240,
      [{ groupId: 'size', groupName: 'Size', optionName: 'Large', price: 60 }],
      [
        { id: 'cheese', name: 'Extra Cheese', price: 45 },
        { id: 'olives', name: 'Olives', price: 30 },
      ]
    );
    assert.equal(unit, 375);

    const total = calculateItemTotal(
      240,
      [{ groupId: 'size', groupName: 'Size', optionName: 'Large', price: 60 }],
      [{ id: 'cheese', name: 'Extra Cheese', price: 45 }],
      3
    );
    assert.equal(total, 1035);
  });

  it('enforces minimum quantity of 1 and handles floating-point rounding cleanly', () => {
    const total = calculateItemTotal(
      10.1,
      [{ groupId: 'v', groupName: 'V', optionName: 'A', price: 0.2 }],
      [],
      0
    );
    assert.equal(total, 10.3);
  });

  it('validates required variant groups and required add-ons', () => {
    const item = {
      variants: [
        {
          id: 'size',
          name: 'Size',
          required: true,
          options: [
            { name: 'Regular', price: 0 },
            { name: 'Large', price: 50 },
          ],
        },
      ],
      addOns: [
        { id: 'dip', name: 'House Dip', price: 20, required: true },
        { id: 'spice', name: 'Chili Oil', price: 15, required: false },
      ],
    };

    const invalidMissingVariant = validateItemSelections(item, {}, new Set(['dip']));
    assert.equal(invalidMissingVariant.valid, false);
    assert.deepEqual(invalidMissingVariant.missingVariantGroups, ['Size']);

    const invalidMissingAddOn = validateItemSelections(item, { size: 'Large' }, new Set());
    assert.equal(invalidMissingAddOn.valid, false);
    assert.deepEqual(invalidMissingAddOn.missingAddOns, ['House Dip']);

    const validResult = validateItemSelections(item, { size: 'Large' }, new Set(['dip']));
    assert.equal(validResult.valid, true);
    assert.equal(validResult.errorMessage, null);
  });

  it('builds deterministic cart items and computes cart totals', () => {
    const itemA = buildCartItem(
      { id: 'dish-1', name: 'Margherita', imageUrl: '', price: 300 },
      [{ groupId: 'size', groupName: 'Size', optionName: 'Medium', price: 50 }],
      [{ id: 'basil', name: 'Fresh Basil', price: 25 }],
      2,
      'Extra crispy'
    );

    const itemB = buildCartItem(
      { id: 'dish-2', name: 'Cold Brew', imageUrl: '', price: 180 },
      [],
      [],
      1
    );

    assert.equal(itemA.unitPrice, 375);
    assert.equal(itemA.lineTotal, 750);

    const totals = computeCartTotals([itemA, itemB]);
    assert.equal(totals.totalItemCount, 3);
    assert.equal(totals.subtotal, 930);
  });
});
