import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeCreateRestaurantInput,
  validateCreateRestaurantInput,
  validateLoginForm,
  validateRegisterForm,
} from './validators';

test('validateLoginForm catches missing and malformed fields', () => {
  const empty = validateLoginForm('', '');
  assert.ok(empty.email);
  assert.ok(empty.password);

  const badEmail = validateLoginForm('not-an-email', 'secret123');
  assert.ok(badEmail.email);
  assert.equal(badEmail.password, undefined);

  const ok = validateLoginForm('owner@cafe.in', 'secret123');
  assert.deepEqual(ok, {});
});

test('validateRegisterForm enforces password length and confirmation match', () => {
  const errors = validateRegisterForm('Aarav', 'aarav@cafe.in', 'short', 'different');
  assert.ok(errors.password);
  assert.ok(errors.confirmPassword);

  const valid = validateRegisterForm('Aarav Mehta', 'aarav@cafe.in', 'StrongPass123', 'StrongPass123');
  assert.deepEqual(valid, {});
});

test('validateCreateRestaurantInput validates name, slug, and optional email', () => {
  const missing = validateCreateRestaurantInput({ name: '' });
  assert.ok(missing.name);
  assert.ok(missing.slug);

  const badEmail = validateCreateRestaurantInput({ name: 'The Food Corner', email: 'bad' });
  assert.ok(badEmail.email);

  const valid = validateCreateRestaurantInput({ name: 'The Food Corner', city: 'Bengaluru' });
  assert.deepEqual(valid, {});
});

test('sanitizeCreateRestaurantInput applies India defaults (INR, Asia/Kolkata) and trims values', () => {
  const sanitized = sanitizeCreateRestaurantInput({
    name: '  Saffron House  ',
    city: '  Mumbai ',
  });

  assert.equal(sanitized.name, 'Saffron House');
  assert.equal(sanitized.slug, 'saffron-house');
  assert.equal(sanitized.city, 'Mumbai');
  assert.equal(sanitized.country, 'India');
  assert.equal(sanitized.currency, 'INR');
  assert.equal(sanitized.timezone, 'Asia/Kolkata');
  assert.equal(sanitized.isPublished, true);
  assert.equal(sanitized.isOpen, true);
});
