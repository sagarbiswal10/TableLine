import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Globe, MapPin, Phone, Store } from 'lucide-react';
import { Button, Card, Input, Select } from '../../ui';
import { useRestaurantSettings } from '../../../hooks/useRestaurantSettings';
import { useToast } from '../../../hooks/useToast';
import type { GeneralSettingsInput, Restaurant } from '../../../types/models';
import {
  validateGeneralSettings,
  type GeneralSettingsErrors,
} from '../../../utils/settingsValidators';
import { generateSlug } from '../../../utils/slug';

const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR (₹ — Indian Rupee)' },
  { value: 'USD', label: 'USD ($ — US Dollar)' },
  { value: 'EUR', label: 'EUR (€ — Euro)' },
  { value: 'GBP', label: 'GBP (£ — British Pound)' },
  { value: 'AED', label: 'AED (د.إ — UAE Dirham)' },
  { value: 'SGD', label: 'SGD (S$ — Singapore Dollar)' },
  { value: 'AUD', label: 'AUD (A$ — Australian Dollar)' },
];

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'India Standard Time (Asia/Kolkata, UTC+05:30)' },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time (Asia/Dubai, UTC+04:00)' },
  { value: 'Asia/Singapore', label: 'Singapore Time (Asia/Singapore, UTC+08:00)' },
  { value: 'Europe/London', label: 'United Kingdom (Europe/London)' },
  { value: 'America/New_York', label: 'US Eastern (America/New_York)' },
  { value: 'America/Chicago', label: 'US Central (America/Chicago)' },
  { value: 'America/Los_Angeles', label: 'US Pacific (America/Los_Angeles)' },
  { value: 'Australia/Sydney', label: 'Australia Eastern (Australia/Sydney)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
];

function buildFormFromRestaurant(r: Restaurant): GeneralSettingsInput {
  return {
    name: r.name || '',
    slug: r.slug || '',
    description: r.description || '',
    phone: r.phone || '',
    email: r.email || '',
    website: r.website || r.socialLinks?.website || '',
    whatsapp: r.whatsapp || r.socialLinks?.whatsapp || '',
    address: r.address || '',
    addressLine2: r.addressLine2 || '',
    city: r.city || '',
    state: r.state || '',
    pincode: r.pincode || '',
    country: r.country || 'India',
    currency: r.currency || 'INR',
    timezone: r.timezone || 'Asia/Kolkata',
  };
}

export interface GeneralSettingsProps {
  restaurant: Restaurant;
  onDirtyChange: (dirty: boolean) => void;
}

