import type {
  CartItem,
  MenuItem,
  OrderAddOnSnapshot,
  OrderItemSnapshot,
  OrderVariantSnapshot,
  SelectedAddOnChoice,
  SelectedVariantChoice,
} from '../types/models';
import { buildCartItem, calculateItemUnitPrice } from './cartPricing';

const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function roundMoney(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100) / 100;
}

/**
 * Strips HTML tags, angle brackets, and ASCII control characters from free-text customer fields
 * such as special instructions, order notes, and customer names.
 */
export function sanitizeOrderText(raw: unknown, maxLength: number = 240): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function validateCustomerName(raw: unknown): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const cleaned = sanitizeOrderText(raw, 100);
  if (cleaned.length < 2) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Please enter your name.',
    };
  }
  return { valid: true, normalized: cleaned };
}

/**
 * Validates reasonable Indian mobile numbers:
 * Accepts 10 digits starting with 6-9, with optional +91, 91, or leading 0 prefix and optional spaces/dashes.
 * Normalizes to +91XXXXXXXXXX.
 */
export function validateIndianPhone(raw: unknown): {
  valid: boolean;
  normalized: string;
  digits: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Please enter a valid mobile number.',
    };
  }

  const stripped = raw.trim().replace(/[\s\-().]/g, '');
  let digits = stripped.startsWith('+') ? stripped.slice(1) : stripped;

  if (!/^\d+$/.test(digits)) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Please enter a valid mobile number.',
    };
  }

  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      valid: false,
      normalized: '',
      digits,
      error: 'Please enter a valid mobile number.',
    };
  }

  return {
    valid: true,
    normalized: `+91${digits}`,
    digits,
  };
}

function getCryptoRandomBytes(count: number): Uint8Array {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('Secure random generator is unavailable in this environment.');
  }
  const bytes = new Uint8Array(count);
  cryptoObj.getRandomValues(bytes);
  return bytes;
}

export function generateOrderAccessToken(length: number = 32): string {
  const safeLength = Math.max(24, Math.min(64, Math.floor(length)));
  const alphabetLen = TOKEN_ALPHABET.length;
  const maxValidByte = 256 - (256 % alphabetLen);
  const chars: string[] = [];

  while (chars.length < safeLength) {
    const bytes = getCryptoRandomBytes(safeLength * 2);
    for (let i = 0; i < bytes.length && chars.length < safeLength; i += 1) {
      if (bytes[i] < maxValidByte) {
        chars.push(TOKEN_ALPHABET[bytes[i] % alphabetLen]);
      }
    }
  }
  return chars.join('');
}

export function generateIdempotencyKey(): string {
  return `req_${generateOrderAccessToken(24)}`;
}

/**
 * Generates a human-friendly, kitchen-readable order number (e.g., ORD-48291).
 */
export function generateHumanOrderNumber(): string {
  const bytes = getCryptoRandomBytes(4);
  const num =
    ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const fiveDigits = 10000 + (num % 90000);
  return `ORD-${fiveDigits}`;
}

export interface RequestedOrderItemInput {
  menuItemId: string;
  name?: string;
  quantity: number;
  selectedVariants?: Array<{ groupId: string; optionName: string }>;
  selectedAddOns?: Array<{ id: string }>;
  specialInstructions?: string;
  displayedUnitPrice?: number;
}

export interface UnavailableItemDetail {
  menuItemId: string;
  name: string;
  reason: string;
}

export interface AuthoritativeOrderValidationResult {
  ok: boolean;
  code:
    | 'OK'
    | 'EMPTY_CART'
    | 'ITEM_UNAVAILABLE'
    | 'INVALID_SELECTION'
    | 'PRICE_CHANGED';
  message: string | null;
  unavailableItems: UnavailableItemDetail[];
  priceChanged: boolean;
  validatedItems: OrderItemSnapshot[];
  refreshedCartItems: CartItem[];
  subtotal: number;
  tax: number;
  serviceCharge: number;
  total: number;
}

/**
 * Authoritative order validation and recalculation against live Firestore menu items.
 * Used identically on the server (trusted source of truth) and client (pre-checkout review).
 * Never trusts client-supplied item, variant, add-on, subtotal, or total prices.
 */
