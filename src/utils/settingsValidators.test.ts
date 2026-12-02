import assert from 'node:assert/strict';
import test from 'node:test';
import { UserRole } from '../constants/roles';
import {
  normalizeOptionalUrl,
  validateGeneralSettings,
  validateStaffFormInput,
} from './settingsValidators';

test('validateGeneralSettings accepts valid restaurant details and rejects invalid fields', () => {
  const valid = validateGeneralSettings({
    name: 'Saffron Hearth',
    slug: 'saffron-hearth',
    description: 'Modern wood-fired dining.',
    phone: '+91 98765 43210',
    email: 'hello@saffronhearth.in',
    website: 'saffronhearth.in',
    whatsapp: '+91 98765 43210',
    address: '42 Indiranagar 100 Feet Road',
    addressLine2: '2nd Floor',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    country: 'India',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
  });
  assert.deepEqual(valid, {});

  const invalid = validateGeneralSettings({
    name: 'A',
    slug: 'INVALID SLUG!!',
    description: 'ok',
    phone: '123',
    email: 'not-an-email',
    website: 'ftp://bad-protocol.example',
    whatsapp: 'xx',
    address: '',
    addressLine2: '',
    city: '',
    state: '',
    pincode: '!',
    country: 'India',
    currency: 'I',
    timezone: 'Not/A_Zone',
  });
  assert.ok(invalid.name);
  assert.ok(invalid.email);
  assert.ok(invalid.phone);
  assert.ok(invalid.website);
  assert.ok(invalid.whatsapp);
  assert.ok(invalid.pincode);
  assert.ok(invalid.currency);
  assert.ok(invalid.timezone);

  assert.equal(normalizeOptionalUrl('saffronhearth.in'), 'https://saffronhearth.in');
});

test('validateStaffFormInput validates name, email, phone, and prevents OWNER assignment', () => {
  assert.deepEqual(
    validateStaffFormInput({
      name: 'Rahul Sharma',
      email: 'rahul@example.com',
      phone: '+91 9876543210',
      role: UserRole.MANAGER,
    }),
    {}
  );

  const errs = validateStaffFormInput({
    name: 'R',
    email: 'bad-email',
    phone: '12',
    role: UserRole.OWNER,
  });
  assert.ok(errs.name);
  assert.ok(errs.email);
  assert.ok(errs.phone);
  assert.ok(errs.role);
});
