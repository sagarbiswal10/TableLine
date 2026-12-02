import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  ScanLine,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { useCategories } from '../../hooks/useCategories';
import { useMenuItems } from '../../hooks/useMenuItems';
import { useMenuScanner } from '../../hooks/useMenuScanner';
import { useRestaurant } from '../../hooks/useRestaurant';
import { useToast } from '../../hooks/useToast';
import type { ScanProgressStage } from '../../services/aiMenuScannerService';
import {
  MenuScanStatus,
  type ExtractedReviewItem,
} from '../../types/models';
import { formatPrice } from '../../utils/currency';
import {
  computeImportSummary,
  validateMenuImageFile,
  validateMenuScanFile,
} from '../../utils/menuHelpers';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Input,
  Loader,
  Modal,
  type BadgeTone,
} from '../../components/ui';
import { ExtractedItemEditModal } from '../../components/menu/ExtractedItemEditModal';
import { ScanHistorySkeleton } from '../../components/menu/MenuSkeletons';

const SCAN_STAGES: { key: ScanProgressStage; label: string }[] = [
  { key: 'uploading', label: 'Uploading image...' },
  { key: 'analyzing', label: 'Analyzing menu...' },
  { key: 'extracting', label: 'Extracting categories...' },
  { key: 'reading_prices', label: 'Reading prices...' },
  { key: 'preparing', label: 'Preparing menu preview...' },
];

const MAX_PAGES = 6;
const IMAGE_ACCEPT_ATTR = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';

const SCAN_STATUS_TONES: Record<MenuScanStatus, BadgeTone> = {
  [MenuScanStatus.UPLOADED]: 'neutral',
  [MenuScanStatus.PROCESSING]: 'warning',
  [MenuScanStatus.REVIEW]: 'info',
  [MenuScanStatus.IMPORTED]: 'success',
  [MenuScanStatus.FAILED]: 'danger',
};

interface SelectedMenuFile {
  id: string;
  file: File;
  previewUrl: string | null;
}

