import {
  IMAGE_UPLOAD_CONSTRAINTS,
  MENU_SCAN_CONSTRAINTS,
  VALIDATION_LIMITS,
} from '../constants/defaults';
import type {
  ExtractedMenuReview,
  ExtractedReviewCategory,
  ExtractedReviewItem,
  MenuCategory,
  MenuFilterType,
  MenuItem,
  MenuItemAddOn,
  MenuItemVariantGroup,
} from '../types/models';
import { parseMenuPrice } from './menuScannerParser';

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateImageUploadFile(file: {
  type: string;
  size: number;
  name?: string;
}): FileValidationResult {
  if (!file) {
    return { valid: false, error: 'Please select an image file to upload.' };
  }
  const allowed: readonly string[] = IMAGE_UPLOAD_CONSTRAINTS.ALLOWED_TYPES;
  if (!allowed.includes(file.type)) {
    return { valid: false, error: 'Please upload a JPG, PNG, or WEBP image.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected image file is empty.' };
  }
  if (file.size > IMAGE_UPLOAD_CONSTRAINTS.MAX_SIZE_BYTES) {
    return { valid: false, error: 'Image file size must be 5 MB or smaller.' };
  }
  return { valid: true };
}

export function validateMenuScanFile(file: {
  type: string;
  size: number;
  name?: string;
}): FileValidationResult {
  if (!file) {
    return { valid: false, error: 'Please select a menu file to scan.' };
  }
  const allowed: readonly string[] = MENU_SCAN_CONSTRAINTS.ALLOWED_TYPES;
  const normalizedType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  const extMatch = (file.name || '').toLowerCase().match(/\.(jpg|jpeg|png|webp|pdf)$/);
  if (!allowed.includes(normalizedType) && !extMatch) {
    return { valid: false, error: 'Please upload JPG, PNG, WEBP or PDF.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The uploaded file appears to be empty.' };
  }
  if (file.size > MENU_SCAN_CONSTRAINTS.MAX_SIZE_BYTES) {
    return { valid: false, error: 'Image is too large. Please upload a smaller image.' };
  }
  return { valid: true };
}

/**
 * Validates menu images selected for AI Menu Scanning (JPG, JPEG, PNG, WEBP).
 */
export function validateMenuImageFile(file: {
  type: string;
  size: number;
  name?: string;
}): FileValidationResult {
  if (!file) {
    return { valid: false, error: 'Please upload JPG, PNG, JPEG or WEBP.' };
  }
  const normalizedType = (file.type || '').toLowerCase();
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const extMatch = (file.name || '').toLowerCase().match(/\.(jpg|jpeg|png|webp)$/);
  if (!allowedTypes.includes(normalizedType) && !extMatch) {
    return { valid: false, error: 'Please upload JPG, PNG, JPEG or WEBP.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected image file is empty.' };
  }
  if (file.size > MENU_SCAN_CONSTRAINTS.MAX_SIZE_BYTES) {
    return { valid: false, error: 'Image is too large. Please upload a smaller image.' };
  }
  return { valid: true };
}

export function hasDuplicateCategoryName(
  categories: Pick<MenuCategory, 'id' | 'name'>[],
  candidateName: string,
  excludeCategoryId?: string
): boolean {
  const normalized = candidateName.trim().toLowerCase();
  if (!normalized) return false;
  return categories.some(
    (cat) => cat.id !== excludeCategoryId && cat.name.trim().toLowerCase() === normalized
  );
}

/**
 * Reorders an array by moving the item at fromIndex to toIndex and reassigns clean numeric sortOrders.
 */
export function reorderByIndex<T extends { id: string; sortOrder: number }>(
  list: T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length
  ) {
    return list;
  }

  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next.map((item, idx) => ({
    ...item,
    sortOrder: (idx + 1) * 10,
  }));
}

export function filterMenuItems(
  items: MenuItem[],
  categoriesById: Map<string, MenuCategory>,
  searchQuery: string,
  activeFilter: MenuFilterType,
  selectedCategoryId: string = 'all'
): MenuItem[] {
  const q = searchQuery.trim().toLowerCase();

  return items.filter((item) => {
    if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) {
      return false;
    }

    if (activeFilter === 'available' && !item.isAvailable) return false;
    if (activeFilter === 'unavailable' && item.isAvailable) return false;
    if (activeFilter === 'published' && !item.isPublished) return false;
    if (activeFilter === 'draft' && item.isPublished) return false;
    if (activeFilter === 'vegetarian' && !item.isVegetarian) return false;
    if (activeFilter === 'vegan' && !item.isVegan) return false;
    if (activeFilter === 'spicy' && !item.isSpicy) return false;

    if (q) {
      const catName = categoriesById.get(item.categoryId)?.name.toLowerCase() ?? '';
      const matchesName = item.name.toLowerCase().includes(q);
      const matchesDesc = item.description.toLowerCase().includes(q);
      const matchesCat = catName.includes(q);
      const matchesTags = item.tags.some((t) => t.toLowerCase().includes(q));
      if (!matchesName && !matchesDesc && !matchesCat && !matchesTags) {
        return false;
      }
    }

    return true;
  });
}

