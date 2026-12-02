export const DEFAULT_RESTAURANT_CONFIG = {
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  country: 'India',
  isPublished: true,
  isOpen: true,
} as const;

export const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR (₹) — Indian Rupee' },
  { value: 'USD', label: 'USD ($) — US Dollar' },
  { value: 'EUR', label: 'EUR (€) — Euro' },
  { value: 'GBP', label: 'GBP (£) — British Pound' },
  { value: 'AED', label: 'AED — UAE Dirham' },
  { value: 'SGD', label: 'SGD (S$) — Singapore Dollar' },
] as const;

export const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+05:30)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+04:00)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT, UTC+08:00)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'America/New_York', label: 'America/New_York (ET)' },
] as const;

export const MENU_TAG_SUGGESTIONS = [
  'Bestseller',
  'Chef Special',
  'New',
  'Spicy',
  'Healthy',
] as const;

export const IMAGE_UPLOAD_CONSTRAINTS = {
  ALLOWED_TYPES: ['image/jpeg', 'image/png', 'image/webp'] as const,
  MAX_SIZE_BYTES: 5 * 1024 * 1024, // 5 MB
  ACCEPT_ATTR: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
};

export const MENU_SCAN_CONSTRAINTS = {
  ALLOWED_TYPES: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ] as const,
  MAX_SIZE_BYTES: 12 * 1024 * 1024, // 12 MB
  ACCEPT_ATTR: '.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf',
};

/**
 * Synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  SLUG_PATTERN: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  USER_NAME_MIN: 1,
  USER_NAME_MAX: 100,
  EMAIL_MAX: 254,
  PASSWORD_MIN: 8,
  RESTAURANT_NAME_MIN: 2,
  RESTAURANT_NAME_MAX: 100,
  SLUG_MIN: 2,
  SLUG_MAX: 80,
  DESCRIPTION_MAX: 500,
  URL_MAX: 1000,
  PHONE_MAX: 30,
  ADDRESS_MAX: 300,
  CITY_MAX: 100,
  STATE_MAX: 100,
  COUNTRY_MAX: 100,
  CURRENCY_MIN: 3,
  CURRENCY_MAX: 10,
  TIMEZONE_MIN: 2,
  TIMEZONE_MAX: 64,
  CATEGORY_NAME_MAX: 80,
  CATEGORY_DESC_MAX: 300,
  ITEM_NAME_MAX: 120,
  ITEM_DESC_MAX: 500,
  MAX_PRICE: 1000000,
  MAX_VARIANTS: 15,
  MAX_ADDONS: 30,
  MAX_TAGS: 10,
  TAG_MAX_LEN: 40,
} as const;
