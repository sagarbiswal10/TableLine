import { useState } from 'react';
import {
  Check,
  ExternalLink,
  Eye,
  Palette,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Store,
} from 'lucide-react';
import { buildCustomerMenuPath, ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { useBranding } from '../../hooks/useBranding';
import { useCategories } from '../../hooks/useCategories';
import { useMenuItems } from '../../hooks/useMenuItems';
import { useRestaurant } from '../../hooks/useRestaurant';
import { useToast } from '../../hooks/useToast';
import { ThemeEditor } from '../../components/admin/ThemeEditor';
import { ThemePreview } from '../../components/admin/ThemePreview';
import { Button, ButtonLink, ConfirmDialog, EmptyState, Loader } from '../../components/ui';

export function AdminBrandingPage() {
  const { refreshActiveRestaurant } = useAuth();
  const { restaurant, loading: restaurantLoading } = useRestaurant();
  const toast = useToast();

  const { categories, loading: loadingCategories } = useCategories(
    restaurant?.restaurantId ?? null
  );
  const { items, loading: loadingItems } = useMenuItems(restaurant?.restaurantId ?? null);

  const branding = useBranding(restaurant, refreshActiveRestaurant);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'editor' | 'preview'>('editor');

  if (restaurantLoading) {
    return <Loader label="Loading branding & theme workspace…" />;
  }

  if (!restaurant) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <EmptyState
          icon={<Store className="h-5 w-5" />}
          title="No restaurant selected"
          description="Create your restaurant first to customize its logo, cover image, colors, and digital menu theme."
          action={
            <ButtonLink to={ROUTES.ONBOARDING} variant="primary">
              Create Restaurant
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const publicMenuPath = buildCustomerMenuPath(restaurant.slug);

  const handleSave = async () => {
    const ok = await branding.saveChanges();
    if (ok) {
      toast.success(
        'Saved successfully',
        'Your customer digital menu branding and theme are now live.'
      );
    } else if (branding.saveError) {
      toast.error('Save failed', branding.saveError);
    }
  };

  const handleConfirmReset = async () => {
    const ok = await branding.resetToDefault();
    setConfirmResetOpen(false);
    if (ok) {
      toast.success(
        'Theme reset to default',
        'Your restaurant menu theme has been restored to the default design.'
      );
    } else {
      toast.error('Reset failed', 'Could not reset theme. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sticky Top Action Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-emerald-700 shrink-0">
              <Palette className="h-4 w-4" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-900">
              Branding & Theme
            </h1>
            {branding.saveStatus === 'saved' && !branding.isDirty && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Saved successfully
              </span>
            )}
            {branding.isDirty && (
              <span className="text-xs font-medium text-amber-700">Unsaved changes</span>
            )}
          </div>
          <p className="text-xs text-zinc-500">
            Design your customer digital menu at{' '}
            <span className="font-mono text-zinc-700">{publicMenuPath}</span>. Changes publish
            when you save.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <ButtonLink
            to={publicMenuPath}
            variant="secondary"
            size="sm"
            rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
          >
            View Live Menu
          </ButtonLink>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={branding.saveStatus === 'saving' || branding.resetting}
            onClick={() => setConfirmResetOpen(true)}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Reset to Default
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={branding.saveStatus === 'saving'}
            disabled={
              branding.uploadingLogo ||
              branding.uploadingCover ||
              (!branding.isDirty && !branding.pendingPresetId)
            }
            onClick={() => void handleSave()}
            leftIcon={<Save className="h-3.5 w-3.5" />}
          >
            {branding.saveStatus === 'saving' ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>

      {branding.saveStatus === 'error' && branding.saveError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {branding.saveError}
        </div>
      )}

      {/* Mobile / Tablet Switcher (visible below xl breakpoint) */}
      <div className="flex xl:hidden rounded-xl border border-zinc-200 bg-white p-1">
        <button
          type="button"
          onClick={() => setMobilePanel('editor')}
          className={`flex flex-1 min-h-[40px] items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
            mobilePanel === 'editor'
              ? 'bg-zinc-900 text-white'
              : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Customize</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('preview')}
          className={`flex flex-1 min-h-[40px] items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
            mobilePanel === 'preview'
              ? 'bg-zinc-900 text-white'
              : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <Eye className="h-4 w-4" aria-hidden="true" />
          <span>Live Preview</span>
        </button>
      </div>

      {/* Split-Screen Workspace: Left Controls / Right Sticky Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
        <div
          className={`xl:col-span-6 ${
            mobilePanel === 'editor' ? 'block' : 'hidden xl:block'
          }`}
        >
          <ThemeEditor
            draft={branding.draft}
            pendingPresetId={branding.pendingPresetId}
            uploadingLogo={branding.uploadingLogo}
            logoProgress={branding.logoProgress}
            uploadingCover={branding.uploadingCover}
            coverProgress={branding.coverProgress}
            onUploadLogo={branding.handleUploadLogo}
            onRemoveLogo={branding.handleRemoveLogo}
            onUploadCover={branding.handleUploadCover}
            onRemoveCover={branding.handleRemoveCover}
            onChangeTagline={branding.setTagline}
            onChangeSocialLink={branding.updateSocialLink}
            onSelectPresetForPreview={branding.selectPresetForPreview}
            onApplyPendingPreset={branding.applyPendingPreset}
            onCancelPendingPreset={branding.cancelPendingPreset}
            onChangeThemeField={branding.updateThemeField}
          />
        </div>

        <div
          className={`xl:col-span-6 xl:sticky xl:top-6 ${
            mobilePanel === 'preview' ? 'block' : 'hidden xl:block'
          }`}
        >
          <ThemePreview
            restaurant={restaurant}
            draft={branding.draft}
            previewTheme={branding.previewTheme}
            isPreviewingPreset={Boolean(branding.pendingPresetId)}
            categories={categories}
            items={items}
            loadingMenu={loadingCategories || loadingItems}
          />
        </div>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset theme to default?"
        description="Reset your restaurant theme to the default design? Your logo, cover image, tagline, and social links will be kept."
        confirmLabel="Reset Theme"
        cancelLabel="Cancel"
        loading={branding.resetting}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => void handleConfirmReset()}
      />
    </div>
  );
}