function createTempId(prefix: string, index: number): string {
  return `${prefix}-${index}-${Math.random().toString(36).slice(2, 8)}`;
}

function clampText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function safeOptionPrice(value: unknown): number {
  const parsed = parseMenuPrice(value);
  return parsed === null ? 0 : parsed;
}

export interface NormalizeExtractedMenuOptions {
  defaultCurrency?: string;
  existingCategories?: Pick<MenuCategory, 'id' | 'name'>[];
  existingItems?: Pick<MenuItem, 'categoryId' | 'name'>[];
}

export const POOR_QUALITY_WARNING =
  'Some menu information could not be confidently detected. Please review before saving.';

/**
 * Normalizes raw Gemini JSON extraction output into editable review state,
 * preserving source accuracy, nullable prices, currency, and flagging duplicates
 * both within the scan and against existing restaurant menu items.
 */
export function normalizeExtractedMenu(
  raw: unknown,
  options: NormalizeExtractedMenuOptions = {}
): ExtractedMenuReview {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const restObj = (
    obj.restaurant && typeof obj.restaurant === 'object' ? obj.restaurant : {}
  ) as Record<string, unknown>;

  const defaultCurrency = (options.defaultCurrency || 'INR').trim().toUpperCase() || 'INR';

  // Build lookup of existing restaurant items keyed by normalized "category::item"
  const existingCategoryNameById = new Map<string, string>();
  for (const cat of options.existingCategories ?? []) {
    existingCategoryNameById.set(cat.id, cat.name.trim().toLowerCase());
  }
  const existingItemKeys = new Set<string>();
  for (const item of options.existingItems ?? []) {
    const catKey = existingCategoryNameById.get(item.categoryId) || '';
    const itemKey = item.name.trim().toLowerCase();
    if (itemKey) {
      existingItemKeys.add(`${catKey}::${itemKey}`);
    }
  }

  const rawCategories = Array.isArray(obj.categories) ? obj.categories : [];
  const seenItemKeys = new Set<string>();
  let hasAnyReviewFlag = false;

  const categories: ExtractedReviewCategory[] = rawCategories.map((rawCat, catIdx) => {
    const cat = (rawCat && typeof rawCat === 'object' ? rawCat : {}) as Record<string, unknown>;
    const catName =
      clampText(cat.name, VALIDATION_LIMITS.CATEGORY_NAME_MAX) || `Category ${catIdx + 1}`;
    const catDesc = clampText(cat.description, VALIDATION_LIMITS.CATEGORY_DESC_MAX);
    const rawItems = Array.isArray(cat.items) ? cat.items : [];

    const items: ExtractedReviewItem[] = rawItems.map((rawItem, itemIdx) => {
      const it = (rawItem && typeof rawItem === 'object' ? rawItem : {}) as Record<string, unknown>;
      const name = clampText(it.name, VALIDATION_LIMITS.ITEM_NAME_MAX) || 'Untitled Item';
      const description = clampText(it.description, VALIDATION_LIMITS.ITEM_DESC_MAX);

      const rawVariants = Array.isArray(it.variants) ? it.variants : [];
      const variants: MenuItemVariantGroup[] = rawVariants
        .slice(0, VALIDATION_LIMITS.MAX_VARIANTS)
        .map((v, vIdx) => {
          const vg = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
          const rawOpts = Array.isArray(vg.options) ? vg.options : [];
          return {
            id: createTempId(`var-${catIdx}-${itemIdx}`, vIdx),
            name: clampText(vg.name, 60) || 'Size',
            required: vg.required !== false,
            options: rawOpts
              .map((o) => {
                const opt = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
                return {
                  name: clampText(opt.name, 60),
                  price: safeOptionPrice(opt.price),
                };
              })
              .filter((o) => o.name.length > 0),
          };
        })
        .filter((vg) => vg.options.length > 0);

      const rawAddOns = Array.isArray(it.addOns) ? it.addOns : [];
      const addOns: MenuItemAddOn[] = rawAddOns
        .slice(0, VALIDATION_LIMITS.MAX_ADDONS)
        .map((a, aIdx) => {
          const ao = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>;
          return {
            id: createTempId(`addon-${catIdx}-${itemIdx}`, aIdx),
            name: clampText(ao.name, 80),
            price: safeOptionPrice(ao.price),
            required: Boolean(ao.required),
          };
        })
        .filter((a) => a.name.length > 0);

      const rawTags = Array.isArray(it.tags) ? it.tags : [];
      const tags = Array.from(
        new Set(
          rawTags
            .map((t) => clampText(t, VALIDATION_LIMITS.TAG_MAX_LEN))
            .filter(Boolean)
        )
      ).slice(0, VALIDATION_LIMITS.MAX_TAGS);

      let parsedPrice = parseMenuPrice(it.price);
      // Treat 0 with no variants as unconfirmed/missing price unless explicitly priced via variants
      if (parsedPrice === 0 && variants.length === 0) {
        parsedPrice = null;
      }
      if (parsedPrice === null && variants.length > 0) {
        const variantPrices = variants
          .flatMap((vg) => vg.options.map((o) => o.price))
          .filter((p) => Number.isFinite(p) && p > 0);
        if (variantPrices.length > 0) {
          parsedPrice = Math.min(...variantPrices);
        }
      }

      const itemCurrency =
        clampText(it.currency, VALIDATION_LIMITS.CURRENCY_MAX).toUpperCase() || defaultCurrency;

      const isVegetarian: boolean | null =
        typeof it.isVegetarian === 'boolean' ? it.isVegetarian : null;
      const isAvailable = it.isAvailable !== false;

      const dedupeKey = `${catName.toLowerCase()}::${name.toLowerCase()}`;
      const duplicateInScan = seenItemKeys.has(dedupeKey);
      const duplicateInExisting = existingItemKeys.has(dedupeKey);
      const isPossibleDuplicate = duplicateInScan || duplicateInExisting;
      const duplicateSource: 'scan' | 'existing' | null = duplicateInScan
        ? 'scan'
        : duplicateInExisting
          ? 'existing'
          : null;
      seenItemKeys.add(dedupeKey);

      const explicitReview = Boolean(it.needsReview);
      const missingPrice = parsedPrice === null && variants.length === 0;
      const needsReview = explicitReview || isPossibleDuplicate || missingPrice;
      if (needsReview) hasAnyReviewFlag = true;

      let reviewReason = clampText(it.reviewReason, 160);
      if (!reviewReason && duplicateInScan) {
        reviewReason = 'Duplicate item detected across scanned menu pages.';
      } else if (!reviewReason && duplicateInExisting) {
        reviewReason = 'An item with this name already exists in this category.';
      } else if (!reviewReason && missingPrice) {
        reviewReason = 'Price not detected — enter price before importing.';
      }

      return {
        tempId: createTempId(`item-${catIdx}`, itemIdx),
        included: !isPossibleDuplicate,
        name,
        description,
        price: parsedPrice,
        currency: itemCurrency,
        variants,
        addOns,
        isVegetarian,
        isVegan: Boolean(it.isVegan),
        isSpicy: Boolean(it.isSpicy),
        isAvailable,
        tags,
        needsReview,
        reviewReason,
        isPossibleDuplicate,
        duplicateSource,
      };
    });

    return {
      tempId: createTempId('cat', catIdx),
      name: catName,
      description: catDesc,
      items,
    };
  });

  const explicitWarning = clampText(obj.qualityWarning, 200);
  const qualityWarning = explicitWarning
    ? POOR_QUALITY_WARNING
    : hasAnyReviewFlag
      ? POOR_QUALITY_WARNING
      : '';

  const topRestaurantName = clampText(obj.restaurantName, VALIDATION_LIMITS.RESTAURANT_NAME_MAX);
  const nestedRestaurantName = clampText(restObj.name, VALIDATION_LIMITS.RESTAURANT_NAME_MAX);

  return {
    restaurantName: topRestaurantName || nestedRestaurantName,
    restaurantDescription: clampText(restObj.description, VALIDATION_LIMITS.DESCRIPTION_MAX),
    qualityWarning,
    categories,
  };
}