function formatScanDate(timestamp: { toDate?: () => Date } | null): string {
  if (!timestamp?.toDate) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(timestamp.toDate());
  } catch {
    return '—';
  }
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminMenuScannerPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const { memberships, restaurant, loading: restaurantLoading } = useRestaurant();
  const restaurantId = restaurant?.restaurantId ?? null;
  const currency = restaurant?.currency || 'INR';

  const { categories: existingCategories } = useCategories(restaurantId);
  const { items: existingItems } = useMenuItems(restaurantId);

  const {
    scans,
    historyLoading,
    scanning,
    stage,
    scanError,
    review,
    setReview,
    importing,
    runScan,
    importReview,
    resetReview,
  } = useMenuScanner(restaurantId);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<SelectedMenuFile[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [fileValidationError, setFileValidationError] = useState<string | null>(null);

  // Review editor state
  const [editingTarget, setEditingTarget] = useState<{
    categoryTempId: string;
    item: ExtractedReviewItem;
  } | null>(null);

  // Import confirmation modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [publishOnImport, setPublishOnImport] = useState(true);
  const [confirmedExistingMenuWarning, setConfirmedExistingMenuWarning] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Revoke object URLs on unmount to avoid browser memory leaks
  const selectedFilesRef = useRef<SelectedMenuFile[]>([]);
  selectedFilesRef.current = selectedFiles;
  useEffect(() => {
    return () => {
      for (const item of selectedFilesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const summary = useMemo(
    () => (review ? computeImportSummary(review) : null),
    [review]
  );

  if (restaurantLoading) {
    return <Loader label="Loading AI Menu Scanner…" />;
  }

  if (memberships.length === 0 || !restaurant) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <EmptyState
          icon={<Store className="h-5 w-5" />}
          title="No restaurant selected"
          description="Create your restaurant workspace before scanning a physical menu."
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

  const handleFilesSelected = (fileList: FileList | File[] | null | undefined) => {
    if (!fileList || fileList.length === 0) return;
    setFileValidationError(null);

    const incoming = Array.from(fileList);
    const remainingSlots = MAX_PAGES - selectedFiles.length;
    if (remainingSlots <= 0) {
      setFileValidationError(`You can select up to ${MAX_PAGES} menu images at once.`);
      return;
    }

    const accepted: SelectedMenuFile[] = [];
    for (const file of incoming.slice(0, remainingSlots)) {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const validation = isPdf ? validateMenuScanFile(file) : validateMenuImageFile(file);
      if (!validation.valid) {
        setFileValidationError(validation.error || 'Please upload JPG, PNG, JPEG or WEBP.');
        continue;
      }

      const previewUrl = isPdf ? null : URL.createObjectURL(file);
      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl,
      });
    }

    if (accepted.length > 0) {
      setSelectedFiles((prev) => [...prev, ...accepted]);
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleRemoveSelectedFile = (id: string) => {
    setSelectedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
    setFileValidationError(null);
  };

  const handleClearSelectedFiles = () => {
    for (const item of selectedFiles) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    setSelectedFiles([]);
    setFileValidationError(null);
  };

  const handleStartScan = async () => {
    if (!user || selectedFiles.length === 0) return;
    setFileValidationError(null);

    try {
      await runScan(
        selectedFiles.map((s) => s.file),
        user,
        {
          currency,
          existingCategories,
          existingItems,
        }
      );
      toast.success(
        'Menu extracted for review',
        'Review and edit items below before importing them to your menu.'
      );
    } catch (err) {
      toast.error(
        'Menu scan failed',
        err instanceof Error ? err.message : 'Unable to read the menu. Please try another image.'
      );
    }
  };

  const handleResetAll = () => {
    resetReview();
    handleClearSelectedFiles();
  };

  // Review manipulation helpers
  const handleUpdateRestaurantName = (nextName: string) => {
    setReview((prev) => (prev ? { ...prev, restaurantName: nextName } : prev));
  };

  const handleRenameCategory = (catTempId: string, nextName: string) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            categories: prev.categories.map((c) =>
              c.tempId === catTempId ? { ...c, name: nextName } : c
            ),
          }
        : prev
    );
  };

  const handleDeleteCategory = (catTempId: string) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            categories: prev.categories.filter((c) => c.tempId !== catTempId),
          }
        : prev
    );
  };

  const handleAddCategory = () => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            categories: [
              ...prev.categories,
              {
                tempId: `cat-new-${Date.now()}`,
                name: 'New Category',
                description: '',
                items: [],
              },
            ],
          }
        : prev
    );
  };

  const handleAddItemToCategory = (catTempId: string) => {
    const newItem: ExtractedReviewItem = {
      tempId: `item-new-${Date.now()}`,
      included: true,
      name: 'New Dish',
      description: '',
      price: null,
      currency,
      variants: [],
      addOns: [],
      isVegetarian: null,
      isVegan: false,
      isSpicy: false,
      isAvailable: true,
      tags: [],
      needsReview: true,
      reviewReason: 'Manually added — enter name and price.',
      isPossibleDuplicate: false,
      duplicateSource: null,
    };

    setReview((prev) =>
      prev
        ? {
            ...prev,
            categories: prev.categories.map((c) =>
              c.tempId === catTempId ? { ...c, items: [...c.items, newItem] } : c
            ),
          }
        : prev
    );
    setEditingTarget({ categoryTempId: catTempId, item: newItem });
  };

  const handleToggleItemIncluded = (catTempId: string, itemTempId: string) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            categories: prev.categories.map((c) =>
              c.tempId === catTempId
                ? {
                    ...c,
                    items: c.items.map((it) =>
                      it.tempId === itemTempId ? { ...it, included: !it.included } : it
                    ),
                  }
                : c
            ),
          }
        : prev
    );
  };

  const handleSetDuplicatesIncluded = (includeDuplicates: boolean) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            categories: prev.categories.map((c) => ({
              ...c,
              items: c.items.map((it) =>
                it.isPossibleDuplicate ? { ...it, included: includeDuplicates } : it
              ),
            })),
          }
        : prev
    );
  };

  const handleDeleteReviewItem = (catTempId: string, itemTempId: string) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            categories: prev.categories.map((c) =>
              c.tempId === catTempId
                ? { ...c, items: c.items.filter((it) => it.tempId !== itemTempId) }
                : c
            ),
          }
        : prev
    );
  };

  const handleSaveEditedReviewItem = (
    updatedItem: ExtractedReviewItem,
    targetCategoryTempId: string
  ) => {
    if (!editingTarget) return;
    const sourceCatId = editingTarget.categoryTempId;

    setReview((prev) => {
      if (!prev) return prev;
      if (sourceCatId === targetCategoryTempId) {
        return {
          ...prev,
          categories: prev.categories.map((c) =>
            c.tempId === sourceCatId
              ? {
                  ...c,
                  items: c.items.map((it) =>
                    it.tempId === updatedItem.tempId ? updatedItem : it
                  ),
                }
              : c
          ),
        };
      }

      // Move item to target category
      return {
        ...prev,
        categories: prev.categories.map((c) => {
          if (c.tempId === sourceCatId) {
            return {
              ...c,
              items: c.items.filter((it) => it.tempId !== updatedItem.tempId),
            };
          }
          if (c.tempId === targetCategoryTempId) {
            return {
              ...c,
              items: [...c.items, updatedItem],
            };
          }
          return c;
        }),
      };
    });
  };

  const hasExistingMenuContent = existingCategories.length > 0 || existingItems.length > 0;

  const handleOpenImportModal = () => {
    if (summary && summary.missingPriceCount > 0) {
      toast.error(
        'Missing item prices',
        `Enter a price for ${summary.missingPriceCount} ${summary.missingPriceCount === 1 ? 'item' : 'items'} marked "Price missing" before importing.`
      );
      return;
    }
    setImportError(null);
    setConfirmedExistingMenuWarning(!hasExistingMenuContent);
    setImportModalOpen(true);
  };

  const handleConfirmImport = async () => {
    setImportError(null);
    try {
      const result = await importReview(existingCategories, publishOnImport);
      setImportModalOpen(false);
      handleClearSelectedFiles();
      toast.success(
        'Menu imported successfully',
        `Added ${result.importedItems} ${result.importedItems === 1 ? 'item' : 'items'} across ${result.importedCategories} new ${result.importedCategories === 1 ? 'category' : 'categories'}.`
      );
      navigate(ROUTES.ADMIN_MENU);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Menu import could not be completed.'
      );
    }
  };

  const activeStageIndex = stage ? SCAN_STAGES.findIndex((s) => s.key === stage) : -1;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <ButtonLink
            to={ROUTES.ADMIN_MENU}
            variant="ghost"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            className="mb-2 -ml-2"
          >
            Back to Menu Management
          </ButtonLink>
          <h2 className="text-xl font-bold tracking-tight text-zinc-900">
            AI Menu Scanner
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Upload one or more photos of your restaurant menu to extract categories, items, prices, and variants automatically.
          </p>
        </div>

        {review && !scanning && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleResetAll}
              leftIcon={<RotateCcw className="h-4 w-4" />}
            >
              Scan Another Menu
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!summary || summary.itemsCount === 0}
              onClick={handleOpenImportModal}
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
            >
              Import Menu
            </Button>
          </div>
        )}
      </div>

      {/* Step 1: Select Images, Preview & Scan */}
      {!review && (
        <Card padding="lg" className="space-y-5">
          {scanning ? (
            <div className="py-6 max-w-md mx-auto space-y-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 shrink-0">
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-zinc-900">
                    Analyzing menu...
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Reading {selectedFiles.length}{' '}
                    {selectedFiles.length === 1 ? 'menu image' : 'menu pages'} with Gemini AI.
                  </p>
                </div>
              </div>

              <ol className="space-y-2.5" aria-live="polite">
                {SCAN_STAGES.map((st, idx) => {
                  const isDone = activeStageIndex > idx;
                  const isCurrent = activeStageIndex === idx;
                  return (
                    <li
                      key={st.key}
                      className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm ${
                        isCurrent
                          ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950 font-medium'
                          : isDone
                            ? 'border-zinc-200 bg-zinc-50 text-zinc-700'
                            : 'border-zinc-100 bg-white text-zinc-400'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                      ) : isCurrent ? (
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-700 shrink-0" />
                      ) : (
                        <Clock className="h-4 w-4 text-zinc-300 shrink-0" />
                      )}
                      <span>{st.label}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={IMAGE_ACCEPT_ATTR}
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="sr-only"
                aria-label="Upload menu images"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="sr-only"
                aria-label="Take a photo of the menu using camera"
              />

              {selectedFiles.length === 0 ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    handleFilesSelected(e.dataTransfer.files);
                  }}
                  className={`rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
                    dragActive
                      ? 'border-emerald-700 bg-emerald-50/60'
                      : 'border-zinc-300 bg-zinc-50/60 hover:border-zinc-400'
                  }`}
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 bg-white text-emerald-700">
                    <ScanLine className="h-6 w-6" aria-hidden="true" />
                  </div>

                  <h3 className="mt-4 text-base font-semibold text-zinc-900">
                    Upload menu photos or take a picture
                  </h3>
                  <p className="mt-1.5 text-sm text-zinc-600 max-w-lg mx-auto">
                    Supports JPG, JPEG, PNG, and WEBP (up to {MAX_PAGES} menu pages at once). Preview your pages, run AI extraction, and review every item before saving to Firestore.
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => fileInputRef.current?.click()}
                      leftIcon={<Upload className="h-4 w-4" />}
                    >
                      Upload Menu Image(s)
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => cameraInputRef.current?.click()}
                      leftIcon={<Camera className="h-4 w-4" />}
                    >
                      Take Photo
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-zinc-900">
                        Menu Image Preview ({selectedFiles.length}{' '}
                        {selectedFiles.length === 1 ? 'page' : 'pages'})
                      </h3>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Verify the menu pages are readable, add additional pages if needed, then click Scan Menu.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedFiles.length < MAX_PAGES && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => fileInputRef.current?.click()}
                            leftIcon={<ImagePlus className="h-4 w-4" />}
                          >
                            Add Page
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => cameraInputRef.current?.click()}
                            leftIcon={<Camera className="h-4 w-4" />}
                          >
                            Take Photo
                          </Button>
                        </>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={handleClearSelectedFiles}
                      >
                        Clear All
                      </Button>
                    </div>
                  </div>

                  {/* Image Preview Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {selectedFiles.map((item, idx) => (
                      <div
                        key={item.id}
                        className="relative rounded-xl border border-zinc-200 bg-zinc-50 overflow-hidden"
                      >
                        <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-200 bg-white">
                          <span className="text-xs font-semibold text-zinc-800">
                            Page {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSelectedFile(item.id)}
                            aria-label={`Remove ${item.file.name}`}
                            className="p-1 rounded-md text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="aspect-[4/3] bg-zinc-100 flex items-center justify-center overflow-hidden">
                          {item.previewUrl ? (
                            <img
                              src={item.previewUrl}
                              alt={`Menu page ${idx + 1} preview`}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-1.5 text-zinc-500 p-4">
                              <FileText className="h-8 w-8" />
                              <span className="text-xs">PDF Document</span>
                            </div>
                          )}
                        </div>

                        <div className="px-3 py-2 bg-white border-t border-zinc-200 flex items-center justify-between gap-2 text-xs text-zinc-500">
                          <span className="truncate font-medium text-zinc-700">
                            {item.file.name}
                          </span>
                          <span className="font-mono shrink-0">
                            {formatFileSize(item.file.size)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
                    <p className="text-xs text-zinc-500">
                      Images are analyzed directly by Gemini AI. Nothing is written to Firestore until you review and click Import Menu.
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => void handleStartScan()}
                      leftIcon={<ScanLine className="h-4 w-4" />}
                    >
                      Scan Menu
                    </Button>
                  </div>
                </div>
              )}

              {(fileValidationError || scanError) && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{fileValidationError || scanError}</span>
                </div>
              )}
            </>
          )}
        </Card>
      )}

      {/* Step 2: AI Scan Results Review & Edit Screen */}
      {review && summary && (
        <section aria-label="AI Scan Results" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-zinc-900">AI Scan Results</h3>
              <p className="text-xs text-zinc-600 mt-0.5">
                Review and edit extracted categories, dishes, prices, and variants before importing to Firestore.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleAddCategory}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Add Category
            </Button>
          </div>

          {/* Restaurant Name Field */}
          <Card padding="md">
            <div className="max-w-md">
              <Input
                label="Restaurant Name (detected on menu)"
                placeholder={restaurant.name}
                value={review.restaurantName}
                onChange={(e) => handleUpdateRestaurantName(e.target.value)}
                helperText={`Items will always be imported into your active workspace: ${restaurant.name} (${currency}).`}
              />
            </div>
          </Card>

          {/* Poor Quality / Uncertain Information Warning */}
          {review.qualityWarning && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              <AlertTriangle className="h-4 w-4 mt-0.5 text-amber-600 shrink-0" />
              <div>
                <p className="font-medium">{review.qualityWarning}</p>
                {summary.flaggedCount > 0 && (
                  <p className="text-xs text-amber-800 mt-0.5">
                    {summary.flaggedCount}{' '}
                    {summary.flaggedCount === 1 ? 'selected item is' : 'selected items are'} flagged
                    for review below.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Duplicate Detection Warning */}
          {summary.duplicateCount > 0 && (
            <div
              role="status"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 mt-0.5 text-amber-600 shrink-0" />
                <div>
                  <p className="font-medium">
                    {summary.duplicateCount}{' '}
                    {summary.duplicateCount === 1 ? 'duplicate item' : 'duplicate items'} detected
                  </p>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Duplicate entries were unchecked by default. Choose whether to keep or skip them before importing.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => handleSetDuplicatesIncluded(false)}
                >
                  Uncheck Duplicates
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => handleSetDuplicatesIncluded(true)}
                >
                  Keep All
                </Button>
              </div>
            </div>
          )}

          {/* Missing Price Warning */}
          {summary.missingPriceCount > 0 && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertTriangle className="h-4 w-4 mt-0.5 text-red-600 shrink-0" />
              <div>
                <p className="font-medium">
                  {summary.missingPriceCount}{' '}
                  {summary.missingPriceCount === 1 ? 'selected item has' : 'selected items have'} no detected price.
                </p>
                <p className="text-xs text-red-700 mt-0.5">
                  Click Edit on each item marked &ldquo;Price missing&rdquo; to enter its price or uncheck it before importing.
                </p>
              </div>
            </div>
          )}

          {/* Review Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card padding="sm">
              <p className="text-xs text-zinc-500">Categories</p>
              <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 tabular-nums">
                {summary.categoriesCount}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-zinc-500">Selected Items</p>
              <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 tabular-nums">
                {summary.itemsCount}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-zinc-500">Variant Groups</p>
              <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 tabular-nums">
                {summary.variantsCount}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs text-zinc-500">Add-ons</p>
              <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 tabular-nums">
                {summary.addOnsCount}
              </p>
            </Card>
          </div>

          {review.categories.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No restaurant menu was detected in this image."
              description="Try uploading a sharper menu photo or add categories manually."
              action={
                <Button variant="secondary" onClick={handleResetAll}>
                  Upload Another Menu
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              {review.categories.map((cat) => (
                <Card key={cat.tempId} padding="md" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <input
                        type="text"
                        value={cat.name}
                        onChange={(e) => handleRenameCategory(cat.tempId, e.target.value)}
                        aria-label="Extracted category name"
                        className="flex-1 max-w-xs rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm font-semibold text-zinc-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
                      />
                      <span className="font-mono text-xs text-zinc-500 tabular-nums">
                        {cat.items.length} {cat.items.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleAddItemToCategory(cat.tempId)}
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                      >
                        Add Item
                      </Button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat.tempId)}
                        aria-label={`Remove category ${cat.name}`}
                        className="p-2 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {cat.items.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-2">
                      No items in this category. Add an item or remove this empty category.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-100">
                      {cat.items.map((item) => (
                        <div
                          key={item.tempId}
                          className={`py-3 flex items-start gap-3 ${
                            item.included ? '' : 'opacity-55'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={item.included}
                            onChange={() =>
                              handleToggleItemIncluded(cat.tempId, item.tempId)
                            }
                            aria-label={`Include ${item.name} in import`}
                            className="mt-1 h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700 cursor-pointer"
                          />

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-semibold text-zinc-900">
                                  {item.name}
                                </span>
                                {item.isPossibleDuplicate && (
                                  <Badge tone="warning">
                                    {item.duplicateSource === 'existing'
                                      ? 'Exists in Menu'
                                      : 'Duplicate'}
                                  </Badge>
                                )}
                                {item.needsReview && !item.isPossibleDuplicate && (
                                  <Badge tone="warning">Needs Review</Badge>
                                )}
                                {item.isVegan ? (
                                  <Badge tone="success">Vegan</Badge>
                                ) : item.isVegetarian === true ? (
                                  <Badge tone="success">Veg</Badge>
                                ) : item.isVegetarian === false ? (
                                  <Badge tone="danger">Non-Veg</Badge>
                                ) : null}
                                {item.isSpicy && <Badge tone="danger">Spicy</Badge>}
                              </div>

                              {item.price !== null ? (
                                <span className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                                  {formatPrice(item.price, currency)}
                                </span>
                              ) : (
                                <Badge tone="warning">Price missing</Badge>
                              )}
                            </div>

                            {item.description && (
                              <p className="mt-0.5 text-xs text-zinc-600">
                                {item.description}
                              </p>
                            )}

                            {item.reviewReason && (
                              <p className="mt-1 text-xs text-amber-800">
                                {item.reviewReason}
                              </p>
                            )}

                            {(item.variants.length > 0 || item.addOns.length > 0) && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-zinc-600">
                                {item.variants.map((vg) => (
                                  <span
                                    key={vg.id}
                                    className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5"
                                  >
                                    {vg.name}:{' '}
                                    {vg.options
                                      .map((o) => `${o.name} (${formatPrice(o.price, currency)})`)
                                      .join(', ')}
                                  </span>
                                ))}
                                {item.addOns.length > 0 && (
                                  <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5">
                                    Add-ons:{' '}
                                    {item.addOns
                                      .map((a) => `${a.name} (+${formatPrice(a.price, currency)})`)
                                      .join(', ')}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingTarget({ categoryTempId: cat.tempId, item })
                              }
                              aria-label={`Edit ${item.name}`}
                              className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                            >
                              <Edit3 className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteReviewItem(cat.tempId, item.tempId)
                              }
                              aria-label={`Delete ${item.name}`}
                              className="p-2 rounded-lg text-zinc-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}

          {/* Bottom Import CTA Bar */}
          {review.categories.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-5 py-4">
              <p className="text-sm text-zinc-700">
                Ready to import{' '}
                <strong className="font-semibold text-zinc-900">
                  {summary.itemsCount} {summary.itemsCount === 1 ? 'item' : 'items'}
                </strong>{' '}
                across{' '}
                <strong className="font-semibold text-zinc-900">
                  {summary.categoriesCount}{' '}
                  {summary.categoriesCount === 1 ? 'category' : 'categories'}
                </strong>
                .
              </p>
              <Button
                variant="primary"
                disabled={summary.itemsCount === 0}
                onClick={handleOpenImportModal}
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
              >
                Import Menu
              </Button>
            </div>
          )}
        </section>
      )}

      {/* Scan History Section */}
      <section aria-label="Menu scan history" className="space-y-3 pt-2">
        <h3 className="text-sm font-semibold text-zinc-900">Scan History</h3>
        {historyLoading ? (
          <ScanHistorySkeleton />
        ) : scans.length === 0 ? (
          <EmptyState
            icon={<ScanLine className="h-5 w-5" />}
            title="No menu scans yet."
            description="Uploaded menu images processed by the AI Menu Scanner will appear here with their status."
          />
        ) : (
          <Card padding="none" className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                  <tr>
                    <th className="px-4 py-3">File Name</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Extracted</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Created By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {scans.map((scan) => (
                    <tr key={scan.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3 font-medium text-zinc-900 max-w-[220px] truncate">
                        {scan.fileName}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-500 whitespace-nowrap">
                        {formatScanDate(scan.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-zinc-700 tabular-nums whitespace-nowrap">
                        {scan.extractedCategoriesCount} cats · {scan.extractedItemsCount} items
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge tone={SCAN_STATUS_TONES[scan.status] ?? 'neutral'}>
                          {scan.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-600 whitespace-nowrap">
                        {scan.createdByName || 'Admin'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </section>

      {/* Edit Extracted Item Modal */}
      <ExtractedItemEditModal
        open={Boolean(editingTarget)}
        onClose={() => setEditingTarget(null)}
        currency={currency}
        categories={review?.categories ?? []}
        currentCategoryTempId={editingTarget?.categoryTempId ?? ''}
        item={editingTarget?.item ?? null}
        onSave={handleSaveEditedReviewItem}
      />

      {/* Import Confirmation Modal */}
      <Modal
        open={importModalOpen}
        onClose={importing ? () => undefined : () => setImportModalOpen(false)}
        title="Confirm Menu Import"
        description="Review the summary below before writing approved items to your restaurant menu."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={importing}
              onClick={() => setImportModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={importing}
              disabled={hasExistingMenuContent && !confirmedExistingMenuWarning}
              onClick={() => void handleConfirmImport()}
            >
              Import Menu
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {importError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {importError}
            </div>
          )}

          {summary && (
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
              <div>
                <dt className="text-xs text-zinc-500">Categories</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
                  {summary.categoriesCount}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Items</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
                  {summary.itemsCount}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Variants</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
                  {summary.variantsCount}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Add-ons</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
                  {summary.addOnsCount}
                </dd>
              </div>
            </dl>
          )}

          <label className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={publishOnImport}
              onChange={(e) => setPublishOnImport(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
            />
            <div>
              <span className="block text-sm font-medium text-zinc-900">
                Publish imported items immediately
              </span>
              <span className="block text-xs text-zinc-500">
                Uncheck to import as drafts so you can add photos before going live.
              </span>
            </div>
          </label>

          {hasExistingMenuContent && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2 text-sm font-medium text-amber-950">
                <AlertTriangle className="h-4 w-4 mt-0.5 text-amber-600 shrink-0" />
                <span>This restaurant already has menu content.</span>
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                Your existing {existingCategories.length} categories and {existingItems.length}{' '}
                items will NOT be overwritten or deleted. Matching category names will be reused and new items will be added safely.
              </p>
              <label className="flex items-start gap-2.5 text-xs font-medium text-amber-950 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={confirmedExistingMenuWarning}
                  onChange={(e) => setConfirmedExistingMenuWarning(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400 text-emerald-700 focus:ring-emerald-700"
                />
                <span>Confirm adding these items alongside my existing menu</span>
              </label>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
