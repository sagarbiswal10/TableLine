import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Edit3,
  ExternalLink,
  FolderPlus,
  Globe,
  GripVertical,
  Layers,
  Plus,
  ScanLine,
  Search,
  Star,
  Store,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { buildCustomerMenuPath, ROUTES } from '../../constants/routes';
import { useCategories } from '../../hooks/useCategories';
import { useMenuItems } from '../../hooks/useMenuItems';
import { useRestaurant } from '../../hooks/useRestaurant';
import { useToast } from '../../hooks/useToast';
import type { BulkMenuItemAction } from '../../services/menuService';
import type {
  MenuCategory,
  MenuCategoryInput,
  MenuFilterType,
  MenuItem,
  MenuItemInput,
} from '../../types/models';
import { formatPrice } from '../../utils/currency';
import { mapFirebaseError } from '../../utils/errorMapper';
import { filterMenuItems, reorderByIndex } from '../../utils/menuHelpers';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
} from '../../components/ui';
import { CategoryModal } from '../../components/menu/CategoryModal';
import { MenuItemDrawer } from '../../components/menu/MenuItemDrawer';
import { MenuDashboardSkeleton } from '../../components/menu/MenuSkeletons';

const FILTER_TABS: { key: MenuFilterType; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'available', label: 'Available' },
  { key: 'unavailable', label: 'Unavailable' },
  { key: 'published', label: 'Published' },
  { key: 'draft', label: 'Draft' },
  { key: 'vegetarian', label: 'Vegetarian' },
  { key: 'vegan', label: 'Vegan' },
  { key: 'spicy', label: 'Spicy' },
];

