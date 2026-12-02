import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BrandingAndThemeDraft,
  Restaurant,
  RestaurantTheme,
  SocialLinks,
  ThemePresetId,
} from '../types/models';
import {
  resetRestaurantTheme,
  saveRestaurantBrandingAndTheme,
  uploadRestaurantCover,
  uploadRestaurantLogo,
} from '../services/brandingService';
import { mapFirebaseError } from '../utils/errorMapper';
import {
  DEFAULT_THEME,
  getPresetById,
  sanitizeSocialLinks,
  sanitizeTheme,
} from '../utils/themeUtils';

export type BrandingSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

function createDraftFromRestaurant(restaurant: Restaurant | null): BrandingAndThemeDraft {
  return {
    logoUrl: restaurant?.logoUrl ?? '',
    coverImageUrl: restaurant?.coverImageUrl ?? '',
    tagline: restaurant?.tagline ?? '',
    socialLinks: sanitizeSocialLinks(restaurant?.socialLinks),
    theme: sanitizeTheme(restaurant?.theme),
  };
}

function areDraftsEqual(a: BrandingAndThemeDraft, b: BrandingAndThemeDraft): boolean {
  return (
    a.logoUrl === b.logoUrl &&
    a.coverImageUrl === b.coverImageUrl &&
    a.tagline.trim() === b.tagline.trim() &&
    a.socialLinks.instagram === b.socialLinks.instagram &&
    a.socialLinks.facebook === b.socialLinks.facebook &&
    a.socialLinks.website === b.socialLinks.website &&
    a.socialLinks.whatsapp === b.socialLinks.whatsapp &&
    a.theme.preset === b.theme.preset &&
    a.theme.primaryColor === b.theme.primaryColor &&
    a.theme.secondaryColor === b.theme.secondaryColor &&
    a.theme.accentColor === b.theme.accentColor &&
    a.theme.backgroundColor === b.theme.backgroundColor &&
    a.theme.textColor === b.theme.textColor &&
    a.theme.fontFamily === b.theme.fontFamily &&
    a.theme.cardStyle === b.theme.cardStyle &&
    a.theme.buttonStyle === b.theme.buttonStyle &&
    a.theme.menuLayout === b.theme.menuLayout
  );
}

