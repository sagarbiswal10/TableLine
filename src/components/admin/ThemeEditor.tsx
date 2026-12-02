import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Eye } from 'lucide-react';
import type {
  BrandingAndThemeDraft,
  ButtonStyle,
  ItemCardStyle,
  MenuLayoutOption,
  RestaurantTheme,
  SocialLinks,
  ThemeFontFamily,
  ThemePresetId,
} from '../../types/models';
import {
  CURATED_FONTS,
  getContrastRatio,
  getPresetById,
  getReadableTextColor,
  normalizeHexInput,
  THEME_PRESETS,
} from '../../utils/themeUtils';
import { Button, Card, Input } from '../ui';
import { ImageUploader } from './ImageUploader';

export interface ThemeEditorProps {
  draft: BrandingAndThemeDraft;
  pendingPresetId: Exclude<ThemePresetId, 'custom'> | null;
  uploadingLogo: boolean;
  logoProgress: number;
  uploadingCover: boolean;
  coverProgress: number;
  onUploadLogo: (file: File) => Promise<void>;
  onRemoveLogo: () => void;
  onUploadCover: (file: File) => Promise<void>;
  onRemoveCover: () => void;
  onChangeTagline: (value: string) => void;
  onChangeSocialLink: (platform: keyof SocialLinks, value: string) => void;
  onSelectPresetForPreview: (presetId: Exclude<ThemePresetId, 'custom'>) => void;
  onApplyPendingPreset: () => void;
  onCancelPendingPreset: () => void;
  onChangeThemeField: <K extends keyof RestaurantTheme>(
    field: K,
    value: RestaurantTheme[K]
  ) => void;
}

interface ColorFieldRowProps {
  id: string;
  label: string;
  description: string;
  value: string;
  onChange: (hex: string) => void;
}

function ColorFieldRow({ id, label, description, value, onChange }: ColorFieldRowProps) {
  const [textValue, setTextValue] = useState(value);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setTextValue(value);
    setInvalid(false);
  }, [value]);

  const commitText = () => {
    const normalized = normalizeHexInput(textValue);
    if (normalized) {
      setInvalid(false);
      setTextValue(normalized);
      onChange(normalized);
    } else {
      setInvalid(true);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <label htmlFor={`${id}-hex`} className="block text-sm font-medium text-zinc-900">
          {label}
        </label>
        <p className="text-xs text-zinc-500">{description}</p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <label
          htmlFor={`${id}-picker`}
          className="relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-zinc-300 shadow-2xs"
          style={{ backgroundColor: value }}
          title={`Pick ${label}`}
        >
          <input
            id={`${id}-picker`}
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            aria-label={`${label} color picker`}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>

        <div className="w-28">
          <input
            id={`${id}-hex`}
            type="text"
            value={textValue}
            maxLength={7}
            onChange={(e) => {
              const raw = e.target.value;
              setTextValue(raw);
              const normalized = normalizeHexInput(raw);
              if (normalized && raw.trim().length >= 6) {
                setInvalid(false);
                onChange(normalized);
              }
            }}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitText();
              }
            }}
            aria-invalid={invalid}
            className={`w-full min-h-[40px] rounded-lg border px-2.5 font-mono text-xs uppercase text-zinc-900 focus:outline-none focus:ring-2 ${
              invalid
                ? 'border-red-400 focus:ring-red-200'
                : 'border-zinc-200 focus:border-emerald-700 focus:ring-emerald-700/20'
            }`}
          />
        </div>
      </div>
    </div>
  );
}

const LAYOUT_OPTIONS: {
  value: MenuLayoutOption;
  label: string;
  description: string;
}[] = [
  {
    value: 'CLASSIC',
    label: 'Classic List',
    description: 'Traditional horizontal rows with dish details on the left and image on the right.',
  },
  {
    value: 'COMPACT',
    label: 'Compact List',
    description: 'Dense, fast-scanning list tailored for large menus and beverage lists.',
  },
  {
    value: 'CARD',
    label: 'Card Grid',
    description: 'Two-column hospitality cards with clear pricing and customization cues.',
  },
  {
    value: 'LARGE_IMAGE',
    label: 'Large Image Cards',
    description: 'Visual showcase cards featuring full-width 16:10 photography.',
  },
];

const CARD_STYLE_OPTIONS: {
  value: ItemCardStyle;
  label: string;
  description: string;
}[] = [
  { value: 'minimal', label: 'Minimal', description: 'Clean editorial dividers without heavy boxes.' },
  { value: 'rounded', label: 'Rounded', description: 'Soft bordered cards with crisp framing.' },
  { value: 'elevated', label: 'Elevated', description: 'Lifted surface cards with subtle depth.' },
];

const BUTTON_STYLE_OPTIONS: {
  value: ButtonStyle;
  label: string;
  radiusClass: string;
}[] = [
  { value: 'rounded', label: 'Rounded', radiusClass: 'rounded-xl' },
  { value: 'pill', label: 'Pill', radiusClass: 'rounded-full' },
  { value: 'square', label: 'Square', radiusClass: 'rounded-none' },
];

