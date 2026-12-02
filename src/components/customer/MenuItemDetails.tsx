import { useEffect, useMemo, useState } from 'react';
import { Flame, Heart, Leaf, Minus, Plus, UtensilsCrossed, X } from 'lucide-react';
import type {
  ButtonStyle,
  CartItem,
  MenuItem,
  SelectedAddOnChoice,
  SelectedVariantChoice,
} from '../../types/models';
import { formatPrice } from '../../utils/currency';
import {
  buildCartItem,
  calculateItemTotal,
  validateItemSelections,
} from '../../utils/cartPricing';
import { getButtonRadiusClass } from '../../utils/themeUtils';

const INSTRUCTION_PRESETS = ['Less spicy', 'No onions', 'Extra crispy'] as const;
const MAX_INSTRUCTION_LENGTH = 200;

export interface MenuItemDetailsProps {
  item: MenuItem | null;
  editingCartItem?: CartItem | null;
  currency: string;
  buttonStyle: ButtonStyle;
  orderingDisabled?: boolean;
  orderingDisabledLabel?: string;
  allowSpecialInstructions?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (itemId: string) => void;
  onClose: () => void;
  onAddToCart: (cartItem: CartItem) => void;
}

export function MenuItemDetails({
  item,
  editingCartItem = null,
  currency,
  buttonStyle,
  orderingDisabled = false,
  orderingDisabledLabel = 'Ordering Unavailable',
  allowSpecialInstructions = true,
  isFavorite = false,
  onToggleFavorite,
  onClose,
  onAddToCart,
}: MenuItemDetailsProps) {
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<Set<string>>(new Set());
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [missingVariantGroupIds, setMissingVariantGroupIds] = useState<Set<string>>(new Set());
  const [missingAddOnIds, setMissingAddOnIds] = useState<Set<string>>(new Set());
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  // Initialize defaults or hydrate from existing cart line when editing
  useEffect(() => {
    if (!item) return;

    setValidationError(null);
    setMissingVariantGroupIds(new Set());
    setMissingAddOnIds(new Set());
    setDescriptionExpanded(false);
    setImgFailed(false);

    if (editingCartItem && editingCartItem.menuItemId === item.id) {
      const preVariants: Record<string, string> = {};
      for (const v of editingCartItem.selectedVariants) {
        preVariants[v.groupId] = v.optionName;
      }
      for (const group of item.variants) {
        if (group.required && group.options.length === 1 && !preVariants[group.id]) {
          preVariants[group.id] = group.options[0].name;
        }
      }
      const preAddOns = new Set<string>(editingCartItem.selectedAddOns.map((a) => a.id));
      for (const addOn of item.addOns) {
        if (addOn.required) preAddOns.add(addOn.id);
      }

      setSelectedVariants(preVariants);
      setSelectedAddOnIds(preAddOns);
      setQuantity(Math.max(1, Math.min(99, editingCartItem.quantity)));
      setSpecialInstructions((editingCartItem.specialInstructions || '').slice(0, MAX_INSTRUCTION_LENGTH));
      return;
    }

    const initialVariants: Record<string, string> = {};
    for (const group of item.variants) {
      // Only auto-select when there is a single required choice; let customer deliberately choose among multiple required options
      if (group.required && group.options.length === 1) {
        initialVariants[group.id] = group.options[0].name;
      }
    }
    const initialAddOns = new Set<string>();
    for (const addOn of item.addOns) {
      if (addOn.required) {
        initialAddOns.add(addOn.id);
      }
    }
    setSelectedVariants(initialVariants);
    setSelectedAddOnIds(initialAddOns);
    setQuantity(1);
    setSpecialInstructions('');
  }, [item, editingCartItem]);

  // Escape key dismissal
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  const resolvedVariantChoices: SelectedVariantChoice[] = useMemo(() => {
    if (!item) return [];
    const list: SelectedVariantChoice[] = [];
    for (const group of item.variants) {
      const chosenName = selectedVariants[group.id];
      if (!chosenName) continue;
      const opt = group.options.find((o) => o.name === chosenName);
      if (opt) {
        list.push({
          groupId: group.id,
          groupName: group.name,
          optionName: opt.name,
          price: opt.price,
        });
      }
    }
    return list;
  }, [item, selectedVariants]);

  const resolvedAddOnChoices: SelectedAddOnChoice[] = useMemo(() => {
    if (!item) return [];
    return item.addOns
      .filter((ao) => selectedAddOnIds.has(ao.id))
      .map((ao) => ({ id: ao.id, name: ao.name, price: ao.price }));
  }, [item, selectedAddOnIds]);

  const variantsExtra = useMemo(
    () => resolvedVariantChoices.reduce((sum, v) => sum + v.price, 0),
    [resolvedVariantChoices]
  );

  const addOnsExtra = useMemo(
    () => resolvedAddOnChoices.reduce((sum, a) => sum + a.price, 0),
    [resolvedAddOnChoices]
  );

  const itemTotal = useMemo(() => {
    if (!item) return 0;
    return calculateItemTotal(item.price, resolvedVariantChoices, resolvedAddOnChoices, quantity);
  }, [item, resolvedVariantChoices, resolvedAddOnChoices, quantity]);

  if (!item) return null;

  const btnRadius = getButtonRadiusClass(buttonStyle);
  const showImage = Boolean(item.imageUrl) && !imgFailed;
  const hasLongDescription = item.description.trim().length > 140;
  const showPriceBreakdown = variantsExtra > 0 || addOnsExtra > 0 || quantity > 1;

  const handleToggleAddOn = (addOnId: string) => {
    setValidationError(null);
    setMissingAddOnIds((prev) => {
      if (!prev.has(addOnId)) return prev;
      const next = new Set(prev);
      next.delete(addOnId);
      return next;
    });
    setSelectedAddOnIds((prev) => {
      const next = new Set(prev);
      if (next.has(addOnId)) {
        next.delete(addOnId);
      } else {
        next.add(addOnId);
      }
      return next;
    });
  };

  const handleAppendPreset = (preset: string) => {
    setSpecialInstructions((prev) => {
      const clean = prev.trim();
      if (clean.toLowerCase().includes(preset.toLowerCase())) return prev;
      const next = clean ? `${clean}, ${preset}` : preset;
      return next.slice(0, MAX_INSTRUCTION_LENGTH);
    });
  };

  const canSubmit = item.isAvailable && !orderingDisabled;

  const handleSubmit = () => {
    if (!canSubmit) return;
    const check = validateItemSelections(item, selectedVariants, selectedAddOnIds);
    if (!check.valid) {
      const missingGroups = new Set<string>();
      for (const group of item.variants) {
        if (group.required && group.options.length > 0) {
          const chosen = selectedVariants[group.id];
          if (!group.options.some((opt) => opt.name === chosen)) {
            missingGroups.add(group.id);
          }
        }
      }
      const missingAdds = new Set<string>();
      for (const addOn of item.addOns) {
        if (addOn.required && !selectedAddOnIds.has(addOn.id)) {
          missingAdds.add(addOn.id);
        }
      }
      setMissingVariantGroupIds(missingGroups);
      setMissingAddOnIds(missingAdds);
      setValidationError(
        missingGroups.size > 0
          ? 'Please select one option.'
          : check.errorMessage || 'Please complete all required selections.'
      );
      const firstMissingGroupId = [...missingGroups][0];
      if (firstMissingGroupId) {
        document
          .getElementById(`variant-group-${firstMissingGroupId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    const cartEntry = buildCartItem(
      item,
      resolvedVariantChoices,
      resolvedAddOnChoices,
      quantity,
      allowSpecialInstructions ? specialInstructions : ''
    );
    onAddToCart(cartEntry);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-item-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border sm:rounded-2xl shadow-xl"
        style={{
          backgroundColor: 'var(--surface-color)',
          borderColor: 'var(--border-color)',
          color: 'var(--text-color)',
          fontFamily: 'var(--menu-body-font)',
        }}
      >
        {/* Top image / header */}
        <div className="relative shrink-0">
          {showImage ? (
            <div className="aspect-[16/10] w-full overflow-hidden">
              <img
                src={item.imageUrl}
                alt={item.name}
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div
              className="flex h-36 w-full items-center justify-center border-b"
              style={{
                backgroundColor: 'var(--surface-muted-color)',
                borderColor: 'var(--border-color)',
              }}
              aria-hidden="true"
            >
              <UtensilsCrossed
                className="h-8 w-8"
                style={{ color: 'var(--muted-text-color)', opacity: 0.45 }}
              />
            </div>
          )}

          {onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(item.id)}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite
                  ? `Remove ${item.name} from favorites`
                  : `Save ${item.name} to favorites`
              }
              className="absolute left-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-color)',
                borderColor: 'var(--border-color)',
                color: isFavorite ? '#DC2626' : 'var(--text-color)',
              }}
            >
              <Heart
                className="h-4 w-4"
                fill={isFavorite ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close item details"
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-color)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-color)',
            }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="space-y-1.5">
            {(item.isVegan || item.isVegetarian || item.isSpicy || !item.isAvailable) && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold uppercase tracking-wider">
                {item.isVegan ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Leaf className="h-3 w-3" aria-hidden="true" />
                    VEGAN
                  </span>
                ) : item.isVegetarian ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Leaf className="h-3 w-3" aria-hidden="true" />
                    VEG
                  </span>
                ) : null}
                {item.isSpicy && (
                  <span className="inline-flex items-center gap-1 text-orange-700">
                    <Flame className="h-3 w-3" aria-hidden="true" />
                    SPICY
                  </span>
                )}
                {!item.isAvailable && (
                  <span style={{ color: 'var(--muted-text-color)' }}>
                    Currently Unavailable
                  </span>
                )}
              </div>
            )}

            <div className="flex items-start justify-between gap-3">
              <h2
                id="menu-item-detail-title"
                className="text-xl font-bold leading-snug"
                style={{ fontFamily: 'var(--menu-heading-font)' }}
              >
                {item.name}
              </h2>
              <span className="shrink-0 text-lg font-semibold tabular-nums">
                {formatPrice(item.price, currency)}
              </span>
            </div>

            {item.description && (
              <div className="space-y-1">
                <p
                  className={`text-sm leading-relaxed ${
                    hasLongDescription && !descriptionExpanded ? 'line-clamp-3' : ''
                  }`}
                  style={{ color: 'var(--muted-text-color)' }}
                >
                  {item.description}
                </p>
                {hasLongDescription && (
                  <button
                    type="button"
                    onClick={() => setDescriptionExpanded((prev) => !prev)}
                    className="text-xs font-semibold underline underline-offset-2 cursor-pointer"
                    style={{ color: 'var(--primary-color)' }}
                  >
                    {descriptionExpanded ? 'Show less' : 'Read more'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Variants */}
          {item.variants.length > 0 && (
            <div className="space-y-4">
              {item.variants.map((group) => {
                const isMissing = missingVariantGroupIds.has(group.id);
                return (
                  <fieldset
                    key={group.id}
                    id={`variant-group-${group.id}`}
                    className="space-y-2 border-t pt-4"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <legend className="text-sm font-semibold">{group.name}</legend>
                      <span
                        className="text-[11px] font-medium uppercase tracking-wider"
                        style={{
                          color: isMissing
                            ? '#DC2626'
                            : group.required
                              ? 'var(--accent-color)'
                              : 'var(--muted-text-color)',
                        }}
                      >
                        {group.required ? 'Required' : 'Optional'}
                      </span>
                    </div>

                    {isMissing && (
                      <p role="alert" className="text-xs font-medium text-red-600">
                        Please select one option.
                      </p>
                    )}

                    <div className="space-y-2">
                      {group.options.map((opt) => {
                        const checked = selectedVariants[group.id] === opt.name;
                        return (
                          <label
                            key={opt.name}
                            className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors"
                            style={{
                              borderColor: checked
                                ? 'var(--primary-color)'
                                : isMissing
                                  ? '#FCA5A5'
                                  : 'var(--border-color)',
                              backgroundColor: checked
                                ? 'var(--surface-muted-color)'
                                : 'transparent',
                            }}
                          >
                            <span className="flex items-center gap-2.5">
                              <input
                                type="radio"
                                name={`variant-${group.id}`}
                                checked={checked}
                                onChange={() => {
                                  setValidationError(null);
                                  setMissingVariantGroupIds((prev) => {
                                    if (!prev.has(group.id)) return prev;
                                    const next = new Set(prev);
                                    next.delete(group.id);
                                    return next;
                                  });
                                  setSelectedVariants((prev) => ({
                                    ...prev,
                                    [group.id]: opt.name,
                                  }));
                                }}
                                className="h-4 w-4 accent-[var(--primary-color)]"
                              />
                              <span className="font-medium">{opt.name}</span>
                            </span>
                            <span
                              className="text-xs font-medium tabular-nums"
                              style={{ color: 'var(--muted-text-color)' }}
                            >
                              {opt.price > 0 ? `+${formatPrice(opt.price, currency)}` : 'Included'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })}
            </div>
          )}

          {/* Add-ons */}
          {item.addOns.length > 0 && (
            <fieldset
              className="space-y-2 border-t pt-4"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <legend className="text-sm font-semibold">Add-ons</legend>
                <span
                  className="text-[11px] font-medium uppercase tracking-wider"
                  style={{ color: 'var(--muted-text-color)' }}
                >
                  Select any
                </span>
              </div>

              <div className="space-y-2">
                {item.addOns.map((addOn) => {
                  const checked = selectedAddOnIds.has(addOn.id);
                  const isMissing = missingAddOnIds.has(addOn.id);
                  return (
                    <label
                      key={addOn.id}
                      className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors"
                      style={{
                        borderColor: checked
                          ? 'var(--primary-color)'
                          : isMissing
                            ? '#FCA5A5'
                            : 'var(--border-color)',
                        backgroundColor: checked
                          ? 'var(--surface-muted-color)'
                          : 'transparent',
                      }}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleAddOn(addOn.id)}
                          className="h-4 w-4 rounded accent-[var(--primary-color)]"
                        />
                        <span className="font-medium">
                          {addOn.name}
                          {addOn.required && (
                            <span
                              className="ml-1.5 text-[11px] font-semibold uppercase"
                              style={{ color: isMissing ? '#DC2626' : 'var(--accent-color)' }}
                            >
                              Required
                            </span>
                          )}
                        </span>
                      </span>
                      <span
                        className="text-xs font-medium tabular-nums"
                        style={{ color: 'var(--muted-text-color)' }}
                      >
                        +{formatPrice(addOn.price, currency)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* Optional Special Instructions with Quick Presets */}
          {allowSpecialInstructions && (
            <div
              className="space-y-2 border-t pt-4"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="special-instructions-input"
                  className="block text-sm font-semibold"
                >
                  Special instructions{' '}
                  <span className="font-normal" style={{ color: 'var(--muted-text-color)' }}>
                    (optional)
                  </span>
                </label>
                <span
                  className="text-[11px] tabular-nums"
                  style={{ color: 'var(--muted-text-color)' }}
                >
                  {specialInstructions.length}/{MAX_INSTRUCTION_LENGTH}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {INSTRUCTION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleAppendPreset(preset)}
                    className={`min-h-[32px] border px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-80 cursor-pointer ${btnRadius}`}
                    style={{
                      backgroundColor: 'var(--surface-muted-color)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-color)',
                    }}
                  >
                    + {preset}
                  </button>
                ))}
              </div>

              <textarea
                id="special-instructions-input"
                rows={2}
                maxLength={MAX_INSTRUCTION_LENGTH}
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                placeholder="e.g., Less spicy, no onions, extra crispy..."
                className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                style={{
                  backgroundColor: 'var(--background-color)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-color)',
                }}
              />
            </div>
          )}

          {/* Transparent Inline Price Breakdown */}
          {showPriceBreakdown && (
            <div
              className="space-y-1 rounded-xl border px-3.5 py-2.5 text-xs tabular-nums"
              style={{
                backgroundColor: 'var(--surface-muted-color)',
                borderColor: 'var(--border-color)',
                color: 'var(--muted-text-color)',
              }}
            >
              <div className="flex items-center justify-between">
                <span>Base price</span>
                <span>{formatPrice(item.price, currency)}</span>
              </div>
              {variantsExtra > 0 && (
                <div className="flex items-center justify-between">
                  <span>Selected options</span>
                  <span>+{formatPrice(variantsExtra, currency)}</span>
                </div>
              )}
              {addOnsExtra > 0 && (
                <div className="flex items-center justify-between">
                  <span>Add-ons</span>
                  <span>+{formatPrice(addOnsExtra, currency)}</span>
                </div>
              )}
              {quantity > 1 && (
                <div className="flex items-center justify-between">
                  <span>Quantity</span>
                  <span>×{quantity}</span>
                </div>
              )}
              <div
                className="flex items-center justify-between border-t pt-1.5 font-semibold"
                style={{
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-color)',
                }}
              >
                <span>Item total</span>
                <span>{formatPrice(itemTotal, currency)}</span>
              </div>
            </div>
          )}

          {validationError && (
            <p
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              {validationError}
            </p>
          )}
        </div>

        {/* Sticky Footer: Quantity Stepper + Add to Cart */}
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-t px-5 py-3.5"
          style={{
            backgroundColor: 'var(--surface-color)',
            borderColor: 'var(--border-color)',
          }}
        >
          <div
            className={`inline-flex items-center border ${btnRadius}`}
            style={{ borderColor: 'var(--border-color)' }}
            role="group"
            aria-label="Item quantity"
          >
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1 || !canSubmit}
              aria-label="Decrease quantity"
              className="flex h-11 w-10 items-center justify-center transition-opacity disabled:opacity-40 cursor-pointer"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-[2rem] text-center text-sm font-semibold tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(99, q + 1))}
              disabled={!canSubmit}
              aria-label="Increase quantity"
              className="flex h-11 w-10 items-center justify-center transition-opacity disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${btnRadius}`}
            style={{
              backgroundColor: 'var(--primary-color)',
              color: 'var(--primary-contrast-color)',
            }}
          >
            {!item.isAvailable ? (
              <span>Currently Unavailable</span>
            ) : orderingDisabled ? (
              <span>{orderingDisabledLabel}</span>
            ) : (
              <span className="tabular-nums">
                {editingCartItem ? 'Update Item' : 'Add to Cart'} —{' '}
                {formatPrice(itemTotal, currency)}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
