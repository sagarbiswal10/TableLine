import { useState } from 'react';
import { MapPin } from 'lucide-react';
import type { OperatingStatusResult } from '../../types/models';

export interface RestaurantHeroProps {
  name: string;
  tagline?: string;
  description?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  isOpen: boolean;
  operatingStatus?: OperatingStatusResult;
  city?: string;
  state?: string;
  country?: string;
}

export function RestaurantHero({
  name,
  tagline,
  description,
  logoUrl,
  coverImageUrl,
  isOpen,
  operatingStatus,
  city,
  state,
  country,
}: RestaurantHeroProps) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const showCover = Boolean(coverImageUrl) && !coverFailed;
  const showLogo = Boolean(logoUrl) && !logoFailed;
  const locationLine = [city, state, country].filter(Boolean).join(', ');
  const initials = (name || 'R').trim().slice(0, 2).toUpperCase();

  const isPaused = operatingStatus?.orderingStatus === 'PAUSED';
  const effectiveOpen = operatingStatus ? operatingStatus.restaurantStatus === 'OPEN' : isOpen;
  const heroStatusLabel = isPaused
    ? 'ORDERING PAUSED'
    : effectiveOpen
    ? 'OPEN NOW'
    : 'CLOSED';

  return (
    <section aria-label="Restaurant overview" className="w-full">
      {showCover ? (
        <div className="relative h-44 w-full overflow-hidden sm:h-60">
          <img
            src={coverImageUrl}
            alt={`${name} cover`}
            onError={() => setCoverFailed(true)}
            className="h-full w-full object-cover"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.22) 55%, rgba(0,0,0,0.08) 100%)',
            }}
            aria-hidden="true"
          />
          <div className="absolute inset-x-0 bottom-0 mx-auto max-w-5xl px-4 pb-5 sm:px-6">
            <div className="flex items-end gap-3.5">
              {showLogo ? (
                <img
                  src={logoUrl}
                  alt={`${name} logo`}
                  onError={() => setLogoFailed(true)}
                  className="h-14 w-14 shrink-0 rounded-xl border-2 border-white/90 bg-white object-cover shadow-sm sm:h-16 sm:w-16"
                />
              ) : (
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/30 text-base font-bold shadow-sm sm:h-16 sm:w-16"
                  style={{
                    backgroundColor: 'var(--primary-color)',
                    color: 'var(--primary-contrast-color)',
                  }}
                  aria-hidden="true"
                >
                  {initials}
                </div>
              )}
              <div className="min-w-0 text-white">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-white/90">
                    {heroStatusLabel}
                  </span>
                  {locationLine && (
                    <>
                      <span aria-hidden="true" className="text-white/50">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-white/85">
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{locationLine}</span>
                      </span>
                    </>
                  )}
                </div>
                <h1
                  className="mt-0.5 truncate text-2xl font-bold tracking-tight text-white sm:text-3xl"
                  style={{ fontFamily: 'var(--menu-heading-font)' }}
                >
                  {name}
                </h1>
                {tagline && (
                  <p className="mt-0.5 line-clamp-1 text-sm text-white/90">{tagline}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="border-b"
          style={{
            backgroundColor: 'var(--surface-color)',
            borderColor: 'var(--border-color)',
          }}
        >
          <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
            <div className="flex items-start gap-4">
              {showLogo && (
                <img
                  src={logoUrl}
                  alt={`${name} logo`}
                  onError={() => setLogoFailed(true)}
                  className="h-14 w-14 shrink-0 rounded-xl border object-cover sm:h-16 sm:w-16"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className="font-semibold uppercase tracking-wider"
                    style={{
                      color: isPaused
                        ? '#B45309'
                        : effectiveOpen
                        ? 'var(--accent-color)'
                        : 'var(--muted-text-color)',
                    }}
                  >
                    {isPaused ? 'ORDERING PAUSED' : effectiveOpen ? 'OPEN' : 'CLOSED'}
                  </span>
                  {locationLine && (
                    <>
                      <span aria-hidden="true" style={{ color: 'var(--muted-text-color)' }}>
                        ·
                      </span>
                      <span
                        className="inline-flex items-center gap-1"
                        style={{ color: 'var(--muted-text-color)' }}
                      >
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{locationLine}</span>
                      </span>
                    </>
                  )}
                </div>

                <h1
                  className="text-2xl font-bold tracking-tight sm:text-3xl"
                  style={{
                    color: 'var(--text-color)',
                    fontFamily: 'var(--menu-heading-font)',
                  }}
                >
                  {name}
                </h1>

                {tagline && (
                  <p
                    className="text-sm font-medium sm:text-base"
                    style={{ color: 'var(--secondary-color)' }}
                  >
                    {tagline}
                  </p>
                )}

                {description && (
                  <p
                    className="max-w-2xl text-sm leading-relaxed"
                    style={{ color: 'var(--muted-text-color)' }}
                  >
                    {description}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showCover && description && (
        <div
          className="border-b"
          style={{
            backgroundColor: 'var(--surface-color)',
            borderColor: 'var(--border-color)',
          }}
        >
          <div className="mx-auto max-w-5xl px-4 py-3.5 sm:px-6">
            <p
              className="max-w-2xl text-sm leading-relaxed"
              style={{ color: 'var(--muted-text-color)' }}
            >
              {description}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
