import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Search, XCircle } from 'lucide-react';
import {
  CURRENCY_OPTIONS,
  DEFAULT_RESTAURANT_CONFIG,
  TIMEZONE_OPTIONS,
} from '../../constants/defaults';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { checkSlugAvailability, createRestaurant } from '../../services/restaurantService';
import { mapFirebaseError } from '../../utils/errorMapper';
import { generateSlug, isValidSlug } from '../../utils/slug';
import { validateCreateRestaurantInput, type ValidationErrors } from '../../utils/validators';
import { BrandMark } from '../../components/common/BrandMark';
import { VerificationNotice } from '../../components/common/VerificationNotice';
import { Button, ButtonLink, Card, Input, Select } from '../../components/ui';

type SlugStatus = 'idle' | 'checking' | 'available' | 'taken';

export function CreateRestaurantPage() {
  const { user, memberships, refreshMemberships } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugStatus, setSlugStatus] = useState<SlugStatus>('idle');

  const [description, setDescription] = useState('');
  const [city, setCity] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [country, setCountry] = useState<string>(DEFAULT_RESTAURANT_CONFIG.country);
  const [currency, setCurrency] = useState<string>(DEFAULT_RESTAURANT_CONFIG.currency);
  const [timezone, setTimezone] = useState<string>(DEFAULT_RESTAURANT_CONFIG.timezone);

  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveSlug = slugTouched ? generateSlug(slug) : generateSlug(name);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched) {
      setSlug(generateSlug(value));
      setSlugStatus('idle');
    }
    if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
  };

  const handleSlugChange = (value: string) => {
    setSlugTouched(true);
    setSlug(value);
    setSlugStatus('idle');
    if (fieldErrors.slug) setFieldErrors((prev) => ({ ...prev, slug: '' }));
  };

  const handleCheckSlug = async () => {
    const normalized = generateSlug(effectiveSlug);
    setSlug(normalized);
    setSlugTouched(true);

    if (!isValidSlug(normalized)) {
      setFieldErrors((prev) => ({
        ...prev,
        slug: 'Slug must be 2–80 characters using lowercase letters, numbers, and hyphens.',
      }));
      return;
    }

    setSlugStatus('checking');
    setFieldErrors((prev) => ({ ...prev, slug: '' }));
    try {
      const available = await checkSlugAvailability(normalized);
      setSlugStatus(available ? 'available' : 'taken');
      if (!available) {
        setFieldErrors((prev) => ({
          ...prev,
          slug: 'This menu URL is already in use. Choose another slug.',
        }));
      }
    } catch (err) {
      setSlugStatus('idle');
      const mapped = mapFirebaseError(err);
      toast.error(mapped.title, mapped.message);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setFormError(null);

    const payload = {
      name,
      slug: effectiveSlug,
      description,
      city,
      state: stateRegion,
      country,
      currency,
      timezone,
    };

    const errors = validateCreateRestaurantInput(payload);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const created = await createRestaurant(user, payload);
      await refreshMemberships(created.restaurantId);
      toast.success(
        'Restaurant created successfully.',
        `Your public menu route is ready at /menu/${created.slug}.`
      );
      navigate(ROUTES.ADMIN, { replace: true });
    } catch (err) {
      const mapped = mapFirebaseError(err);
      setFormError(mapped.message);
      if (mapped.code === 'slug-taken') {
        setSlugStatus('taken');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col">
      <header className="h-16 border-b border-zinc-200 bg-white">
        <div className="h-full max-w-3xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          <BrandMark to={ROUTES.HOME} />
          {memberships.length > 0 && (
            <Link
              to={ROUTES.ADMIN}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Admin</span>
            </Link>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
            Create your restaurant
          </h1>
          <p className="mt-2 text-sm sm:text-base text-zinc-600 leading-relaxed">
            Set up your restaurant tenant profile and claim your public customer menu link. You
            will automatically be assigned as the restaurant Owner.
          </p>
        </div>

        <VerificationNotice />

        <Card padding="lg">
          {formError && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/70 p-3.5 text-sm text-red-800"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            <div className="space-y-4">
              <Input
                label="Restaurant name"
                name="restaurantName"
                placeholder="e.g., The Food Corner"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                error={fieldErrors.name}
                required
              />

              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                  <div className="flex-1">
                    <Input
                      label="Public menu URL slug"
                      name="slug"
                      leftPrefix="/menu/"
                      placeholder="the-food-corner"
                      value={slug}
                      onChange={(e) => handleSlugChange(e.target.value)}
                      onBlur={() => {
                        if (slug.trim()) setSlug(generateSlug(slug));
                      }}
                      error={fieldErrors.slug}
                      helperText="Lowercase letters, numbers, and hyphens only. Stable after creation."
                      required
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleCheckSlug}
                    loading={slugStatus === 'checking'}
                    leftIcon={<Search className="h-4 w-4" />}
                    className="sm:mb-[22px]"
                  >
                    Check availability
                  </Button>
                </div>

                {slugStatus === 'available' && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      <span className="font-mono">/menu/{effectiveSlug}</span> is available.
                    </span>
                  </p>
                )}
                {slugStatus === 'taken' && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                    <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      <span className="font-mono">/menu/{effectiveSlug}</span> is already taken.
                    </span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="restaurant-description"
                  className="block text-sm font-medium text-zinc-800"
                >
                  Short description
                </label>
                <textarea
                  id="restaurant-description"
                  rows={3}
                  maxLength={500}
                  placeholder="Optional overview of your cuisine or dining experience"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                />
                {fieldErrors.description && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {fieldErrors.description}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="City"
                name="city"
                placeholder="Bengaluru"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                error={fieldErrors.city}
              />
              <Input
                label="State"
                name="state"
                placeholder="Karnataka"
                value={stateRegion}
                onChange={(e) => setStateRegion(e.target.value)}
              />
              <Input
                label="Country"
                name="country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              />
            </div>

            <div className="pt-4 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Currency"
                name="currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                options={CURRENCY_OPTIONS}
              />
              <Select
                label="Timezone"
                name="timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                options={TIMEZONE_OPTIONS}
              />
            </div>

            <div className="pt-4 border-t border-zinc-100 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
              {memberships.length > 0 && (
                <ButtonLink to={ROUTES.ADMIN} variant="secondary">
                  Cancel
                </ButtonLink>
              )}
              <Button
                type="submit"
                variant="primary"
                loading={submitting}
                disabled={!user?.emailVerified}
              >
                Create Restaurant
              </Button>
            </div>
          </form>
        </Card>
      </main>
    </div>
  );
}