export function AdminMenuPage() {
  const toast = useToast();
  const {
    memberships,
    restaurant,
    loading: restaurantLoading,
    saving: restaurantSaving,
    togglePublished,
  } = useRestaurant();

  const restaurantId = restaurant?.restaurantId ?? null;
  const currency = restaurant?.currency || 'INR';

  const {
    categories,
    loading: categoriesLoading,
    error: categoriesError,
    reload: reloadCategories,
    addCategory,
    editCategory,
    removeCategory,
    reorder: reorderCats,
  } = useCategories(restaurantId);

  const {
    items,
    loading: itemsLoading,
    error: itemsError,
    reload: reloadItems,
    addItem,
    editItem,
    removeItem,
    duplicateItem,
    toggleFlag,
    reorderCategoryItems,
    runBulkAction,
  } = useMenuItems(restaurantId);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<MenuFilterType>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  // Bulk selection
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);

  // Modals & Drawers
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<MenuCategory | null>(null);
  const [categoryDeleting, setCategoryDeleting] = useState(false);

  const [itemDrawerOpen, setItemDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [defaultItemCategoryId, setDefaultItemCategoryId] = useState<string | undefined>();
  const [deletingItem, setDeletingItem] = useState<MenuItem | null>(null);
  const [itemDeleting, setItemDeleting] = useState(false);

  // Drag & drop state
  const [dragCategoryIndex, setDragCategoryIndex] = useState<number | null>(null);
  const [dragItemState, setDragItemState] = useState<{
    categoryId: string;
    index: number;
  } | null>(null);

  const categoriesById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const itemCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.categoryId, (map.get(item.categoryId) ?? 0) + 1);
    }
    return map;
  }, [items]);

  // Real Firestore summary KPIs
  const summary = useMemo(() => {
    const publishedItems = items.filter((i) => i.isPublished).length;
    const unavailableItems = items.filter((i) => !i.isAvailable).length;
    return {
      totalCategories: categories.length,
      totalItems: items.length,
      publishedItems,
      unavailableItems,
    };
  }, [categories, items]);

  const filteredItems = useMemo(
    () =>
      filterMenuItems(items, categoriesById, searchQuery, activeFilter, selectedCategoryId),
    [items, categoriesById, searchQuery, activeFilter, selectedCategoryId]
  );

  const isFilteredView =
    searchQuery.trim().length > 0 || activeFilter !== 'all';

  // Group filtered items by category in sortOrder
  const groupedSections = useMemo(() => {
    const groups: { category: MenuCategory; items: MenuItem[] }[] = [];
    const targetCategories =
      selectedCategoryId === 'all'
        ? categories
        : categories.filter((c) => c.id === selectedCategoryId);

    for (const cat of targetCategories) {
      const catItems = filteredItems
        .filter((it) => it.categoryId === cat.id)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      if (catItems.length > 0 || (!isFilteredView && selectedCategoryId === cat.id)) {
        groups.push({ category: cat, items: catItems });
      }
    }
    return groups;
  }, [categories, filteredItems, selectedCategoryId, isFilteredView]);

  if (restaurantLoading || (restaurant && (categoriesLoading || itemsLoading))) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-zinc-900">Menu Management</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Manage categories, dishes, pricing, variants, and customer visibility.
            </p>
          </div>
        </div>
        <MenuDashboardSkeleton />
      </div>
    );
  }

  if (memberships.length === 0 || !restaurant) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <EmptyState
          icon={<Store className="h-5 w-5" />}
          title="No restaurant selected"
          description="Create your restaurant workspace first to start managing categories and menu items."
          action={
            <ButtonLink
              to={ROUTES.ONBOARDING}
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Create Restaurant
            </ButtonLink>
          }
        />
      </div>
    );
  }

  if (categoriesError || itemsError) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <ErrorState
          title="Could not load menu data"
          message={categoriesError || itemsError || 'Please try again.'}
          onRetry={() => {
            void reloadCategories();
            void reloadItems();
          }}
        />
      </div>
    );
  }

  // Restaurant publish toggle
  const handleToggleRestaurantPublish = async () => {
    const nextValue = !restaurant.isPublished;
    try {
      await togglePublished(nextValue);
      toast.success(
        nextValue ? 'Restaurant menu published' : 'Restaurant moved to draft',
        nextValue
          ? 'Guests can now open your published categories and items via your QR link.'
          : 'Your public customer menu is now hidden from guests.'
      );
    } catch (err) {
      toast.error(
        'Could not update visibility',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  // Category CRUD handlers
  const handleOpenAddCategory = () => {
    setEditingCategory(null);
    setCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (cat: MenuCategory) => {
    setEditingCategory(cat);
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (
    input: MenuCategoryInput,
    categoryId?: string,
    previousImageUrl?: string
  ) => {
    if (editingCategory) {
      await editCategory(editingCategory.id, input, previousImageUrl);
      toast.success('Category updated', `"${input.name}" has been saved.`);
    } else {
      await addCategory(input, categoryId);
      toast.success('Category created', `"${input.name}" is ready for menu items.`);
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deletingCategory) return;
    const count = itemCountByCategory.get(deletingCategory.id) ?? 0;
    if (count > 0) {
      toast.warning(
        'Cannot delete category',
        'This category contains menu items. Move or remove the items before deleting.'
      );
      setDeletingCategory(null);
      return;
    }

    setCategoryDeleting(true);
    try {
      await removeCategory(deletingCategory, count);
      if (selectedCategoryId === deletingCategory.id) {
        setSelectedCategoryId('all');
      }
      toast.success('Category deleted', `"${deletingCategory.name}" was removed.`);
      setDeletingCategory(null);
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not delete category.');
      toast.error('Delete failed', mapped.message);
    } finally {
      setCategoryDeleting(false);
    }
  };

  const handleMoveCategory = async (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= categories.length) return;
    const reordered = reorderByIndex(categories, fromIndex, toIndex);
    try {
      await reorderCats(reordered);
      toast.success('Categories reordered', 'Display order saved.');
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not save category order.');
      toast.error('Reorder failed', mapped.message);
    }
  };

  // Menu Item CRUD handlers
  const handleOpenAddItem = (preferredCategoryId?: string) => {
    if (categories.length === 0) {
      toast.info('Create a category first', 'Add at least one menu category before adding items.');
      handleOpenAddCategory();
      return;
    }
    setEditingItem(null);
    setDefaultItemCategoryId(
      preferredCategoryId ||
        (selectedCategoryId !== 'all' ? selectedCategoryId : categories[0]?.id)
    );
    setItemDrawerOpen(true);
  };

  const handleOpenEditItem = (item: MenuItem) => {
    setEditingItem(item);
    setDefaultItemCategoryId(item.categoryId);
    setItemDrawerOpen(true);
  };

  const handleSaveItem = async (
    input: MenuItemInput,
    menuItemId?: string,
    previousImageUrl?: string
  ) => {
    if (editingItem) {
      await editItem(editingItem.id, input, previousImageUrl);
      toast.success('Item updated', `"${input.name}" has been updated.`);
    } else {
      await addItem(input, menuItemId);
      toast.success('Item added', `"${input.name}" was added to your menu.`);
    }
  };

  const handleDuplicateItem = async (item: MenuItem) => {
    try {
      await duplicateItem(item);
      toast.success('Item duplicated', `Created "${item.name} (Copy)" as a draft.`);
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not duplicate menu item.');
      toast.error('Duplicate failed', mapped.message);
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!deletingItem) return;
    setItemDeleting(true);
    try {
      await removeItem(deletingItem);
      setSelectedItemIds((prev) => {
        const next = new Set(prev);
        next.delete(deletingItem.id);
        return next;
      });
      toast.success('Item deleted', `"${deletingItem.name}" was permanently removed.`);
      setDeletingItem(null);
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not delete menu item.');
      toast.error('Delete failed', mapped.message);
    } finally {
      setItemDeleting(false);
    }
  };

  const handleQuickToggle = async (
    item: MenuItem,
    field: 'isAvailable' | 'isPublished'
  ) => {
    const nextValue = !item[field];
    try {
      await toggleFlag(item.id, field, nextValue);
      if (field === 'isAvailable') {
        toast.info(
          nextValue ? 'Marked available' : 'Marked unavailable',
          `"${item.name}" is now ${nextValue ? 'available' : 'unavailable'}.`
        );
      } else {
        toast.info(
          nextValue ? 'Published to menu' : 'Moved to draft',
          `"${item.name}" is now ${nextValue ? 'visible to customers' : 'hidden from customers'}.`
        );
      }
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not update item status.');
      toast.error('Update failed', mapped.message);
    }
  };

  const handleMoveItemInCategory = async (
    categoryId: string,
    categoryItems: MenuItem[],
    fromIndex: number,
    toIndex: number
  ) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= categoryItems.length) return;
    const reordered = reorderByIndex(categoryItems, fromIndex, toIndex);
    try {
      await reorderCategoryItems(categoryId, reordered);
      toast.success('Items reordered', 'Menu display order updated.');
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not save item order.');
      toast.error('Reorder failed', mapped.message);
    }
  };

  // Selection & bulk actions
  const toggleSelectItem = (itemId: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const allVisibleSelected =
    filteredItems.length > 0 && filteredItems.every((it) => selectedItemIds.has(it.id));

  const handleToggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedItemIds(new Set());
    } else {
      setSelectedItemIds(new Set(filteredItems.map((it) => it.id)));
    }
  };

  const handleBulkAction = async (action: BulkMenuItemAction) => {
    const ids = Array.from(selectedItemIds);
    if (ids.length === 0) return;

    setBulkLoading(true);
    try {
      await runBulkAction(ids, action);
      setSelectedItemIds(new Set());
      const labelMap: Record<BulkMenuItemAction, string> = {
        publish: 'Published',
        unpublish: 'Moved to draft',
        markAvailable: 'Marked available',
        markUnavailable: 'Marked unavailable',
      };
      toast.success(
        labelMap[action],
        `Updated ${ids.length} menu ${ids.length === 1 ? 'item' : 'items'}.`
      );
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Bulk update failed.');
      toast.error('Bulk update failed', mapped.message);
    } finally {
      setBulkLoading(false);
    }
  };

  const deletingCategoryItemCount = deletingCategory
    ? itemCountByCategory.get(deletingCategory.id) ?? 0
    : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-zinc-900">
              Menu Management
            </h2>
            <Badge tone={restaurant.isPublished ? 'success' : 'neutral'}>
              {restaurant.isPublished ? 'Menu Live' : 'Storefront Draft'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            Organize categories, manage dish availability and pricing, or scan a physical menu with AI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            loading={restaurantSaving}
            onClick={() => void handleToggleRestaurantPublish()}
            leftIcon={<Globe className="h-4 w-4" />}
          >
            {restaurant.isPublished ? 'Unpublish Menu' : 'Publish Menu'}
          </Button>
          <ButtonLink
            to={ROUTES.ADMIN_MENU_SCANNER}
            variant="secondary"
            size="sm"
            leftIcon={<ScanLine className="h-4 w-4 text-emerald-700" />}
          >
            AI Scan Menu
          </ButtonLink>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleOpenAddCategory}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Category
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => handleOpenAddItem()}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Item
          </Button>
        </div>
      </div>

      {/* Real Firestore KPI Summary Strip */}
      <section aria-label="Menu summary metrics">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card padding="md">
            <p className="text-xs font-medium text-zinc-500">Total Categories</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-zinc-900 tabular-nums">
              {summary.totalCategories}
            </p>
          </Card>
          <Card padding="md">
            <p className="text-xs font-medium text-zinc-500">Total Items</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-zinc-900 tabular-nums">
              {summary.totalItems}
            </p>
          </Card>
          <Card padding="md">
            <p className="text-xs font-medium text-zinc-500">Published Items</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-emerald-700 tabular-nums">
              {summary.publishedItems}
            </p>
          </Card>
          <Card padding="md">
            <p className="text-xs font-medium text-zinc-500">Unavailable Items</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-amber-700 tabular-nums">
              {summary.unavailableItems}
            </p>
          </Card>
        </div>
      </section>

      {/* Main Two-Column Content */}
      {categories.length === 0 ? (
        <EmptyState
          icon={<FolderPlus className="h-5 w-5" />}
          title="Create your first menu category."
          description="Start by adding categories like Starters, Mains, or Beverages—or upload your existing physical menu to extract categories and dishes automatically."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Button
                variant="primary"
                onClick={handleOpenAddCategory}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add Category
              </Button>
              <ButtonLink
                to={ROUTES.ADMIN_MENU_SCANNER}
                variant="secondary"
                leftIcon={<ScanLine className="h-4 w-4" />}
              >
                AI Scan Menu
              </ButtonLink>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Categories Column */}
          <section aria-label="Menu categories" className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-900">Categories</h3>
              <span className="text-xs text-zinc-500">Drag or use arrows to reorder</span>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                  selectedCategoryId === 'all'
                    ? 'border-emerald-700 bg-emerald-50/70 text-emerald-950'
                    : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Layers className="h-4 w-4 text-zinc-500 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-medium truncate">All Categories</span>
                </div>
                <span className="font-mono text-xs font-medium text-zinc-500 tabular-nums">
                  {items.length}
                </span>
              </button>

              {categories.map((cat, idx) => {
                const count = itemCountByCategory.get(cat.id) ?? 0;
                const isSelected = selectedCategoryId === cat.id;

                return (
                  <div
                    key={cat.id}
                    draggable
                    onDragStart={() => setDragCategoryIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragCategoryIndex !== null && dragCategoryIndex !== idx) {
                        void handleMoveCategory(dragCategoryIndex, idx);
                      }
                      setDragCategoryIndex(null);
                    }}
                    onDragEnd={() => setDragCategoryIndex(null)}
                    className={`rounded-xl border bg-white transition-colors ${
                      isSelected
                        ? 'border-emerald-700 ring-1 ring-emerald-700/20'
                        : 'border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 p-2.5">
                      <span
                        className="p-1 text-zinc-400 cursor-grab active:cursor-grabbing shrink-0"
                        title="Drag to reorder category"
                        aria-hidden="true"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>

                      <button
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className="flex-1 min-w-0 text-left py-0.5 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-zinc-900 truncate">
                            {cat.name}
                          </span>
                          <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                            ({count})
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge tone={cat.isPublished ? 'success' : 'neutral'}>
                            {cat.isPublished ? 'Published' : 'Draft'}
                          </Badge>
                          {!cat.isActive && <Badge tone="warning">Inactive</Badge>}
                        </div>
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveCategory(idx, idx - 1)}
                          aria-label={`Move ${cat.name} up`}
                          className="p-1.5 rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === categories.length - 1}
                          onClick={() => void handleMoveCategory(idx, idx + 1)}
                          aria-label={`Move ${cat.name} down`}
                          className="p-1.5 rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditCategory(cat)}
                          aria-label={`Edit ${cat.name}`}
                          className="p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingCategory(cat)}
                          aria-label={`Delete ${cat.name}`}
                          className="p-1.5 rounded-md text-zinc-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-1">
              <ButtonLink
                to={buildCustomerMenuPath(restaurant.slug)}
                variant="ghost"
                size="sm"
                fullWidth
                rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
              >
                Preview Public Customer Menu
              </ButtonLink>
            </div>
          </section>

          {/* Menu Items Column */}
          <section aria-label="Menu items" className="lg:col-span-8 space-y-4">
            {/* Search & Filters */}
            <Card padding="sm" className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search menu..."
                    aria-label="Search menu"
                    className="w-full min-h-[42px] rounded-lg border border-zinc-300 bg-white pl-9 pr-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                  />
                </div>

                {filteredItems.length > 0 && (
                  <label className="inline-flex items-center gap-2 px-3 min-h-[42px] rounded-lg border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={handleToggleSelectAllVisible}
                      className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
                    />
                    Select visible ({filteredItems.length})
                  </label>
                )}
              </div>

              <div
                role="tablist"
                aria-label="Filter menu items"
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
              >
                {FILTER_TABS.map((tab) => {
                  const active = activeFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveFilter(tab.key)}
                      className={`min-h-[34px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-zinc-900 text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* Bulk Actions Bar */}
            {selectedItemIds.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                <span className="text-sm font-medium text-emerald-950">
                  {selectedItemIds.size}{' '}
                  {selectedItemIds.size === 1 ? 'item' : 'items'} selected
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={bulkLoading}
                    onClick={() => void handleBulkAction('publish')}
                  >
                    Publish
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={bulkLoading}
                    onClick={() => void handleBulkAction('unpublish')}
                  >
                    Unpublish
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={bulkLoading}
                    onClick={() => void handleBulkAction('markAvailable')}
                  >
                    Mark Available
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={bulkLoading}
                    onClick={() => void handleBulkAction('markUnavailable')}
                  >
                    Mark Unavailable
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={bulkLoading}
                    onClick={() => setSelectedItemIds(new Set())}
                  >
                    Clear
                  </Button>
                </div>
              </div>
            )}

            {/* Menu Items List */}
            {items.length === 0 ? (
              <EmptyState
                icon={<UtensilsCrossed className="h-5 w-5" />}
                title="Add your first menu item or scan your physical menu with AI."
                description="Add dishes manually with variants and add-ons, or let the AI Menu Scanner digitize your printed menu in seconds."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Button
                      variant="primary"
                      onClick={() => handleOpenAddItem()}
                      leftIcon={<Plus className="h-4 w-4" />}
                    >
                      Add Item
                    </Button>
                    <ButtonLink
                      to={ROUTES.ADMIN_MENU_SCANNER}
                      variant="secondary"
                      leftIcon={<ScanLine className="h-4 w-4" />}
                    >
                      AI Scan Menu
                    </ButtonLink>
                  </div>
                }
              />
            ) : filteredItems.length === 0 ? (
              <EmptyState
                icon={<Search className="h-5 w-5" />}
                title="No matching menu items"
                description="Try clearing your search term or switching to another filter."
                action={
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveFilter('all');
                      setSelectedCategoryId('all');
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <div className="space-y-6">
                {groupedSections.map(({ category, items: catItems }) => (
                  <div key={category.id} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-sm font-semibold text-zinc-900 truncate">
                          {category.name}
                        </h3>
                        <span className="font-mono text-xs text-zinc-500 tabular-nums">
                          {catItems.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenAddItem(category.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add item here
                      </button>
                    </div>

                    {catItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-zinc-200 bg-white px-4 py-6 text-center text-xs text-zinc-500">
                        No dishes in this category yet.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {catItems.map((item, idx) => {
                          const isChecked = selectedItemIds.has(item.id);
                          return (
                            <div
                              key={item.id}
                              draggable={!isFilteredView}
                              onDragStart={() =>
                                setDragItemState({ categoryId: category.id, index: idx })
                              }
                              onDragOver={(e) => {
                                if (!isFilteredView && dragItemState?.categoryId === category.id) {
                                  e.preventDefault();
                                }
                              }}
                              onDrop={() => {
                                if (
                                  !isFilteredView &&
                                  dragItemState &&
                                  dragItemState.categoryId === category.id &&
                                  dragItemState.index !== idx
                                ) {
                                  void handleMoveItemInCategory(
                                    category.id,
                                    catItems,
                                    dragItemState.index,
                                    idx
                                  );
                                }
                                setDragItemState(null);
                              }}
                              onDragEnd={() => setDragItemState(null)}
                              className={`rounded-xl border bg-white p-3.5 transition-colors ${
                                isChecked
                                  ? 'border-emerald-700 bg-emerald-50/30'
                                  : 'border-zinc-200 hover:border-zinc-300'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <div className="flex items-center gap-1.5 pt-1 shrink-0">
                                  {!isFilteredView && (
                                    <span
                                      className="hidden sm:inline-flex text-zinc-400 cursor-grab active:cursor-grabbing"
                                      title="Drag to reorder item"
                                      aria-hidden="true"
                                    >
                                      <GripVertical className="h-4 w-4" />
                                    </span>
                                  )}
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleSelectItem(item.id)}
                                    aria-label={`Select ${item.name}`}
                                    className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700 cursor-pointer"
                                  />
                                </div>

                                {item.imageUrl ? (
                                  <img
                                    src={item.imageUrl}
                                    alt={item.name}
                                    className="h-14 w-14 rounded-lg object-cover border border-zinc-200 shrink-0 bg-zinc-50"
                                  />
                                ) : (
                                  <div className="h-14 w-14 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-center text-zinc-400 shrink-0">
                                    <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
                                  </div>
                                )}

                                <div className="flex-1 min-w-0">
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <h4 className="text-sm font-semibold text-zinc-900">
                                          {item.name}
                                        </h4>
                                        {item.featured && (
                                          <Star
                                            className="h-3.5 w-3.5 text-amber-500 fill-amber-500 shrink-0"
                                            aria-label="Featured"
                                          />
                                        )}
                                        {item.isVegan ? (
                                          <Badge tone="success">Vegan</Badge>
                                        ) : item.isVegetarian ? (
                                          <Badge tone="success">Veg</Badge>
                                        ) : null}
                                        {item.isSpicy && <Badge tone="danger">Spicy</Badge>}
                                      </div>
                                      {item.description && (
                                        <p className="mt-0.5 text-xs text-zinc-600 line-clamp-2">
                                          {item.description}
                                        </p>
                                      )}
                                    </div>

                                    <span className="font-mono text-sm font-semibold text-zinc-900 tabular-nums shrink-0">
                                      {formatPrice(item.price, currency)}
                                    </span>
                                  </div>

                                  {/* Variants, Add-ons & Tags Metadata */}
                                  {(item.variants.length > 0 ||
                                    item.addOns.length > 0 ||
                                    item.tags.length > 0) && (
                                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                                      {item.variants.length > 0 && (
                                        <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-medium text-zinc-700">
                                          {item.variants.length}{' '}
                                          {item.variants.length === 1
                                            ? 'variant group'
                                            : 'variant groups'}
                                        </span>
                                      )}
                                      {item.addOns.length > 0 && (
                                        <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-medium text-zinc-700">
                                          {item.addOns.length}{' '}
                                          {item.addOns.length === 1 ? 'add-on' : 'add-ons'}
                                        </span>
                                      )}
                                      {item.tags.map((tag) => (
                                        <span
                                          key={tag}
                                          className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-zinc-600"
                                        >
                                          {tag}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  {/* Controls Bar: Quick Toggles + Actions */}
                                  <div className="mt-3 pt-2.5 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => void handleQuickToggle(item, 'isAvailable')}
                                        className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                                          item.isAvailable
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                            : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                        }`}
                                      >
                                        {item.isAvailable ? 'Available' : 'Unavailable'}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => void handleQuickToggle(item, 'isPublished')}
                                        className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                                          item.isPublished
                                            ? 'border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800'
                                            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100'
                                        }`}
                                      >
                                        {item.isPublished ? 'Published' : 'Draft'}
                                      </button>
                                    </div>

                                    <div className="flex items-center gap-1">
                                      {!isFilteredView && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() =>
                                              void handleMoveItemInCategory(
                                                category.id,
                                                catItems,
                                                idx,
                                                idx - 1
                                              )
                                            }
                                            aria-label={`Move ${item.name} up`}
                                            className="p-1.5 rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-30 cursor-pointer"
                                          >
                                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={idx === catItems.length - 1}
                                            onClick={() =>
                                              void handleMoveItemInCategory(
                                                category.id,
                                                catItems,
                                                idx,
                                                idx + 1
                                              )
                                            }
                                            aria-label={`Move ${item.name} down`}
                                            className="p-1.5 rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-30 cursor-pointer"
                                          >
                                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                                          </button>
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditItem(item)}
                                        aria-label={`Edit ${item.name}`}
                                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                                      >
                                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleDuplicateItem(item)}
                                        aria-label={`Duplicate ${item.name}`}
                                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                                      >
                                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                        Duplicate
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeletingItem(item)}
                                        aria-label={`Delete ${item.name}`}
                                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        Delete
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Create / Edit Category Modal */}
      <CategoryModal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        restaurantId={restaurant.restaurantId}
        existingCategories={categories}
        editingCategory={editingCategory}
        onSave={handleSaveCategory}
      />

      {/* Create / Edit Menu Item Drawer */}
      <MenuItemDrawer
        open={itemDrawerOpen}
        onClose={() => setItemDrawerOpen(false)}
        restaurantId={restaurant.restaurantId}
        currency={currency}
        categories={categories}
        editingItem={editingItem}
        defaultCategoryId={defaultItemCategoryId}
        onSave={handleSaveItem}
      />

      {/* Delete Category Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deletingCategory)}
        onClose={() => setDeletingCategory(null)}
        onConfirm={() => void handleConfirmDeleteCategory()}
        title="Delete this category?"
        description={
          deletingCategoryItemCount > 0
            ? 'This category contains menu items. Move or remove the items before deleting.'
            : `Delete "${deletingCategory?.name ?? ''}"? This cannot be undone.`
        }
        confirmLabel={deletingCategoryItemCount > 0 ? 'Understood' : 'Delete Category'}
        destructive={deletingCategoryItemCount === 0}
        loading={categoryDeleting}
      />

      {/* Delete Item Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={() => void handleConfirmDeleteItem()}
        title={`Delete ${deletingItem?.name ?? 'item'}?`}
        description="This action cannot be easily undone."
        confirmLabel="Delete Item"
        destructive
        loading={itemDeleting}
      />
    </div>
  );
}
