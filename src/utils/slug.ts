import { VALIDATION_LIMITS } from '../constants/defaults';

/**
 * Generates a lowercase, URL-safe, stable slug from a restaurant name or custom input.
 */
export function generateSlug(input: string): string {
  const normalized = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  return normalized.slice(0, VALIDATION_LIMITS.SLUG_MAX).replace(/-+$/g, '');
}

/**
 * Validates whether a slug conforms to the blueprint and Firestore rules constraints.
 */
export function isValidSlug(slug: string): boolean {
  if (typeof slug !== 'string') return false;
  if (slug.length < VALIDATION_LIMITS.SLUG_MIN || slug.length > VALIDATION_LIMITS.SLUG_MAX) {
    return false;
  }
  return VALIDATION_LIMITS.SLUG_PATTERN.test(slug);
}

/**
 * Appends a numeric or alphanumeric suffix to a base slug while staying within max length.
 */
export function appendSlugSuffix(baseSlug: string, suffix: string | number): string {
  const cleanBase = generateSlug(baseSlug) || 'restaurant';
  const cleanSuffix = String(suffix)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

  if (!cleanSuffix) return cleanBase;

  const maxBaseLength = VALIDATION_LIMITS.SLUG_MAX - cleanSuffix.length - 1;
  const trimmedBase = cleanBase.slice(0, Math.max(1, maxBaseLength)).replace(/-+$/g, '');
  return `${trimmedBase}-${cleanSuffix}`;
}