export function ThemeEditor({
  draft,
  pendingPresetId,
  uploadingLogo,
  logoProgress,
  uploadingCover,
  coverProgress,
  onUploadLogo,
  onRemoveLogo,
  onUploadCover,
  onRemoveCover,
  onChangeTagline,
  onChangeSocialLink,
  onSelectPresetForPreview,
  onApplyPendingPreset,
  onCancelPendingPreset,
  onChangeThemeField,
}: ThemeEditorProps) {
  const pendingPreset = pendingPresetId ? getPresetById(pendingPresetId) : null;
  const activeColors = pendingPreset ? pendingPreset.theme : draft.theme;
  const textContrastRatio = getContrastRatio(
    activeColors.textColor,
    activeColors.backgroundColor
  );
  const lowContrastWarning = textContrastRatio < 4.5;

  return (
    <div className="space-y-6">
      {/* Section 1: Restaurant Branding */}
      <Card padding="md" className="space-y-5">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">1. Restaurant Branding</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Upload your logo and cover banner, add a short tagline, and connect social profiles.
          </p>
        </div>

        <ImageUploader
          label="Restaurant Logo"
          currentLabel="Current Logo"
          helperText="Square image recommended (512×512). Displayed in the customer menu header and hero."
          imageUrl={draft.logoUrl}
          aspect="square"
          uploading={uploadingLogo}
          progress={logoProgress}
          onUpload={onUploadLogo}
          onRemove={onRemoveLogo}
        />

        <div className="border-t border-zinc-100 pt-5">
          <ImageUploader
            label="Cover Image"
            currentLabel="Current Cover Image"
            helperText="Wide banner recommended (1600×700). Shown at the top of your digital menu."
            imageUrl={draft.coverImageUrl}
            aspect="wide"
            uploading={uploadingCover}
            progress={coverProgress}
            onUpload={onUploadCover}
            onRemove={onRemoveCover}
          />
        </div>

        <div className="border-t border-zinc-100 pt-5 space-y-4">
          <Input
            label="Short Tagline"
            placeholder="e.g., Wood-fired sourdough & seasonal small plates"
            value={draft.tagline}
            maxLength={140}
            onChange={(e) => onChangeTagline(e.target.value)}
            helperText="Optional subtitle displayed beneath your restaurant name on the customer menu."
          />

          <div className="space-y-3 pt-1">
            <div>
              <h3 className="text-sm font-medium text-zinc-900">Social Links</h3>
              <p className="text-xs text-zinc-500">
                Only configured links appear in your customer menu footer.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Instagram"
                placeholder="@yourrestaurant or https://instagram.com/..."
                value={draft.socialLinks.instagram}
                onChange={(e) => onChangeSocialLink('instagram', e.target.value)}
              />
              <Input
                label="Facebook"
                placeholder="https://facebook.com/yourpage"
                value={draft.socialLinks.facebook}
                onChange={(e) => onChangeSocialLink('facebook', e.target.value)}
              />
              <Input
                label="Website"
                placeholder="https://yourrestaurant.com"
                value={draft.socialLinks.website}
                onChange={(e) => onChangeSocialLink('website', e.target.value)}
              />
              <Input
                label="WhatsApp"
                placeholder="+91 98765 43210 or https://wa.me/..."
                value={draft.socialLinks.whatsapp}
                onChange={(e) => onChangeSocialLink('whatsapp', e.target.value)}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Section 2: Theme Presets & Brand Colors */}
      <Card padding="md" className="space-y-5">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">2. Colors & Theme Presets</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Click any preset to preview it live before applying, or fine-tune custom brand hex
            colors below.
          </p>
        </div>

        {/* Presets Grid */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {THEME_PRESETS.map((preset) => {
              const isApplied = !pendingPresetId && draft.theme.preset === preset.id;
              const isPreviewing = pendingPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPresetForPreview(preset.id)}
                  className={`flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    isPreviewing
                      ? 'border-amber-600 bg-amber-50/60 ring-1 ring-amber-600/30'
                      : isApplied
                        ? 'border-emerald-700 bg-emerald-50/40 ring-1 ring-emerald-700/20'
                        : 'border-zinc-200 bg-white hover:border-zinc-300'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900">{preset.name}</span>
                    {isPreviewing ? (
                      <Eye className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                    ) : isApplied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {[
                      preset.theme.backgroundColor,
                      preset.theme.primaryColor,
                      preset.theme.accentColor,
                      preset.theme.textColor,
                    ].map((hex, i) => (
                      <span
                        key={i}
                        className="h-4 w-4 rounded-full border border-zinc-300/80"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <p className="line-clamp-2 text-[11px] leading-snug text-zinc-500">
                    {preset.tagline}
                  </p>
                </button>
              );
            })}
          </div>

          {pendingPreset && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-amber-950">
                <p className="font-semibold">
                  Previewing “{pendingPreset.name}” preset
                </p>
                <p className="mt-0.5 text-amber-800">
                  Your current draft colors are untouched until you apply this preset.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={onCancelPendingPreset}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={onApplyPendingPreset}
                >
                  Apply Preset
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Individual Brand Color Pickers */}
        <div className="space-y-2.5 border-t border-zinc-100 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-zinc-900">Custom Brand Colors</h3>
            <span className="text-xs text-zinc-500">HEX format (#RRGGBB)</span>
          </div>

          <ColorFieldRow
            id="primary-color"
            label="Primary Color"
            description="Buttons, active category tabs, and cart bar."
            value={draft.theme.primaryColor}
            onChange={(hex) => onChangeThemeField('primaryColor', hex)}
          />
          <ColorFieldRow
            id="secondary-color"
            label="Secondary Color"
            description="Subtitles, option cues, and secondary metadata."
            value={draft.theme.secondaryColor}
            onChange={(hex) => onChangeThemeField('secondaryColor', hex)}
          />
          <ColorFieldRow
            id="accent-color"
            label="Accent Color"
            description="Open status, required selection highlights, and accents."
            value={draft.theme.accentColor}
            onChange={(hex) => onChangeThemeField('accentColor', hex)}
          />
          <ColorFieldRow
            id="background-color"
            label="Background Color"
            description="Main customer menu page background canvas."
            value={draft.theme.backgroundColor}
            onChange={(hex) => onChangeThemeField('backgroundColor', hex)}
          />
          <ColorFieldRow
            id="text-color"
            label="Text Color"
            description="Headings, dish names, and primary menu copy."
            value={draft.theme.textColor}
            onChange={(hex) => onChangeThemeField('textColor', hex)}
          />

          {lowContrastWarning && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <p>
                Text and background contrast is low ({textContrastRatio.toFixed(1)}:1). Choose
                darker text or a lighter canvas so guests can read your menu easily.
              </p>
            </div>
          )}
        </div>
      </Card>

      {/* Section 3: Typography */}
      <Card padding="md" className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">3. Typography</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Select a curated font pairing optimized for mobile menu readability.
          </p>
        </div>

        <div className="space-y-2">
          {CURATED_FONTS.map((font) => {
            const selected = draft.theme.fontFamily === font.family;
            return (
              <label
                key={font.family}
                className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                  selected
                    ? 'border-emerald-700 bg-emerald-50/40'
                    : 'border-zinc-200 bg-white hover:border-zinc-300'
                }`}
              >
                <span className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="theme-font-family"
                    value={font.family}
                    checked={selected}
                    onChange={() =>
                      onChangeThemeField('fontFamily', font.family as ThemeFontFamily)
                    }
                    className="mt-1 h-4 w-4 accent-emerald-700"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-zinc-900">
                      {font.pairingLabel}
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-500">
                      {font.description}
                    </span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </Card>

      {/* Section 4: Menu Layout */}
      <Card padding="md" className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">4. Menu Layout</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Choose how dishes are arranged across mobile and desktop screens.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {LAYOUT_OPTIONS.map((option) => {
            const selected = draft.theme.menuLayout === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onChangeThemeField('menuLayout', option.value)}
                className={`flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'border-emerald-700 bg-emerald-50/40 ring-1 ring-emerald-700/20'
                    : 'border-zinc-200 bg-white hover:border-zinc-300'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-900">{option.label}</span>
                  {selected && (
                    <Check className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p className="text-xs leading-relaxed text-zinc-500">{option.description}</p>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Section 5: Item Cards */}
      <Card padding="md" className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">5. Item Cards</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Customize dish surface framing and elevation.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {CARD_STYLE_OPTIONS.map((opt) => {
            const selected = draft.theme.cardStyle === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeThemeField('cardStyle', opt.value)}
                className={`flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'border-emerald-700 bg-emerald-50/40 ring-1 ring-emerald-700/20'
                    : 'border-zinc-200 bg-white hover:border-zinc-300'
                }`}
              >
                <span className="text-sm font-semibold text-zinc-900">{opt.label}</span>
                <span className="text-xs text-zinc-500 leading-snug">{opt.description}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Section 6: Buttons */}
      <Card padding="md" className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">6. Buttons</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Applies to Add buttons, category tabs, search input, and cart bar.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {BUTTON_STYLE_OPTIONS.map((opt) => {
            const selected = draft.theme.buttonStyle === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeThemeField('buttonStyle', opt.value)}
                className={`flex flex-col items-center gap-2.5 rounded-xl border p-3.5 transition-colors cursor-pointer ${
                  selected
                    ? 'border-emerald-700 bg-emerald-50/40 ring-1 ring-emerald-700/20'
                    : 'border-zinc-200 bg-white hover:border-zinc-300'
                }`}
              >
                <span
                  className={`inline-flex h-8 w-full items-center justify-center text-xs font-semibold ${opt.radiusClass}`}
                  style={{
                    backgroundColor: draft.theme.primaryColor,
                    color: getReadableTextColor(draft.theme.primaryColor),
                  }}
                >
                  Add
                </span>
                <span className="text-xs font-medium text-zinc-800">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
