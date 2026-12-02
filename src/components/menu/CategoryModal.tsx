import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { VALIDATION_LIMITS } from '../../constants/defaults';
import { generateCategoryId } from '../../services/categoryService';
import { uploadCategoryImage } from '../../services/storageService';
import type { MenuCategory, MenuCategoryInput } from '../../types/models';
import { mapFirebaseError } from '../../utils/errorMapper';
import { hasDuplicateCategoryName } from '../../utils/menuHelpers';
import { Button, Input, Modal } from '../ui';
import { ImageUploader } from './ImageUploader';

export interface CategoryModalProps {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  existingCategories: MenuCategory[];
  editingCategory: MenuCategory | null;
  onSave: (
    input: MenuCategoryInput,
    categoryId?: string,
    previousImageUrl?: string
  ) => Promise<void>;
}

export function CategoryModal({
  open,
  onClose,
  restaurantId,
  existingCategories,
  editingCategory,
  onSave,
}: CategoryModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preAllocatedId, setPreAllocatedId] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingCategory) {
      setName(editingCategory.name);
      setDescription(editingCategory.description);
      setImageUrl(editingCategory.imageUrl);
      setIsActive(editingCategory.isActive);
      setIsPublished(editingCategory.isPublished);
      setPreAllocatedId(editingCategory.id);
    } else {
      setName('');
      setDescription('');
      setImageUrl('');
      setIsActive(true);
      setIsPublished(true);
      setPreAllocatedId(generateCategoryId(restaurantId));
    }
  }, [open, editingCategory, restaurantId]);

  const isDuplicate = useMemo(
    () => hasDuplicateCategoryName(existingCategories, name, editingCategory?.id),
    [existingCategories, name, editingCategory]
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Category name is required.');
      return;
    }

    if (isDuplicate) {
      setError('A category with this name already exists in this restaurant.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          name: trimmedName,
          description: description.trim(),
          imageUrl,
          isActive,
          isPublished,
        },
        editingCategory ? editingCategory.id : preAllocatedId,
        editingCategory?.imageUrl
      );
      onClose();
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not save category. Please try again.');
      setError(mapped.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      title={editingCategory ? 'Edit Category' : 'Add Category'}
      description="Organize your menu dishes into clear sections for guests."
      size="md"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" variant="primary" loading={submitting}>
            Save Category
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <Input
          label="Category Name"
          required
          maxLength={VALIDATION_LIMITS.CATEGORY_NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Starters, Mains, Beverages"
          error={isDuplicate ? 'Another category already uses this name.' : undefined}
        />

        <div className="space-y-1.5">
          <label
            htmlFor="category-description"
            className="block text-sm font-medium text-zinc-800"
          >
            Description
          </label>
          <textarea
            id="category-description"
            rows={2}
            maxLength={VALIDATION_LIMITS.CATEGORY_DESC_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional short note displayed under the category heading."
            className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
          />
        </div>

        <ImageUploader
          label="Category Image"
          imageUrl={imageUrl}
          onChange={setImageUrl}
          disabled={submitting}
          onUploadFile={async (file, onProgress) => {
            const targetId = editingCategory?.id || preAllocatedId;
            const res = await uploadCategoryImage(restaurantId, targetId, file, onProgress);
            return res.downloadUrl;
          }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <label className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
            />
            <div>
              <span className="block text-sm font-medium text-zinc-900">Active</span>
              <span className="block text-xs text-zinc-500">
                Inactive categories are hidden from service.
              </span>
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
            />
            <div>
              <span className="block text-sm font-medium text-zinc-900">Published</span>
              <span className="block text-xs text-zinc-500">
                Visible on your live customer QR menu.
              </span>
            </div>
          </label>
        </div>
      </form>
    </Modal>
  );
}
