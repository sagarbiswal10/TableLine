import type {
  CartItem,
  MenuItem,
  SelectedAddOnChoice,
  SelectedVariantChoice,
} from '../types/models';

function roundMoney(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.round(amount * 100) / 100;
}

/**
 * Calculates single-unit price: basePrice + sum(variant prices) + sum(add-on prices).
 */
export function calculateItemUnitPrice(
  basePrice: number,
  selectedVariants: SelectedVariantChoice[],
  selectedAddOns: SelectedAddOnChoice[]
): number {
  const base = roundMoney(basePrice);
  const variantsSum = selectedVariants.reduce((sum, v) => sum + roundMoney(v.price), 0);
  const addOnsSum = selectedAddOns.reduce((sum, a) => sum + roundMoney(a.price), 0);
  return roundMoney(base + variantsSum + addOnsSum);
}

/**
 * Calculates line total: (base + variant + addOns) * quantity.
 */
export function calculateItemTotal(
  basePrice: number,
  selectedVariants: SelectedVariantChoice[],
  selectedAddOns: SelectedAddOnChoice[],
  quantity: number
): number {
  const safeQty = Math.max(1, Math.floor(Number.isFinite(quantity) ? quantity : 1));
  const unitPrice = calculateItemUnitPrice(basePrice, selectedVariants, selectedAddOns);
  return roundMoney(unitPrice * safeQty);
}

export interface ItemSelectionValidation {
  valid: boolean;
  missingVariantGroups: string[];
  missingAddOns: string[];
  errorMessage: string | null;
}

/**
 * Enforces required variant groups and required add-ons before adding a menu item to cart.
 */
export function validateItemSelections(
  item: Pick<MenuItem, 'variants' | 'addOns'>,
  selectedVariantByGroupId: Record<string, string>,
  selectedAddOnIds: ReadonlySet<string>
): ItemSelectionValidation {
  const missingVariantGroups: string[] = [];
  const missingAddOns: string[] = [];

  for (const group of item.variants) {
    if (!group.required || group.options.length === 0) continue;
    const chosenOptionName = selectedVariantByGroupId[group.id];
    const hasValidChoice = group.options.some((opt) => opt.name === chosenOptionName);
    if (!hasValidChoice) {
      missingVariantGroups.push(group.name);
    }
  }

  for (const addOn of item.addOns) {
    if (addOn.required && !selectedAddOnIds.has(addOn.id)) {
      missingAddOns.push(addOn.name);
    }
  }

  const valid = missingVariantGroups.length === 0 && missingAddOns.length === 0;
  let errorMessage: string | null = null;
  if (missingVariantGroups.length > 0) {
    errorMessage = `Please select an option for: ${missingVariantGroups.join(', ')}.`;
  } else if (missingAddOns.length > 0) {
    errorMessage = `Please include required add-on: ${missingAddOns.join(', ')}.`;
  }

  return {
    valid,
    missingVariantGroups,
    missingAddOns,
    errorMessage,
  };
}

/**
 * Produces a stable deterministic key for merging identical customizations in the cart.
 */
export function buildCartSignature(
  menuItemId: string,
  selectedVariants: SelectedVariantChoice[],
  selectedAddOns: SelectedAddOnChoice[],
  specialInstructions: string
): string {
  const variantSig = [...selectedVariants]
    .sort((a, b) => a.groupId.localeCompare(b.groupId))
    .map((v) => `${v.groupId}:${v.optionName}`)
    .join('|');
  const addOnSig = [...selectedAddOns]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((a) => a.id)
    .join('|');
  const noteSig = specialInstructions.trim().toLowerCase();
  return `${menuItemId}::${variantSig}::${addOnSig}::${noteSig}`;
}

export function buildCartItem(
  item: Pick<MenuItem, 'id' | 'name' | 'imageUrl' | 'price'> & { categoryId?: string },
  selectedVariants: SelectedVariantChoice[],
  selectedAddOns: SelectedAddOnChoice[],
  quantity: number,
  specialInstructions: string = ''
): CartItem {
  const safeQty = Math.max(1, Math.min(99, Math.floor(quantity || 1)));
  const cleanNote = specialInstructions.trim().slice(0, 240);
  const unitPrice = calculateItemUnitPrice(item.price, selectedVariants, selectedAddOns);
  const itemTotal = roundMoney(unitPrice * safeQty);

  const primaryVariant =
    selectedVariants.length > 0
      ? {
          id: selectedVariants.map((v) => `${v.groupId}:${v.optionName}`).join('|'),
          name: selectedVariants.map((v) => v.optionName).join(' / '),
          price: roundMoney(
            selectedVariants.reduce((sum, v) => sum + roundMoney(v.price), 0)
          ),
        }
      : null;

  return {
    cartItemId: buildCartSignature(item.id, selectedVariants, selectedAddOns, cleanNote),
    menuItemId: item.id,
    categoryId: item.categoryId || '',
    name: item.name,
    imageUrl: item.imageUrl || '',
    basePrice: roundMoney(item.price),
    selectedVariant: primaryVariant,
    selectedVariants,
    selectedAddOns,
    quantity: safeQty,
    specialInstructions: cleanNote,
    unitPrice,
    itemTotal,
    lineTotal: itemTotal,
  };
}

export function computeCartTotals(items: CartItem[]): {
  totalItemCount: number;
  subtotal: number;
} {
  let totalItemCount = 0;
  let subtotal = 0;
  for (const item of items) {
    totalItemCount += Math.max(0, item.quantity);
    subtotal += roundMoney(item.unitPrice * Math.max(0, item.quantity));
  }
  return {
    totalItemCount,
    subtotal: roundMoney(subtotal),
  };
}
