import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { MENU_TAG_SUGGESTIONS, VALIDATION_LIMITS } from '../../constants/defaults';
import { generateMenuItemId } from '../../services/menuService';
import { uploadMenuItemImage } from '../../services/storageService';
import type {
  MenuCategory,
  MenuItem,
  MenuItemAddOn,
  MenuItemInput,
  MenuItemVariantGroup,
} from '../../types/models';
import { parseNumericPrice } from '../../utils/currency';
import { mapFirebaseError } from '../../utils/errorMapper';
import { Button, Drawer, Input, Select } from '../ui';
import { ImageUploader } from './ImageUploader';

export interface MenuItemDrawerProps {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  currency: string;
  categories: MenuCategory[];
  editingItem: MenuItem | null;
  defaultCategoryId?: string;
  onSave: (
    input: MenuItemInput,
    menuItemId?: string,
    previousImageUrl?: string
  ) => Promise<void>;
}

interface DraftVariantOption {
  name: string;
  priceText: string;
}

interface DraftVariantGroup {
  id: string;
  name: string;
  required: boolean;
  options: DraftVariantOption[];
}

interface DraftAddOn {
  id: string;
  name: string;
  priceText: string;
  required: boolean;
}

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function MenuItemDrawer({
  open,
  onClose,
  restaurantId,
  currency,
  categories,
  editingItem,
  defaultCategoryId,
  onSave,
}: MenuItemDrawerProps) {
  const [preAllocatedId, setPreAllocatedId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priceText, setPriceText] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [isVegetarian, setIsVegetarian] = useState(false);
  const [isVegan, setIsVegan] = useState(false);
  const [isSpicy, setIsSpicy] = useState(false);

  const [isAvailable, setIsAvailable] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [featured, setFeatured] = useState(false);

  const [tags, setTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState('');

  const [variants, setVariants] = useState<DraftVariantGroup[]>([]);
  const [addOns, setAddOns] = useState<DraftAddOn[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCustomTag('');

    if (editingItem) {
      setPreAllocatedId(editingItem.id);
      setName(editingItem.name);
      setDescription(editingItem.description);
      setCategoryId(editingItem.categoryId);
      setPriceText(String(editingItem.price));
      setImageUrl(editingItem.imageUrl);
      setIsVegetarian(editingItem.isVegetarian);
      setIsVegan(editingItem.isVegan);
      setIsSpicy(editingItem.isSpicy);
      setIsAvailable(editingItem.isAvailable);
      setIsPublished(editingItem.isPublished);
      setFeatured(editingItem.featured);
      setTags(editingItem.tags || []);
      setVariants(
        (editingItem.variants || []).map((vg) => ({
          id: vg.id,
          name: vg.name,
          required: vg.required,
          options: vg.options.map((o) => ({
            name: o.name,
            priceText: String(o.price),
          })),
        }))
      );
      setAddOns(
        (editingItem.addOns || []).map((ao) => ({
          id: ao.id,
          name: ao.name,
          priceText: String(ao.price),
          required: ao.required,
        }))
      );
    } else {
      setPreAllocatedId(generateMenuItemId(restaurantId));
      setName('');
      setDescription('');
      setCategoryId(defaultCategoryId || categories[0]?.id || '');
      setPriceText('');
      setImageUrl('');
      setIsVegetarian(false);
      setIsVegan(false);
      setIsSpicy(false);
      setIsAvailable(true);
      setIsPublished(true);
      setFeatured(false);
      setTags([]);
      setVariants([]);
      setAddOns([]);
    }
  }, [open, editingItem, defaultCategoryId, categories, restaurantId]);

  const togglePresetTag = (tag: string) => {
    setTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= VALIDATION_LIMITS.MAX_TAGS) return prev;
      return [...prev, tag];
    });
  };

  const handleAddCustomTag = () => {
    const clean = customTag.trim().slice(0, VALIDATION_LIMITS.TAG_MAX_LEN);
    if (!clean) return;
    if (!tags.includes(clean) && tags.length < VALIDATION_LIMITS.MAX_TAGS) {
      setTags((prev) => [...prev, clean]);
    }
    setCustomTag('');
  };

  // Variants handlers
  const handleAddVariantGroup = () => {
    if (variants.length >= VALIDATION_LIMITS.MAX_VARIANTS) return;
    setVariants((prev) => [
      ...prev,
      {
        id: makeLocalId('vg'),
        name: '',
        required: true,
        options: [
          { name: 'Regular', priceText: '' },
          { name: 'Large', priceText: '' },
        ],
      },
    ]);
  };

  const handleUpdateVariantGroup = (
    groupId: string,
    patch: Partial<Pick<DraftVariantGroup, 'name' | 'required'>>
  ) => {
    setVariants((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, ...patch } : g))
    );
  };

  const handleRemoveVariantGroup = (groupId: string) => {
    setVariants((prev) => prev.filter((g) => g.id !== groupId));
  };

  const handleAddVariantOption = (groupId: string) => {
    setVariants((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, options: [...g.options, { name: '', priceText: '' }] }
          : g
      )
    );
  };

  const handleUpdateVariantOption = (
    groupId: string,
    optionIdx: number,
    patch: Partial<DraftVariantOption>
  ) => {
    setVariants((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              options: g.options.map((opt, idx) =>
                idx === optionIdx ? { ...opt, ...patch } : opt
              ),
            }
          : g
      )
    );
  };

  const handleRemoveVariantOption = (groupId: string, optionIdx: number) => {
    setVariants((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, options: g.options.filter((_, idx) => idx !== optionIdx) }
          : g
      )
    );
  };

  // Add-ons handlers
  const handleAddAddOn = () => {
    if (addOns.length >= VALIDATION_LIMITS.MAX_ADDONS) return;
    setAddOns((prev) => [
      ...prev,
      { id: makeLocalId('ao'), name: '', priceText: '', required: false },
    ]);
  };

  const handleUpdateAddOn = (addOnId: string, patch: Partial<DraftAddOn>) => {
    setAddOns((prev) =>
      prev.map((ao) => (ao.id === addOnId ? { ...ao, ...patch } : ao))
    );
  };

  const handleRemoveAddOn = (addOnId: string) => {
    setAddOns((prev) => prev.filter((ao) => ao.id !== addOnId));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Item name is required.');
      return;
    }

    if (!categoryId) {
      setError('Please select a category for this item.');
      return;
    }

    const parsedPrice = parseNumericPrice(priceText);
    if (Number.isNaN(parsedPrice)) {
      setError('Enter a valid non-negative numeric price.');
      return;
    }

    // Parse variants cleanly
    const cleanVariants: MenuItemVariantGroup[] = [];
    for (const group of variants) {
      const groupName = group.name.trim();
      const nonEmptyOptions = group.options.filter((o) => o.name.trim().length > 0);
      if (!groupName && nonEmptyOptions.length === 0) continue;
      if (!groupName) {
        setError('Please enter a name for every variant group.');
        return;
      }
      if (nonEmptyOptions.length === 0) {
        setError(`Add at least one option to variant group "${groupName}".`);
        return;
      }
      const parsedOptions = [];
      for (const opt of nonEmptyOptions) {
        const optPrice = opt.priceText.trim() === '' ? 0 : parseNumericPrice(opt.priceText);
        if (Number.isNaN(optPrice)) {
          setError(`Enter a valid numeric price for "${opt.name}" in "${groupName}".`);
          return;
        }
        parsedOptions.push({ name: opt.name.trim(), price: optPrice });
      }
      cleanVariants.push({
        id: group.id,
        name: groupName,
        required: group.required,
        options: parsedOptions,
      });
    }

    // Parse add-ons cleanly
    const cleanAddOns: MenuItemAddOn[] = [];
    for (const ao of addOns) {
      const aoName = ao.name.trim();
      if (!aoName && !ao.priceText.trim()) continue;
      if (!aoName) {
        setError('Please enter a name for every add-on.');
        return;
      }
      const aoPrice = ao.priceText.trim() === '' ? 0 : parseNumericPrice(ao.priceText);
      if (Number.isNaN(aoPrice)) {
        setError(`Enter a valid numeric price for add-on "${aoName}".`);
        return;
      }
      cleanAddOns.push({
        id: ao.id,
        name: aoName,
        price: aoPrice,
        required: ao.required,
      });
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          categoryId,
          name: trimmedName,
          description: description.trim(),
          price: parsedPrice,
          imageUrl,
          isVegetarian,
          isVegan,
          isSpicy,
          isAvailable,
          isPublished,
          featured,
          variants: cleanVariants,
          addOns: cleanAddOns,
          tags,
        },
        editingItem ? editingItem.id : preAllocatedId,
        editingItem?.imageUrl
      );
      onClose();
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not save menu item. Please try again.');
      setError(mapped.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={submitting ? () => undefined : onClose}
      title={editingItem ? 'Edit Menu Item' : 'Add Menu Item'}
      description="Configure pricing, dietary details, variants, and add-ons."
      side="right"
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="menu-item-form" variant="primary" loading={submitting}>
            Save Item
          </Button>
        </div>
      }
    >
      <form id="menu-item-form" onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* Basic Information */}
        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Item Details
          </h3>

          <Input
            label="Item Name"
            required
            maxLength={VALIDATION_LIMITS.ITEM_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Paneer Butter Masala"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />

            <Input
              label={`Price (${currency})`}
              required
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
              placeholder="280"
              helperText="Stored as a numeric value for accurate ordering."
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="menu-item-description"
              className="block text-sm font-medium text-zinc-800"
            >
              Description
            </label>
            <textarea
              id="menu-item-description"
              rows={3}
              maxLength={VALIDATION_LIMITS.ITEM_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key ingredients, portion notes, or preparation style."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>

          <ImageUploader
            label="Item Photo"
            imageUrl={imageUrl}
            onChange={setImageUrl}
            disabled={submitting}
            onUploadFile={async (file, onProgress) => {
              const targetId = editingItem?.id || preAllocatedId;
              const res = await uploadMenuItemImage(restaurantId, targetId, file, onProgress);
              return res.downloadUrl;
            }}
          />
        </section>

        {/* Dietary & Status */}
        <section className="space-y-4 pt-4 border-t border-zinc-100">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Dietary &amp; Visibility
          </h3>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="flex items-center gap-2.5 rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-zinc-800 cursor-pointer hover:bg-zinc-50">
              <input
                type="checkbox"
                checked={isVegetarian}
                onChange={(e) => setIsVegetarian(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
              />
              <span>Vegetarian</span>
            </label>
            <label className="flex items-center gap-2.5 rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-zinc-800 cursor-pointer hover:bg-zinc-50">
              <input
                type="checkbox"
                checked={isVegan}
                onChange={(e) => {
                  setIsVegan(e.target.checked);
                  if (e.target.checked) setIsVegetarian(true);
                }}
                className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
              />
              <span>Vegan</span>
            </label>
            <label className="flex items-center gap-2.5 rounded-lg border border-zinc-200 px-3 py-2.5 text-sm text-zinc-800 cursor-pointer hover:bg-zinc-50">
              <input
                type="checkbox"
                checked={isSpicy}
                onChange={(e) => setIsSpicy(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
              />
              <span>Spicy</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
              />
              <div>
                <span className="block text-sm font-medium text-zinc-900">Available</span>
                <span className="block text-xs text-zinc-500">In stock today</span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
              />
              <div>
                <span className="block text-sm font-medium text-zinc-900">Published</span>
                <span className="block text-xs text-zinc-500">Shown to guests</span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
              />
              <div>
                <span className="block text-sm font-medium text-zinc-900">Featured</span>
                <span className="block text-xs text-zinc-500">Highlight dish</span>
              </div>
            </label>
          </div>
        </section>

        {/* Tags */}
        <section className="space-y-3 pt-4 border-t border-zinc-100">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Tags
            </h3>
            <span className="text-xs text-zinc-400">
              {tags.length}/{VALIDATION_LIMITS.MAX_TAGS}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {MENU_TAG_SUGGESTIONS.map((preset) => {
              const selected = tags.includes(preset);
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => togglePresetTag(preset)}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={customTag}
              maxLength={VALIDATION_LIMITS.TAG_MAX_LEN}
              onChange={(e) => setCustomTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomTag();
                }
              }}
              placeholder="Add custom tag (e.g., Gluten Free)…"
              className="flex-1 min-h-[40px] rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddCustomTag}
              disabled={!customTag.trim() || tags.length >= VALIDATION_LIMITS.MAX_TAGS}
            >
              Add Tag
            </Button>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-800"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                    aria-label={`Remove tag ${tag}`}
                    className="text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Variants Builder */}
        <section className="space-y-3 pt-4 border-t border-zinc-100">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Variants
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Portion sizes, bases, or spice levels with individual pricing.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddVariantGroup}
              disabled={variants.length >= VALIDATION_LIMITS.MAX_VARIANTS}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Add Variant Group
            </Button>
          </div>

          {variants.length === 0 ? (
            <p className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50/50 px-3.5 py-3 text-xs text-zinc-500">
              No variant groups configured. Add groups such as Size (Regular / Large) or Portion (Half / Full).
            </p>
          ) : (
            <div className="space-y-3">
              {variants.map((group) => (
                <div
                  key={group.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      type="text"
                      value={group.name}
                      maxLength={60}
                      onChange={(e) =>
                        handleUpdateVariantGroup(group.id, { name: e.target.value })
                      }
                      placeholder="Group name (e.g., Size, Portion)"
                      className="flex-1 min-w-[160px] min-h-[38px] rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none"
                    />
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={group.required}
                        onChange={(e) =>
                          handleUpdateVariantGroup(group.id, { required: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
                      />
                      Required
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveVariantGroup(group.id)}
                      aria-label="Remove variant group"
                      className="p-2 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {group.options.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={opt.name}
                          maxLength={60}
                          onChange={(e) =>
                            handleUpdateVariantOption(group.id, idx, { name: e.target.value })
                          }
                          placeholder="Option (e.g., Full)"
                          className="flex-1 min-h-[38px] rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none"
                        />
                        <div className="relative w-28">
                          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                            {currency}
                          </span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            value={opt.priceText}
                            onChange={(e) =>
                              handleUpdateVariantOption(group.id, idx, {
                                priceText: e.target.value,
                              })
                            }
                            placeholder="0"
                            className="w-full min-h-[38px] rounded-lg border border-zinc-300 bg-white pl-11 pr-2.5 py-1.5 font-mono text-sm text-zinc-900 tabular-nums focus:border-emerald-700 focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveVariantOption(group.id, idx)}
                          aria-label="Remove option"
                          className="p-2 rounded-lg text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 cursor-pointer"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAddVariantOption(group.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add option
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Add-ons Builder */}
        <section className="space-y-3 pt-4 border-t border-zinc-100">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Add-ons
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Optional extras such as Extra Cheese, Butter Naan, or Dip.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddAddOn}
              disabled={addOns.length >= VALIDATION_LIMITS.MAX_ADDONS}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Add Add-on
            </Button>
          </div>

          {addOns.length === 0 ? (
            <p className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50/50 px-3.5 py-3 text-xs text-zinc-500">
              No add-ons configured for this dish.
            </p>
          ) : (
            <div className="space-y-2">
              {addOns.map((ao) => (
                <div
                  key={ao.id}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50/60 p-2.5"
                >
                  <input
                    type="text"
                    value={ao.name}
                    maxLength={80}
                    onChange={(e) => handleUpdateAddOn(ao.id, { name: e.target.value })}
                    placeholder="Add-on name (e.g., Extra Cheese)"
                    className="flex-1 min-w-[150px] min-h-[38px] rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none"
                  />
                  <div className="relative w-28">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                      {currency}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={ao.priceText}
                      onChange={(e) => handleUpdateAddOn(ao.id, { priceText: e.target.value })}
                      placeholder="40"
                      className="w-full min-h-[38px] rounded-lg border border-zinc-300 bg-white pl-11 pr-2.5 py-1.5 font-mono text-sm text-zinc-900 tabular-nums focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 cursor-pointer px-1">
                    <input
                      type="checkbox"
                      checked={ao.required}
                      onChange={(e) =>
                        handleUpdateAddOn(ao.id, { required: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
                    />
                    Req.
                  </label>
                  <button
                    type="button"
                    onClick={() => handleRemoveAddOn(ao.id)}
                    aria-label="Remove add-on"
                    className="p-2 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </form>
    </Drawer>
  );
}
