import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { MenuItem } from '../types/models';
import {
  generateHumanOrderNumber,
  generateIdempotencyKey,
  generateOrderAccessToken,
  recalculateAndValidateOrderItems,
  sanitizeOrderText,
  validateCustomerName,
  validateIndianPhone,
} from './orderUtils';

function makeMenuItem(overrides: Partial<MenuItem> = {}): MenuItem {
  return {
    id: 'item-1',
    restaurantId: 'rest-1',
    categoryId: 'cat-1',
    name: 'Paneer Tikka',
    description: 'Chargrilled cottage cheese',
    price: 280,
    imageUrl: '',
    isVegetarian: true,
    isVegan: false,
    isSpicy: false,
    isAvailable: true,
    isPublished: true,
    featured: false,
    sortOrder: 10,
    variants: [
      {
        id: 'size',
        name: 'Portion',
        required: true,
        options: [
          { name: 'Regular', price: 0 },
          { name: 'Large', price: 100 },
        ],
      },
    ],
    addOns: [
      { id: 'mint', name: 'Extra Mint Chutney', price: 30, required: false },
      { id: 'cheese', name: 'Extra Cheese', price: 50, required: false },
    ],
    tags: [],
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

describe('orderUtils validation & sanitization', () => {
  it('sanitizes HTML tags and unsafe characters from notes', () => {
    assert.equal(
      sanitizeOrderText('  <b>Less</b> <script>alert(1)</script> spicy  '),
      'Less alert(1) spicy'
    );
    assert.equal(sanitizeOrderText('Normal note\nwith   spaces'), 'Normal note with spaces');
  });

  it('validates customer name with clear error message', () => {
    assert.equal(validateCustomerName('').valid, false);
    assert.equal(validateCustomerName(' ').error, 'Please enter your name.');
    const ok = validateCustomerName('  Aarav Sharma ');
    assert.equal(ok.valid, true);
    assert.equal(ok.normalized, 'Aarav Sharma');
  });

  it('validates Indian mobile numbers across common formats', () => {
    const plain = validateIndianPhone('9876543210');
    assert.equal(plain.valid, true);
    assert.equal(plain.normalized, '+919876543210');

    const withCode = validateIndianPhone('+91 98765-43210');
    assert.equal(withCode.valid, true);
    assert.equal(withCode.normalized, '+919876543210');

    const withZero = validateIndianPhone('09876543210');
    assert.equal(withZero.valid, true);
    assert.equal(withZero.normalized, '+919876543210');

    assert.equal(validateIndianPhone('1234567890').valid, false);
    assert.equal(validateIndianPhone('98765').error, 'Please enter a valid mobile number.');
    assert.equal(validateIndianPhone('98765abcde').valid, false);
  });

  it('generates opaque order tokens, idempotency keys, and human order numbers', () => {
    const token = generateOrderAccessToken();
    assert.equal(token.length, 32);
    assert.match(token, /^[a-zA-Z0-9]+$/);

    const key = generateIdempotencyKey();
    assert.ok(key.startsWith('req_'));
    assert.ok(key.length >= 28);

    const ordNum = generateHumanOrderNumber();
    assert.match(ordNum, /^ORD-\d{5}$/);
  });
});

describe('recalculateAndValidateOrderItems (trusted pricing & availability)', () => {
  it('recalculates exact totals from authoritative menu items and ignores tampered client prices', () => {
    const item = makeMenuItem();
    const map = new Map([[item.id, item]]);

    const res = recalculateAndValidateOrderItems(
      'rest-1',
      [
        {
          menuItemId: 'item-1',
          quantity: 2,
          selectedVariants: [{ groupId: 'size', optionName: 'Large' }],
          selectedAddOns: [{ id: 'cheese' }],
          specialInstructions: 'Less spicy',
          displayedUnitPrice: 430, // 280 + 100 + 50
        },
      ],
      map,
      { expectedSubtotal: 860 }
    );

    assert.equal(res.ok, true);
    assert.equal(res.subtotal, 860);
    assert.equal(res.tax, 0);
    assert.equal(res.serviceCharge, 0);
    assert.equal(res.total, 860);
    assert.equal(res.validatedItems[0].variant?.name, 'Large');
    assert.equal(res.validatedItems[0].variant?.price, 100);
    assert.equal(res.validatedItems[0].addOns[0].name, 'Extra Cheese');
  });

  it('detects price changes and returns updated authoritative prices without charging old price', () => {
    const item = makeMenuItem({ price: 320 }); // increased from 280 -> 320
    const map = new Map([[item.id, item]]);

    const res = recalculateAndValidateOrderItems(
      'rest-1',
      [
        {
          menuItemId: 'item-1',
          quantity: 1,
          selectedVariants: [{ groupId: 'size', optionName: 'Regular' }],
          selectedAddOns: [],
          displayedUnitPrice: 280,
        },
      ],
      map,
      { expectedSubtotal: 280 }
    );

    assert.equal(res.ok, false);
    assert.equal(res.code, 'PRICE_CHANGED');
    assert.equal(res.message, 'Some item prices have changed.');
    assert.equal(res.subtotal, 320);
    assert.equal(res.total, 320);
    assert.equal(res.refreshedCartItems[0].unitPrice, 320);
  });

  it('blocks orders containing unavailable, unpublished, or cross-restaurant items', () => {
    const unavailable = makeMenuItem({ isAvailable: false });
    const map = new Map([[unavailable.id, unavailable]]);

    const res = recalculateAndValidateOrderItems(
      'rest-1',
      [
        {
          menuItemId: 'item-1',
          name: 'Paneer Tikka',
          quantity: 1,
          selectedVariants: [{ groupId: 'size', optionName: 'Regular' }],
        },
      ],
      map
    );

    assert.equal(res.ok, false);
    assert.equal(res.code, 'ITEM_UNAVAILABLE');
    assert.equal(res.message, 'Paneer Tikka is currently unavailable.');

    const otherRestaurant = makeMenuItem({ restaurantId: 'rest-other' });
    const crossRes = recalculateAndValidateOrderItems(
      'rest-1',
      [{ menuItemId: 'item-1', name: 'Paneer Tikka', quantity: 1 }],
      new Map([[otherRestaurant.id, otherRestaurant]])
    );
    assert.equal(crossRes.ok, false);
    assert.equal(crossRes.code, 'ITEM_UNAVAILABLE');
  });

  it('rejects missing required variants and forged add-ons', () => {
    const item = makeMenuItem();
    const map = new Map([[item.id, item]]);

    const missingVariant = recalculateAndValidateOrderItems(
      'rest-1',
      [{ menuItemId: 'item-1', quantity: 1, selectedVariants: [] }],
      map
    );
    assert.equal(missingVariant.ok, false);
    assert.equal(missingVariant.code, 'INVALID_SELECTION');

    const fakeAddOn = recalculateAndValidateOrderItems(
      'rest-1',
      [
        {
          menuItemId: 'item-1',
          quantity: 1,
          selectedVariants: [{ groupId: 'size', optionName: 'Regular' }],
          selectedAddOns: [{ id: 'forged-addon' }],
        },
      ],
      map
    );
    assert.equal(fakeAddOn.ok, false);
    assert.equal(fakeAddOn.code, 'INVALID_SELECTION');
  });

  it('produces order item snapshots with itemTotal and required Firestore rule fields', () => {
    const item = makeMenuItem();
    const map = new Map([[item.id, item]]);

    const res = recalculateAndValidateOrderItems(
      'rest-1',
      [
        {
          menuItemId: 'item-1',
          quantity: 3,
          selectedVariants: [{ groupId: 'size', optionName: 'Regular' }],
          selectedAddOns: [{ id: 'mint' }],
          displayedUnitPrice: 310,
        },
      ],
      map,
      { expectedSubtotal: 930 }
    );

    assert.equal(res.ok, true);
    const snap = res.validatedItems[0];
    assert.equal(typeof snap.menuItemId, 'string');
    assert.ok(snap.menuItemId.length >= 1);
    assert.equal(typeof snap.name, 'string');
    assert.ok(snap.name.length >= 1);
    assert.equal(Number.isInteger(snap.quantity), true);
    assert.equal(snap.quantity, 3);
    assert.equal(snap.unitPrice, 310);
    assert.equal(snap.itemTotal, 930);
    assert.equal(res.total, res.subtotal + res.tax + res.serviceCharge);
  });
});

