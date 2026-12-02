import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { VALIDATION_LIMITS } from '../../constants/defaults';
import type {
  ExtractedReviewCategory,
  ExtractedReviewItem,
  MenuItemAddOn,
  MenuItemVariantGroup,
} from '../../types/models';
import { parseNumericPrice } from '../../utils/currency';
import { Button, Input, Modal, Select } from '../ui';

export interface ExtractedItemEditModalProps {
  open: boolean;
  onClose: () => void;
  currency: string;
  categories: ExtractedReviewCategory[];
  currentCategoryTempId: string;
  item: ExtractedReviewItem | null;
  onSave: (
    updatedItem: ExtractedReviewItem,
    targetCategoryTempId: string
  ) => void;
}

type VegChoice = 'unknown' | 'veg' | 'non-veg';

export function ExtractedItemEditModal({
  open,
  onClose,
  currency,
  categories,
  currentCategoryTempId,
  item,
  onSave,
}: ExtractedItemEditModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceText, setPriceText] = useState('');
  const [targetCategoryId, setTargetCategoryId] = useState('');
  const [vegChoice, setVegChoice] = useState<VegChoice>('unknown');
  const [isVegan, setIsVegan] = useState(false);
  const [isSpicy, setIsSpicy] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [variants, setVariants] = useState<MenuItemVariantGroup[]>([]);
  const [addOns, setAddOns] = useState<MenuItemAddOn[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !item) return;
    setError(null);
    setName(item.name);
    setDescription(item.description);
    setPriceText(item.price === null ? '' : String(item.price));
    setTargetCategoryId(currentCategoryTempId);
    setVegChoice(
      item.isVegetarian === true
        ? 'veg'
        : item.isVegetarian === false
          ? 'non-veg'
          : 'unknown'
    );
    setIsVegan(item.isVegan);
    setIsSpicy(item.isSpicy);
    setIsAvailable(item.isAvailable !== false);
    setVariants(
      item.variants.map((vg) => ({
        ...vg,
        options: vg.options.map((o) => ({ ...o })),
      }))
    );
    setAddOns(item.addOns.map((ao) => ({ ...ao })));
  }, [open, item, currentCategoryTempId]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!item) return;
    setError(null);

    const cleanName = name.trim();
    if (!cleanName) {
      setError('Item name is required.');
      return;
    }

    const cleanVariants = variants
      .map((vg) => ({
        ...vg,
        name: vg.name.trim() || 'Size',
        options: vg.options
          .map((o) => ({
            name: o.name.trim(),
            price:
              Number.isFinite(Number(o.price)) && Number(o.price) >= 0
                ? Math.round(Number(o.price) * 100) / 100
                : 0,
          }))
          .filter((o) => o.name.length > 0),
      }))
      .filter((vg) => vg.options.length > 0);

    const trimmedPrice = priceText.trim();
    let finalPrice: number | null = null;
    if (trimmedPrice.length > 0) {
      const parsedPrice = parseNumericPrice(trimmedPrice);
      if (Number.isNaN(parsedPrice)) {
        setError('Enter a valid numeric price.');
        return;
      }
      finalPrice = parsedPrice;
    } else if (cleanVariants.length > 0) {
      const optionPrices = cleanVariants
        .flatMap((vg) => vg.options.map((o) => o.price))
        .filter((p) => Number.isFinite(p) && p >= 0);
      finalPrice = optionPrices.length > 0 ? Math.min(...optionPrices) : null;
    } else {
      setError('Enter a numeric price or add priced variants before saving.');
      return;
    }

    const cleanAddOns = addOns
      .map((ao) => ({
        ...ao,
        name: ao.name.trim(),
        price:
          Number.isFinite(Number(ao.price)) && Number(ao.price) >= 0
            ? Math.round(Number(ao.price) * 100) / 100
            : 0,
      }))
      .filter((ao) => ao.name.length > 0);

    const isVegetarian: boolean | null =
      vegChoice === 'veg' ? true : vegChoice === 'non-veg' ? false : null;

    onSave(
      {
        ...item,
        name: cleanName,
        description: description.trim(),
        price: finalPrice,
        currency,
        isVegetarian,
        isVegan,
        isSpicy,
        isAvailable,
        variants: cleanVariants,
        addOns: cleanAddOns,
        needsReview: false,
        reviewReason: '',
        included: true,
      },
      targetCategoryId
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit Extracted Item"
      description="Review and refine this dish before importing into your digital menu."
      size="lg"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="extracted-item-form" variant="primary">
            Apply Changes
          </Button>
        </>
      }
    >
      <form id="extracted-item-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <Input
          label="Item Name"
          required
          maxLength={VALIDATION_LIMITS.ITEM_NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Category"
            value={targetCategoryId}
            onChange={(e) => setTargetCategoryId(e.target.value)}
            options={categories.map((c) => ({ value: c.tempId, label: c.name }))}
          />
          <Input
            label={`Price (${currency})`}
            type="number"
            min="0"
            step="0.01"
            placeholder="e.g. 220"
            value={priceText}
            onChange={(e) => setPriceText(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="extracted-item-desc"
            className="block text-sm font-medium text-zinc-800"
          >
            Description
          </label>
          <textarea
            id="extracted-item-desc"
            rows={2}
            maxLength={VALIDATION_LIMITS.ITEM_DESC_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Dietary Classification"
            value={vegChoice}
            onChange={(e) => {
              const next = e.target.value as VegChoice;
              setVegChoice(next);
              if (next !== 'veg') setIsVegan(false);
            }}
            options={[
              { value: 'unknown', label: 'Unknown / Not Specified' },
              { value: 'veg', label: 'Vegetarian' },
              { value: 'non-veg', label: 'Non-Vegetarian' },
            ]}
          />

          <div className="flex items-end gap-2">
            <label className="flex-1 flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isVegan}
                onChange={(e) => {
                  setIsVegan(e.target.checked);
                  if (e.target.checked) setVegChoice('veg');
                }}
                className="h-4 w-4 rounded border-zinc-300 text-emerald-700"
              />
              Vegan
            </label>
            <label className="flex-1 flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isSpicy}
                onChange={(e) => setIsSpicy(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-emerald-700"
              />
              Spicy
            </label>
            <label className="flex-1 flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-emerald-700"
              />
              Available
            </label>
          </div>
        </div>

        {/* Variants */}
        <div className="space-y-2 pt-2 border-t border-zinc-100">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Variants ({variants.length})
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setVariants((prev) => [
                  ...prev,
                  {
                    id: `vg-${Date.now()}`,
                    name: 'Size',
                    required: true,
                    options: [{ name: 'Regular', price: 0 }],
                  },
                ])
              }
            >
              Add Group
            </Button>
          </div>
          {variants.map((vg, vgIdx) => (
            <div key={vg.id} className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={vg.name}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((g, i) => (i === vgIdx ? { ...g, name: e.target.value } : g))
                    )
                  }
                  placeholder="Variant group name (e.g. Size)"
                  className="flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setVariants((prev) => prev.filter((_, i) => i !== vgIdx))}
                  aria-label="Remove variant group"
                  className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {vg.options.map((opt, optIdx) => (
                <div key={optIdx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={opt.name}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((g, i) =>
                          i === vgIdx
                            ? {
                                ...g,
                                options: g.options.map((o, j) =>
                                  j === optIdx ? { ...o, name: e.target.value } : o
                                ),
                              }
                            : g
                        )
                      )
                    }
                    placeholder="Option name (e.g. Small)"
                    className="flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={opt.price}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((g, i) =>
                          i === vgIdx
                            ? {
                                ...g,
                                options: g.options.map((o, j) =>
                                  j === optIdx ? { ...o, price: Number(e.target.value) || 0 } : o
                                ),
                              }
                            : g
                        )
                      )
                    }
                    className="w-24 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setVariants((prev) =>
                        prev.map((g, i) =>
                          i === vgIdx
                            ? { ...g, options: g.options.filter((_, j) => j !== optIdx) }
                            : g
                        )
                      )
                    }
                    aria-label="Remove option"
                    className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setVariants((prev) =>
                    prev.map((g, i) =>
                      i === vgIdx
                        ? { ...g, options: [...g.options, { name: '', price: 0 }] }
                        : g
                    )
                  )
                }
                className="text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                + Add option
              </button>
            </div>
          ))}
        </div>

        {/* Add-ons */}
        <div className="space-y-2 pt-2 border-t border-zinc-100">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Add-ons ({addOns.length})
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setAddOns((prev) => [
                  ...prev,
                  { id: `ao-${Date.now()}`, name: '', price: 0, required: false },
                ])
              }
            >
              Add Add-on
            </Button>
          </div>
          {addOns.map((ao, idx) => (
            <div key={ao.id} className="flex items-center gap-2">
              <input
                type="text"
                value={ao.name}
                onChange={(e) =>
                  setAddOns((prev) =>
                    prev.map((a, i) => (i === idx ? { ...a, name: e.target.value } : a))
                  )
                }
                placeholder="Add-on name"
                className="flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={ao.price}
                onChange={(e) =>
                  setAddOns((prev) =>
                    prev.map((a, i) =>
                      i === idx ? { ...a, price: Number(e.target.value) || 0 } : a
                    )
                  )
                }
                className="w-24 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => setAddOns((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Remove add-on"
                className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </form>
    </Modal>
  );
}
