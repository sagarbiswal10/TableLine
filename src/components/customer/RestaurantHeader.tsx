import { useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import type { ButtonStyle, OperatingStatusResult } from '../../types/models';
import { getButtonRadiusClass } from '../../utils/themeUtils';

export interface RestaurantHeaderProps {
  restaurantName: string;
  logoUrl?: string;
  isOpen: boolean;
  operatingStatus?: OperatingStatusResult;
  cartItemCount: number;
  buttonStyle: ButtonStyle;
  onOpenCart: () => void;
  isPreview?: boolean;
}

export function RestaurantHeader({
  restaurantName,
  logoUrl,
  isOpen,
  operatingStatus,
  cartItemCount,
  buttonStyle,
  onOpenCart,
  isPreview = false,
}: RestaurantHeaderProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const showLogo = Boolean(logoUrl) && !logoFailed;
  const initials = (restaurantName || 'R').trim().slice(0, 2).toUpperCase();
  const radiusClass = getButtonRadiusClass(buttonStyle);

  const isPaused = operatingStatus?.orderingStatus === 'PAUSED';
  const effectiveOpen = operatingStatus ? operatingStatus.restaurantStatus === 'OPEN' : isOpen;
  const statusText = isPaused ? 'Ordering Paused' : effectiveOpen ? 'Open' : 'Closed';
  const dotColor = isPaused ? '#D97706' : effectiveOpen ? '#15803D' : '#71717A';
  const statusColor = isPaused
    ? '#B45309'
    : effectiveOpen
    ? '#15803D'
    : 'var(--muted-text-color)';

  return (
    <header
      className={`${isPreview ? 'sticky' : 'sticky'} top-0 z-30 h-14 border-b backdrop-blur-md`}
      style={{
        backgroundColor: 'color-mix(in srgb, var(--surface-color) 92%, transparent)',
        borderColor: 'var(--border-color)',
      }}
    >
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-2.5 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          {showLogo ? (
            <img
              src={logoUrl}
              alt={`${restaurantName} logo`}
              onError={() => setLogoFailed(true)}
              className="h-9 w-9 shrink-0 rounded-lg border object-cover"
              style={{ borderColor: 'var(--border-color)' }}
            />
          ) : (
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold tracking-wide"
              style={{
                backgroundColor: 'var(--primary-color)',
                color: 'var(--primary-contrast-color)',
              }}
              aria-hidden="true"
            >
              {initials}
            </div>
          )}

          <div className="min-w-0">
            <p
              className="truncate text-sm font-semibold leading-tight"
              style={{
                color: 'var(--text-color)',
                fontFamily: 'var(--menu-heading-font)',
              }}
            >
              {restaurantName}
            </p>
            <p
              className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-medium leading-tight"
              style={{ color: statusColor }}
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: dotColor }}
                aria-hidden="true"
              />
              <span className="truncate">{statusText}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCart}
          aria-label={
            cartItemCount > 0 ? `Open cart with ${cartItemCount} items` : 'Open cart'
          }
          className={`inline-flex min-h-[40px] min-w-[44px] items-center justify-center gap-2 border px-3 py-1.5 text-sm font-medium transition-opacity hover:opacity-90 cursor-pointer ${radiusClass}`}
          style={{
            backgroundColor:
              cartItemCount > 0 ? 'var(--primary-color)' : 'var(--surface-muted-color)',
            color:
              cartItemCount > 0 ? 'var(--primary-contrast-color)' : 'var(--text-color)',
            borderColor:
              cartItemCount > 0 ? 'var(--primary-color)' : 'var(--border-color)',
          }}
        >
          <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="tabular-nums font-semibold">
            {cartItemCount > 0 ? cartItemCount : 'Cart'}
          </span>
        </button>
      </div>
    </header>
  );
}