export function useBranding(
  restaurant: Restaurant | null,
  onAfterPersist?: () => Promise<void>
) {
  const [baseline, setBaseline] = useState<BrandingAndThemeDraft>(() =>
    createDraftFromRestaurant(restaurant)
  );
  const [draft, setDraft] = useState<BrandingAndThemeDraft>(() =>
    createDraftFromRestaurant(restaurant)
  );
  const [pendingPresetId, setPendingPresetId] = useState<Exclude<
    ThemePresetId,
    'custom'
  > | null>(null);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoProgress, setLogoProgress] = useState(0);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverProgress, setCoverProgress] = useState(0);

  const [saveStatus, setSaveStatus] = useState<BrandingSaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const syncedRestaurantIdRef = useRef<string | null>(restaurant?.restaurantId ?? null);

  // Sync draft when switching active restaurant tenant (preserves unsaved edits on same tenant)
  useEffect(() => {
    const nextId = restaurant?.restaurantId ?? null;
    if (nextId !== syncedRestaurantIdRef.current) {
      syncedRestaurantIdRef.current = nextId;
      const fresh = createDraftFromRestaurant(restaurant);
      setBaseline(fresh);
      setDraft(fresh);
      setPendingPresetId(null);
      setSaveStatus('idle');
      setSaveError(null);
    }
  }, [restaurant]);

  const isDirty = useMemo(() => !areDraftsEqual(draft, baseline), [draft, baseline]);

  const previewTheme: RestaurantTheme = useMemo(() => {
    if (pendingPresetId) {
      const preset = getPresetById(pendingPresetId);
      if (preset) return preset.theme;
    }
    return draft.theme;
  }, [draft.theme, pendingPresetId]);

  const updateThemeField = useCallback(
    <K extends keyof RestaurantTheme>(field: K, value: RestaurantTheme[K]) => {
      setPendingPresetId(null);
      setSaveStatus('idle');
      setSaveError(null);
      setDraft((prev) => ({
        ...prev,
        theme: {
          ...prev.theme,
          [field]: value,
          preset:
            field === 'preset'
              ? (value as ThemePresetId)
              : field === 'primaryColor' ||
                  field === 'secondaryColor' ||
                  field === 'accentColor' ||
                  field === 'backgroundColor' ||
                  field === 'textColor'
                ? 'custom'
                : prev.theme.preset,
        },
      }));
    },
    []
  );

  const selectPresetForPreview = useCallback(
    (presetId: Exclude<ThemePresetId, 'custom'>) => {
      setPendingPresetId((current) => (current === presetId ? null : presetId));
    },
    []
  );

  const applyPendingPreset = useCallback(() => {
    if (!pendingPresetId) return;
    const preset = getPresetById(pendingPresetId);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      theme: { ...preset.theme },
    }));
    setPendingPresetId(null);
    setSaveStatus('idle');
    setSaveError(null);
  }, [pendingPresetId]);

  const cancelPendingPreset = useCallback(() => {
    setPendingPresetId(null);
  }, []);

  const setTagline = useCallback((tagline: string) => {
    setSaveStatus('idle');
    setSaveError(null);
    setDraft((prev) => ({ ...prev, tagline: tagline.slice(0, 140) }));
  }, []);

  const updateSocialLink = useCallback((platform: keyof SocialLinks, value: string) => {
    setSaveStatus('idle');
    setSaveError(null);
    setDraft((prev) => ({
      ...prev,
      socialLinks: {
        ...prev.socialLinks,
        [platform]: value.slice(0, 300),
      },
    }));
  }, []);

  const handleUploadLogo = useCallback(
    async (file: File): Promise<void> => {
      if (!restaurant) throw new Error('No active restaurant selected.');
      setUploadingLogo(true);
      setLogoProgress(0);
      setSaveStatus('idle');
      setSaveError(null);
      try {
        const downloadUrl = await uploadRestaurantLogo(restaurant.restaurantId, file, (pct) => {
          setLogoProgress(pct);
        });
        setDraft((prev) => ({ ...prev, logoUrl: downloadUrl }));
      } catch (err) {
        const mapped = mapFirebaseError(err, 'Could not upload restaurant logo.');
        throw new Error(mapped.message);
      } finally {
        setUploadingLogo(false);
        setLogoProgress(0);
      }
    },
    [restaurant]
  );

  const handleRemoveLogo = useCallback(() => {
    setSaveStatus('idle');
    setSaveError(null);
    setDraft((prev) => ({ ...prev, logoUrl: '' }));
  }, []);

  const handleUploadCover = useCallback(
    async (file: File): Promise<void> => {
      if (!restaurant) throw new Error('No active restaurant selected.');
      setUploadingCover(true);
      setCoverProgress(0);
      setSaveStatus('idle');
      setSaveError(null);
      try {
        const downloadUrl = await uploadRestaurantCover(restaurant.restaurantId, file, (pct) => {
          setCoverProgress(pct);
        });
        setDraft((prev) => ({ ...prev, coverImageUrl: downloadUrl }));
      } catch (err) {
        const mapped = mapFirebaseError(err, 'Could not upload cover image.');
        throw new Error(mapped.message);
      } finally {
        setUploadingCover(false);
        setCoverProgress(0);
      }
    },
    [restaurant]
  );

  const handleRemoveCover = useCallback(() => {
    setSaveStatus('idle');
    setSaveError(null);
    setDraft((prev) => ({ ...prev, coverImageUrl: '' }));
  }, []);

  const saveChanges = useCallback(async (): Promise<boolean> => {
    if (!restaurant) return false;

    // If admin left a preset in preview state and clicks Save, apply it as the saved theme
    const effectiveDraft: BrandingAndThemeDraft = pendingPresetId
      ? { ...draft, theme: previewTheme }
      : draft;

    setSaveStatus('saving');
    setSaveError(null);
    try {
      const { theme: savedTheme } = await saveRestaurantBrandingAndTheme(
        restaurant.restaurantId,
        restaurant.slug,
        effectiveDraft,
        {
          previousLogoUrl: baseline.logoUrl,
          previousCoverImageUrl: baseline.coverImageUrl,
        }
      );

      const committedDraft: BrandingAndThemeDraft = {
        ...effectiveDraft,
        tagline: effectiveDraft.tagline.trim(),
        socialLinks: sanitizeSocialLinks(effectiveDraft.socialLinks),
        theme: savedTheme,
      };
      setDraft(committedDraft);
      setBaseline(committedDraft);
      setPendingPresetId(null);
      setSaveStatus('saved');

      if (onAfterPersist) {
        await onAfterPersist();
      }
      return true;
    } catch (err) {
      // Preserve unsaved local draft state on save failure
      const mapped = mapFirebaseError(
        err,
        'Could not save branding changes. Your edits are still intact—please try again.'
      );
      setSaveStatus('error');
      setSaveError(mapped.message);
      return false;
    }
  }, [restaurant, pendingPresetId, draft, previewTheme, baseline, onAfterPersist]);

  const resetToDefault = useCallback(async (): Promise<boolean> => {
    if (!restaurant) return false;
    setResetting(true);
    setSaveError(null);
    try {
      const resetTheme = await resetRestaurantTheme(restaurant.restaurantId, restaurant.slug);
      setDraft((prev) => ({ ...prev, theme: { ...resetTheme } }));
      setBaseline((prev) => ({ ...prev, theme: { ...resetTheme } }));
      setPendingPresetId(null);
      setSaveStatus('saved');
      if (onAfterPersist) {
        await onAfterPersist();
      }
      return true;
    } catch (err) {
      const mapped = mapFirebaseError(err, 'Could not reset restaurant theme.');
      setSaveStatus('error');
      setSaveError(mapped.message);
      return false;
    } finally {
      setResetting(false);
    }
  }, [restaurant, onAfterPersist]);

  const discardChanges = useCallback(() => {
    setDraft(baseline);
    setPendingPresetId(null);
    setSaveStatus('idle');
    setSaveError(null);
  }, [baseline]);

  return {
    draft,
    previewTheme,
    pendingPresetId,
    isDirty,
    uploadingLogo,
    logoProgress,
    uploadingCover,
    coverProgress,
    saveStatus,
    saveError,
    resetting,
    defaultTheme: DEFAULT_THEME,
    updateThemeField,
    selectPresetForPreview,
    applyPendingPreset,
    cancelPendingPreset,
    setTagline,
    updateSocialLink,
    handleUploadLogo,
    handleRemoveLogo,
    handleUploadCover,
    handleRemoveCover,
    saveChanges,
    resetToDefault,
    discardChanges,
  };
}