export interface ImportSummaryCounts {
  categoriesCount: number;
  itemsCount: number;
  variantsCount: number;
  addOnsCount: number;
  flaggedCount: number;
  duplicateCount: number;
  missingPriceCount: number;
}

export function computeImportSummary(review: ExtractedMenuReview): ImportSummaryCounts {
  let categoriesCount = 0;
  let itemsCount = 0;
  let variantsCount = 0;
  let addOnsCount = 0;
  let flaggedCount = 0;
  let duplicateCount = 0;
  let missingPriceCount = 0;

  for (const cat of review.categories) {
    const includedItems = cat.items.filter((item) => item.included);
    if (includedItems.length > 0) {
      categoriesCount += 1;
    }
    for (const item of cat.items) {
      if (item.isPossibleDuplicate) {
        duplicateCount += 1;
      }
    }
    for (const item of includedItems) {
      itemsCount += 1;
      variantsCount += item.variants.length;
      addOnsCount += item.addOns.length;
      if (item.needsReview) flaggedCount += 1;
      if (item.price === null && item.variants.length === 0) {
        missingPriceCount += 1;
      }
    }
  }

  return {
    categoriesCount,
    itemsCount,
    variantsCount,
    addOnsCount,
    flaggedCount,
    duplicateCount,
    missingPriceCount,
  };
}
