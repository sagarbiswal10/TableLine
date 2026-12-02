import { DEFAULT_RESTAURANT_CONFIG, VALIDATION_LIMITS } from '../constants/defaults';
import type { CreateRestaurantInput } from '../types/models';
import { generateSlug, isValidSlug } from './slug';

export interface ValidationErrors {
  [field: string]: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginForm(email: string, password: string): ValidationErrors {
  const errors: ValidationErrors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > VALIDATION_LIMITS.EMAIL_MAX) {
    errors.email = 'Enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  }

  return errors;
}

export function validateRegisterForm(
  name: string,
  email: string,
  password: string,
  confirmPassword: string
): ValidationErrors {
  const errors: ValidationErrors = {};
  const trimmedName = name.trim();
  const trimmedEmail = email.trim();

  if (!trimmedName) {
    errors.name = 'Full name is required.';
  } else if (trimmedName.length > VALIDATION_LIMITS.USER_NAME_MAX) {
    errors.name = `Name must be ${VALIDATION_LIMITS.USER_NAME_MAX} characters or fewer.`;
  }

  if (!trimmedEmail) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > VALIDATION_LIMITS.EMAIL_MAX) {
    errors.email = 'Enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (password.length < VALIDATION_LIMITS.PASSWORD_MIN) {
    errors.password = `Password must be at least ${VALIDATION_LIMITS.PASSWORD_MIN} characters.`;
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

export function validateCreateRestaurantInput(input: CreateRestaurantInput): ValidationErrors {
  const errors: ValidationErrors = {};
  const name = input.name.trim();
  const resolvedSlug = input.slug?.trim() ? generateSlug(input.slug) : generateSlug(name);

  if (!name) {
    errors.name = 'Restaurant name is required.';
  } else if (name.length < VALIDATION_LIMITS.RESTAURANT_NAME_MIN) {
    errors.name = `Restaurant name must be at least ${VALIDATION_LIMITS.RESTAURANT_NAME_MIN} characters.`;
  } else if (name.length > VALIDATION_LIMITS.RESTAURANT_NAME_MAX) {
    errors.name = `Restaurant name must be ${VALIDATION_LIMITS.RESTAURANT_NAME_MAX} characters or fewer.`;
  }

  if (!resolvedSlug || !isValidSlug(resolvedSlug)) {
    errors.slug =
      'Menu URL slug must be 2–80 characters using lowercase letters, numbers, and hyphens.';
  }

  if (input.description && input.description.trim().length > VALIDATION_LIMITS.DESCRIPTION_MAX) {
    errors.description = `Description must be ${VALIDATION_LIMITS.DESCRIPTION_MAX} characters or fewer.`;
  }

  if (input.email && input.email.trim().length > 0 && !EMAIL_REGEX.test(input.email.trim())) {
    errors.email = 'Enter a valid contact email address.';
  }

  if (input.phone && input.phone.trim().length > VALIDATION_LIMITS.PHONE_MAX) {
    errors.phone = `Phone must be ${VALIDATION_LIMITS.PHONE_MAX} characters or fewer.`;
  }

  if (input.city && input.city.trim().length > VALIDATION_LIMITS.CITY_MAX) {
    errors.city = `City must be ${VALIDATION_LIMITS.CITY_MAX} characters or fewer.`;
  }

  return errors;
}

function clampString(value: string | undefined, maxLength: number): string {
  return (value ?? '').trim().slice(0, maxLength);
}

/**
 * Produces normalized, blueprint-safe field values for restaurant creation.
 */
export function sanitizeCreateRestaurantInput(input: CreateRestaurantInput) {
  const name = clampString(input.name, VALIDATION_LIMITS.RESTAURANT_NAME_MAX);
  const slug = input.slug?.trim() ? generateSlug(input.slug) : generateSlug(name);

  return {
    name,
    slug,
    description: clampString(input.description, VALIDATION_LIMITS.DESCRIPTION_MAX),
    logoUrl: '',
    coverImageUrl: '',
    phone: clampString(input.phone, VALIDATION_LIMITS.PHONE_MAX),
    email: clampString(input.email, VALIDATION_LIMITS.EMAIL_MAX),
    address: clampString(input.address, VALIDATION_LIMITS.ADDRESS_MAX),
    city: clampString(input.city, VALIDATION_LIMITS.CITY_MAX),
    state: clampString(input.state, VALIDATION_LIMITS.STATE_MAX),
    country:
      clampString(input.country, VALIDATION_LIMITS.COUNTRY_MAX) ||
      DEFAULT_RESTAURANT_CONFIG.country,
    currency:
      clampString(input.currency, VALIDATION_LIMITS.CURRENCY_MAX) ||
      DEFAULT_RESTAURANT_CONFIG.currency,
    timezone:
      clampString(input.timezone, VALIDATION_LIMITS.TIMEZONE_MAX) ||
      DEFAULT_RESTAURANT_CONFIG.timezone,
    isPublished: DEFAULT_RESTAURANT_CONFIG.isPublished,
    isOpen: DEFAULT_RESTAURANT_CONFIG.isOpen,
  };
}
