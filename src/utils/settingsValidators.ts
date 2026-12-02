import { VALIDATION_LIMITS } from '../constants/defaults';
import { UserRole } from '../constants/roles';
import type { GeneralSettingsInput } from '../types/models';
import { isValidIanaTimezone } from '../services/restaurantStatusService';
import { generateSlug, isValidSlug } from './slug';

export type GeneralSettingsErrors = Partial<Record<keyof GeneralSettingsInput, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+]?[\d\s\-()]{7,20}$/;
const PINCODE_PATTERN = /^[a-zA-Z0-9\s-]{3,12}$/;

export function isValidOptionalUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > VALIDATION_LIMITS.URL_MAX) return false;
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return false;
  }
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.includes('.')
    );
  } catch {
    return false;
  }
}

export function normalizeOptionalUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed.slice(0, VALIDATION_LIMITS.URL_MAX);
  }
  return `https://${trimmed}`.slice(0, VALIDATION_LIMITS.URL_MAX);
}

export function validateGeneralSettings(
  input: GeneralSettingsInput
): GeneralSettingsErrors {
  const errors: GeneralSettingsErrors = {};

  const cleanName = input.name.trim();
  if (cleanName.length < VALIDATION_LIMITS.RESTAURANT_NAME_MIN) {
    errors.name = `Restaurant name must be at least ${VALIDATION_LIMITS.RESTAURANT_NAME_MIN} characters.`;
  } else if (cleanName.length > VALIDATION_LIMITS.RESTAURANT_NAME_MAX) {
    errors.name = `Restaurant name must be ${VALIDATION_LIMITS.RESTAURANT_NAME_MAX} characters or fewer.`;
  }

  const normalizedSlug = generateSlug(input.slug);
  if (!isValidSlug(normalizedSlug)) {
    errors.slug =
      'Slug must be 2–80 characters using lowercase letters, numbers, and single hyphens.';
  }

  if (input.description.trim().length > VALIDATION_LIMITS.DESCRIPTION_MAX) {
    errors.description = `Description must be ${VALIDATION_LIMITS.DESCRIPTION_MAX} characters or fewer.`;
  }

  const cleanPhone = input.phone.trim();
  if (cleanPhone && (!PHONE_PATTERN.test(cleanPhone) || cleanPhone.length > VALIDATION_LIMITS.PHONE_MAX)) {
    errors.phone = 'Enter a valid phone number (7–20 digits).';
  }

  const cleanEmail = input.email.trim();
  if (cleanEmail && (!EMAIL_PATTERN.test(cleanEmail) || cleanEmail.length > VALIDATION_LIMITS.EMAIL_MAX)) {
    errors.email = 'Enter a valid contact email address.';
  }

  if (input.website.trim() && !isValidOptionalUrl(input.website)) {
    errors.website = 'Enter a valid website URL (e.g. https://yourrestaurant.com).';
  }

  const cleanWhatsapp = input.whatsapp.trim();
  if (
    cleanWhatsapp &&
    !PHONE_PATTERN.test(cleanWhatsapp) &&
    !isValidOptionalUrl(cleanWhatsapp)
  ) {
    errors.whatsapp = 'Enter a valid WhatsApp phone number or wa.me link.';
  }

  if (input.address.trim().length > VALIDATION_LIMITS.ADDRESS_MAX) {
    errors.address = `Address must be ${VALIDATION_LIMITS.ADDRESS_MAX} characters or fewer.`;
  }

  if (input.addressLine2.trim().length > 200) {
    errors.addressLine2 = 'Address Line 2 must be 200 characters or fewer.';
  }

  if (input.city.trim().length > VALIDATION_LIMITS.CITY_MAX) {
    errors.city = `City must be ${VALIDATION_LIMITS.CITY_MAX} characters or fewer.`;
  }

  if (input.state.trim().length > VALIDATION_LIMITS.STATE_MAX) {
    errors.state = `State must be ${VALIDATION_LIMITS.STATE_MAX} characters or fewer.`;
  }

  const cleanPincode = input.pincode.trim();
  if (cleanPincode && !PINCODE_PATTERN.test(cleanPincode)) {
    errors.pincode = 'Enter a valid pincode / postal code.';
  }

  if (input.country.trim().length > VALIDATION_LIMITS.COUNTRY_MAX) {
    errors.country = `Country must be ${VALIDATION_LIMITS.COUNTRY_MAX} characters or fewer.`;
  }

  const cleanCurrency = input.currency.trim();
  if (
    cleanCurrency.length < VALIDATION_LIMITS.CURRENCY_MIN ||
    cleanCurrency.length > VALIDATION_LIMITS.CURRENCY_MAX
  ) {
    errors.currency = 'Select a valid currency.';
  }

  const cleanTimezone = input.timezone.trim();
  if (!isValidIanaTimezone(cleanTimezone)) {
    errors.timezone = 'Select a valid timezone.';
  }

  return errors;
}

export interface StaffFormInput {
  name: string;
  email: string;
  phone: string;
  role: UserRole;
}

export type StaffFormErrors = Partial<Record<keyof StaffFormInput, string>>;

export function validateStaffFormInput(input: StaffFormInput): StaffFormErrors {
  const errors: StaffFormErrors = {};

  const cleanName = input.name.trim();
  if (cleanName.length < 2) {
    errors.name = 'Staff name must be at least 2 characters.';
  } else if (cleanName.length > VALIDATION_LIMITS.USER_NAME_MAX) {
    errors.name = `Staff name must be ${VALIDATION_LIMITS.USER_NAME_MAX} characters or fewer.`;
  }

  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !EMAIL_PATTERN.test(cleanEmail) || cleanEmail.length > VALIDATION_LIMITS.EMAIL_MAX) {
    errors.email = 'Enter a valid email address.';
  }

  const cleanPhone = input.phone.trim();
  if (cleanPhone && (!PHONE_PATTERN.test(cleanPhone) || cleanPhone.length > VALIDATION_LIMITS.PHONE_MAX)) {
    errors.phone = 'Enter a valid phone number.';
  }

  if (input.role === UserRole.OWNER) {
    errors.role = 'Owner role cannot be assigned when adding staff.';
  }

  return errors;
}