export function recalculateAndValidateOrderItems(
  restaurantId: string,
  requestedItems: RequestedOrderItemInput[],
  authoritativeItemsById: ReadonlyMap<string, MenuItem>,
  options?: {
    expectedSubtotal?: number;
    taxRate?: number;
    serviceChargeRate?: number;
    categoriesById?: ReadonlyMap<string, { name: string }>;
  }
): AuthoritativeOrderValidationResult {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_CART',
      message: 'Your cart is empty.',
      unavailableItems: [],
      priceChanged: false,
      validatedItems: [],
      refreshedCartItems: [],
      subtotal: 0,
      tax: 0,
      serviceCharge: 0,
      total: 0,
    };
  }

  if (requestedItems.length > 100) {
    return {
      ok: false,
      code: 'INVALID_SELECTION',
      message: 'Orders cannot contain more than 100 line items.',
      unavailableItems: [],
      priceChanged: false,
      validatedItems: [],
      refreshedCartItems: [],
      subtotal: 0,
      tax: 0,
      serviceCharge: 0,
      total: 0,
    };
  }

  const unavailableItems: UnavailableItemDetail[] = [];
  const validatedItems: OrderItemSnapshot[] = [];
  const refreshedCartItems: CartItem[] = [];
  let priceChanged = false;
  let subtotal = 0;

  for (const reqItem of requestedItems) {
    const fallbackName = sanitizeOrderText(reqItem.name || 'This item', 120) || 'This item';
    const liveItem = authoritativeItemsById.get(reqItem.menuItemId);

    if (
      !liveItem ||
      liveItem.restaurantId !== restaurantId ||
      !liveItem.isPublished ||
      !liveItem.isAvailable
    ) {
      unavailableItems.push({
        menuItemId: reqItem.menuItemId,
        name: liveItem?.name || fallbackName,
        reason: `${liveItem?.name || fallbackName} is currently unavailable.`,
      });
      continue;
    }

    const qty = Math.floor(Number(reqItem.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > 99) {
      return {
        ok: false,
        code: 'INVALID_SELECTION',
        message: `Invalid quantity for ${liveItem.name}.`,
        unavailableItems: [],
        priceChanged: false,
        validatedItems: [],
        refreshedCartItems: [],
        subtotal: 0,
        tax: 0,
        serviceCharge: 0,
        total: 0,
      };
    }

    // Revalidate variant selections against live menu item definitions
    const reqVariantMap = new Map<string, string>();
    for (const v of reqItem.selectedVariants || []) {
      if (v && typeof v.groupId === 'string' && typeof v.optionName === 'string') {
        reqVariantMap.set(v.groupId, v.optionName);
      }
    }

    const authoritativeVariants: SelectedVariantChoice[] = [];
    for (const group of liveItem.variants || []) {
      const chosenOptionName = reqVariantMap.get(group.id);
      if (!chosenOptionName) {
        if (group.required && group.options.length > 0) {
          return {
            ok: false,
            code: 'INVALID_SELECTION',
            message: `Please select ${group.name} for ${liveItem.name}.`,
            unavailableItems: [],
            priceChanged: false,
            validatedItems: [],
            refreshedCartItems: [],
            subtotal: 0,
            tax: 0,
            serviceCharge: 0,
            total: 0,
          };
        }
        continue;
      }

      const matchingOption = group.options.find((o) => o.name === chosenOptionName);
      if (!matchingOption) {
        return {
          ok: false,
          code: 'INVALID_SELECTION',
          message: `The selected option for ${liveItem.name} is no longer available.`,
          unavailableItems: [],
          priceChanged: false,
          validatedItems: [],
          refreshedCartItems: [],
          subtotal: 0,
          tax: 0,
          serviceCharge: 0,
          total: 0,
        };
      }

      authoritativeVariants.push({
        groupId: group.id,
        groupName: group.name,
        optionName: matchingOption.name,
        price: roundMoney(matchingOption.price),
      });
    }

    // Reject unknown variant groups submitted by client
    for (const groupId of reqVariantMap.keys()) {
      if (!(liveItem.variants || []).some((g) => g.id === groupId)) {
        return {
          ok: false,
          code: 'INVALID_SELECTION',
          message: `The selected variant for ${liveItem.name} is no longer available.`,
          unavailableItems: [],
          priceChanged: false,
          validatedItems: [],
          refreshedCartItems: [],
          subtotal: 0,
          tax: 0,
          serviceCharge: 0,
          total: 0,
        };
      }
    }

    // Revalidate add-ons against live menu item definitions
    const reqAddOnIds = new Set<string>(
      (reqItem.selectedAddOns || [])
        .map((a) => (a && typeof a.id === 'string' ? a.id : ''))
        .filter(Boolean)
    );

    const authoritativeAddOns: SelectedAddOnChoice[] = [];
    const liveAddOnsById = new Map((liveItem.addOns || []).map((a) => [a.id, a]));

    for (const liveAddOn of liveItem.addOns || []) {
      if (liveAddOn.required && !reqAddOnIds.has(liveAddOn.id)) {
        return {
          ok: false,
          code: 'INVALID_SELECTION',
          message: `Required add-on "${liveAddOn.name}" is missing for ${liveItem.name}.`,
          unavailableItems: [],
          priceChanged: false,
          validatedItems: [],
          refreshedCartItems: [],
          subtotal: 0,
          tax: 0,
          serviceCharge: 0,
          total: 0,
        };
      }
      if (reqAddOnIds.has(liveAddOn.id)) {
        authoritativeAddOns.push({
          id: liveAddOn.id,
          name: liveAddOn.name,
          price: roundMoney(liveAddOn.price),
        });
      }
    }

    for (const requestedAddOnId of reqAddOnIds) {
      if (!liveAddOnsById.has(requestedAddOnId)) {
        return {
          ok: false,
          code: 'INVALID_SELECTION',
          message: `One of the selected add-ons for ${liveItem.name} is no longer available.`,
          unavailableItems: [],
          priceChanged: false,
          validatedItems: [],
          refreshedCartItems: [],
          subtotal: 0,
          tax: 0,
          serviceCharge: 0,
          total: 0,
        };
      }
    }

    const cleanNote = sanitizeOrderText(reqItem.specialInstructions || '', 240);
    const unitPrice = calculateItemUnitPrice(
      liveItem.price,
      authoritativeVariants,
      authoritativeAddOns
    );
    const itemTotal = roundMoney(unitPrice * qty);

    if (
      typeof reqItem.displayedUnitPrice === 'number' &&
      Number.isFinite(reqItem.displayedUnitPrice) &&
      Math.abs(roundMoney(reqItem.displayedUnitPrice) - unitPrice) > 0.009
    ) {
      priceChanged = true;
    }

    const primaryVariant: OrderVariantSnapshot | null =
      authoritativeVariants.length > 0
        ? {
            id: authoritativeVariants
              .map((v) => `${v.groupId}:${v.optionName}`)
              .join('|'),
            name: authoritativeVariants.map((v) => v.optionName).join(' / '),
            price: roundMoney(
              authoritativeVariants.reduce((sum, v) => sum + v.price, 0)
            ),
          }
        : null;

    const addOnSnapshots: OrderAddOnSnapshot[] = authoritativeAddOns.map((a) => ({
      id: a.id,
      name: a.name,
      price: a.price,
    }));

    const resolvedCategoryName = options?.categoriesById?.get(liveItem.categoryId)?.name?.trim();
    validatedItems.push({
      menuItemId: liveItem.id,
      categoryId: liveItem.categoryId,
      ...(resolvedCategoryName ? { categoryName: resolvedCategoryName } : {}),
      name: liveItem.name,
      imageUrl: liveItem.imageUrl || '',
      quantity: qty,
      basePrice: roundMoney(liveItem.price),
      variant: primaryVariant,
      variants: authoritativeVariants,
      addOns: addOnSnapshots,
      unitPrice,
      itemTotal,
      specialInstructions: cleanNote,
    });

    refreshedCartItems.push(
      buildCartItem(liveItem, authoritativeVariants, authoritativeAddOns, qty, cleanNote)
    );

    subtotal = roundMoney(subtotal + itemTotal);
  }

  const taxRate = options?.taxRate ?? 0;
  const serviceChargeRate = options?.serviceChargeRate ?? 0;
  const tax = taxRate > 0 ? roundMoney(subtotal * taxRate) : 0;
  const serviceCharge =
    serviceChargeRate > 0 ? roundMoney(subtotal * serviceChargeRate) : 0;
  const total = roundMoney(subtotal + tax + serviceCharge);

  if (unavailableItems.length > 0) {
    const message =
      unavailableItems.length === 1
        ? unavailableItems[0].reason
        : 'One or more items in your cart are no longer available. Please review your cart.';
    return {
      ok: false,
      code: 'ITEM_UNAVAILABLE',
      message,
      unavailableItems,
      priceChanged,
      validatedItems,
      refreshedCartItems,
      subtotal,
      tax,
      serviceCharge,
      total,
    };
  }

  if (
    typeof options?.expectedSubtotal === 'number' &&
    Number.isFinite(options.expectedSubtotal) &&
    Math.abs(roundMoney(options.expectedSubtotal) - subtotal) > 0.009
  ) {
    priceChanged = true;
  }

  if (priceChanged) {
    return {
      ok: false,
      code: 'PRICE_CHANGED',
      message: 'Some item prices have changed.',
      unavailableItems: [],
      priceChanged: true,
      validatedItems,
      refreshedCartItems,
      subtotal,
      tax,
      serviceCharge,
      total,
    };
  }

  return {
    ok: true,
    code: 'OK',
    message: null,
    unavailableItems: [],
    priceChanged: false,
    validatedItems,
    refreshedCartItems,
    subtotal,
    tax,
    serviceCharge,
    total,
  };
}