export function GeneralSettings({ restaurant, onDirtyChange }: GeneralSettingsProps) {
  const { saveGeneral, saving } = useRestaurantSettings();
  const toast = useToast();

  const initialSnapshot = useMemo(
    () => buildFormFromRestaurant(restaurant),
    [
      restaurant.restaurantId,
      restaurant.name,
      restaurant.slug,
      restaurant.description,
      restaurant.phone,
      restaurant.email,
      restaurant.website,
      restaurant.whatsapp,
      restaurant.socialLinks?.website,
      restaurant.socialLinks?.whatsapp,
      restaurant.address,
      restaurant.addressLine2,
      restaurant.city,
      restaurant.state,
      restaurant.pincode,
      restaurant.country,
      restaurant.currency,
      restaurant.timezone,
    ]
  );

  const [form, setForm] = useState<GeneralSettingsInput>(initialSnapshot);
  const [errors, setErrors] = useState<GeneralSettingsErrors>({});
  const [slugChangeConfirmed, setSlugChangeConfirmed] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setForm(initialSnapshot);
    setErrors({});
    setSlugChangeConfirmed(false);
  }, [restaurant.restaurantId]);

  const isDirty = useMemo(() => {
    return (Object.keys(initialSnapshot) as (keyof GeneralSettingsInput)[]).some(
      (key) => form[key] !== initialSnapshot[key]
    );
  }, [form, initialSnapshot]);

  useEffect(() => {
    onDirtyChange(isDirty);
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);

  const normalizedSlugPreview = generateSlug(form.slug);
  const slugIsChanging = normalizedSlugPreview !== restaurant.slug;

  const updateField = <K extends keyof GeneralSettingsInput>(
    field: K,
    value: GeneralSettingsInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setSavedNotice(false);
    setSubmitError(null);
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (field === 'slug') {
      setSlugChangeConfirmed(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSavedNotice(false);

    const validationErrors = validateGeneralSettings(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    if (slugIsChanging && !slugChangeConfirmed) {
      setErrors((prev) => ({
        ...prev,
        slug: 'Confirm that you understand existing printed QR codes will need updating.',
      }));
      return;
    }

    try {
      const trimmedInput: GeneralSettingsInput = {
        name: form.name.trim(),
        slug: normalizedSlugPreview,
        description: form.description.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        website: form.website.trim(),
        whatsapp: form.whatsapp.trim(),
        address: form.address.trim(),
        addressLine2: form.addressLine2.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        country: form.country.trim() || 'India',
        currency: form.currency.trim() || 'INR',
        timezone: form.timezone.trim() || 'Asia/Kolkata',
      };
      const result = await saveGeneral(trimmedInput);
      setForm({ ...trimmedInput, slug: result.newSlug });
      setSlugChangeConfirmed(false);
      setSavedNotice(true);
      onDirtyChange(false);
      toast.success(
        'Saved successfully',
        result.slugChanged
          ? `Restaurant profile updated and menu URL moved to /menu/${result.newSlug}.`
          : 'General restaurant settings have been saved.'
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save general settings.';
      setSubmitError(message);
      toast.error('Save failed', message);
    }
  };

  const timezoneOptions = useMemo(() => {
    if (TIMEZONE_OPTIONS.some((tz) => tz.value === form.timezone)) {
      return TIMEZONE_OPTIONS;
    }
    return [{ value: form.timezone, label: form.timezone }, ...TIMEZONE_OPTIONS];
  }, [form.timezone]);

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <div>
        <h2 className="text-lg font-semibold text-zinc-900">General Information</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Manage your restaurant identity, contact details, address, and regional defaults.
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {submitError}
        </div>
      )}

      {/* Profile & Public Link */}
      <Card padding="lg" className="space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <Store className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Restaurant Profile
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            label="Restaurant Name"
            required
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            error={errors.name}
            placeholder="e.g., Spice Courtyard"
          />

          <Input
            label="Menu URL Slug"
            required
            leftPrefix="/menu/"
            value={form.slug}
            onChange={(e) => updateField('slug', e.target.value.toLowerCase())}
            error={errors.slug}
            helperText="Lowercase letters, numbers, and hyphens only."
          />
        </div>

        {slugIsChanging && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-sm text-amber-900">
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5 text-amber-700"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Changing your slug changes your menu link</p>
                <p className="mt-0.5 text-xs text-amber-800">
                  Existing printed table QR codes pointing to{' '}
                  <code className="font-mono">/menu/{restaurant.slug}</code> will stop working until
                  reprinted for <code className="font-mono">/menu/{normalizedSlugPreview}</code>.
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={slugChangeConfirmed}
                onChange={(e) => {
                  setSlugChangeConfirmed(e.target.checked);
                  if (errors.slug) setErrors((prev) => ({ ...prev, slug: undefined }));
                }}
                className="h-4 w-4 rounded border-amber-400 text-emerald-700 focus:ring-emerald-700"
              />
              I understand that existing printed QR codes will need to be updated
            </label>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="restaurant-description"
            className="block text-sm font-medium text-zinc-800"
          >
            Description
          </label>
          <textarea
            id="restaurant-description"
            rows={3}
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
            placeholder="Short introduction shown on your customer digital menu..."
            maxLength={500}
            className="w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
          />
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Displayed in your public menu header and restaurant overview.</span>
            <span>{form.description.length}/500</span>
          </div>
          {errors.description && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {errors.description}
            </p>
          )}
        </div>
      </Card>

      {/* Contact Information */}
      <Card padding="lg" className="space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <Phone className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Contact & Online Presence
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            label="Phone Number"
            type="tel"
            value={form.phone}
            onChange={(e) => updateField('phone', e.target.value)}
            error={errors.phone}
            placeholder="+91 98765 43210"
          />
          <Input
            label="Contact Email"
            type="email"
            value={form.email}
            onChange={(e) => updateField('email', e.target.value)}
            error={errors.email}
            placeholder="hello@yourrestaurant.com"
          />
          <Input
            label="Website"
            type="url"
            value={form.website}
            onChange={(e) => updateField('website', e.target.value)}
            error={errors.website}
            placeholder="https://yourrestaurant.com"
          />
          <Input
            label="WhatsApp"
            value={form.whatsapp}
            onChange={(e) => updateField('whatsapp', e.target.value)}
            error={errors.whatsapp}
            placeholder="+91 98765 43210 or wa.me/..."
          />
        </div>
      </Card>

      {/* Address */}
      <Card padding="lg" className="space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <MapPin className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Location & Address
        </div>

        <div className="grid grid-cols-1 gap-4">
          <Input
            label="Address Line 1"
            value={form.address}
            onChange={(e) => updateField('address', e.target.value)}
            error={errors.address}
            placeholder="Street address, building or floor"
          />
          <Input
            label="Address Line 2"
            value={form.addressLine2}
            onChange={(e) => updateField('addressLine2', e.target.value)}
            error={errors.addressLine2}
            placeholder="Landmark, neighborhood or suite (optional)"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="City"
            value={form.city}
            onChange={(e) => updateField('city', e.target.value)}
            error={errors.city}
            placeholder="Bengaluru"
          />
          <Input
            label="State"
            value={form.state}
            onChange={(e) => updateField('state', e.target.value)}
            error={errors.state}
            placeholder="Karnataka"
          />
          <Input
            label="Pincode"
            value={form.pincode}
            onChange={(e) => updateField('pincode', e.target.value)}
            error={errors.pincode}
            placeholder="560001"
          />
          <Input
            label="Country"
            value={form.country}
            onChange={(e) => updateField('country', e.target.value)}
            error={errors.country}
            placeholder="India"
          />
        </div>
      </Card>

      {/* Regional & Operational Defaults */}
      <Card padding="lg" className="space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <Globe className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Regional Preferences
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Select
            label="Currency"
            value={form.currency}
            onChange={(e) => updateField('currency', e.target.value)}
            options={CURRENCY_OPTIONS}
            error={errors.currency}
          />
          <Select
            label="Timezone"
            value={form.timezone}
            onChange={(e) => updateField('timezone', e.target.value)}
            options={timezoneOptions}
            error={errors.timezone}
            helperText="Used to evaluate open/closed business hours accurately."
          />
        </div>
      </Card>

      {/* Explicit Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-5 py-4">
        <div className="text-sm">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Saved successfully
            </span>
          ) : isDirty ? (
            <span className="text-amber-700 font-medium">You have unsaved changes.</span>
          ) : (
            <span className="text-zinc-500">All changes saved.</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setForm(initialSnapshot);
                setErrors({});
                setSubmitError(null);
                setSlugChangeConfirmed(false);
              }}
            >
              Discard
            </Button>
          )}
          <Button type="submit" variant="primary" loading={saving} disabled={!isDirty && !saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </form>
  );
}
