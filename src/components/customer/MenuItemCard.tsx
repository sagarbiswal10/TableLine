import { useState } from 'react';
import { Flame, Heart, Leaf, Plus, UtensilsCrossed } from 'lucide-react';
import type {
  ButtonStyle,
  ItemCardStyle,
  MenuItem,
  MenuLayoutOption,
} from '../../types/models';
import { formatPrice } from '../../utils/currency';
import { getButtonRadiusClass, getCardStyleClass } from '../../utils/themeUtils';

export interface MenuItemCardProps {
  item: MenuItem;
  currency: string;
  layout: MenuLayoutOption;
  cardStyle: ItemCardStyle;
  buttonStyle: ButtonStyle;
  orderingDisabled?: boolean;
  orderingDisabledLabel?: string;
  isFavorite?: boolean;
  onToggleFavorite?: (itemId: string) => void;
  onOpenDetails: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

function DishPlaceholder({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className="flex h-full w-full items-center justify-center"
      style={{ backgroundColor: 'var(--surface-muted-color)' }}
      aria-hidden="true"
    >
      <UtensilsCrossed
        className={compact ? 'h-4 w-4' : 'h-6 w-6'}
        style={{ color: 'var(--muted-text-color)', opacity: 0.55 }}
      />
    </div>
  );
}

function DietaryLine({ item }: { item: MenuItem }) {
  const cleanTags = (item.tags || [])
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !['veg', 'vegan', 'spicy'].includes(t.toLowerCase()))
    .slice(0, 2);

  const hasMetadata =
    item.isVegan ||
    item.isVegetarian ||
    item.isSpicy ||
    !item.isAvailable ||
    cleanTags.length > 0;
  if (!hasMetadata) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold tracking-wider uppercase">
      {item.isVegan ? (
        <span className="inline-flex items-center gap-1" style={{ color: '#15803D' }}>
          <Leaf className="h-3 w-3" aria-hidden="true" />
          VEGAN
        </span>
      ) : item.isVegetarian ? (
        <span className="inline-flex items-center gap-1" style={{ color: '#15803D' }}>
          <Leaf className="h-3 w-3" aria-hidden="true" />
          VEG
        </span>
      ) : null}

      {item.isSpicy && (
        <span className="inline-flex items-center gap-1" style={{ color: '#C2410C' }}>
          <Flame className="h-3 w-3" aria-hidden="true" />
          SPICY
        </span>
      )}

      {cleanTags.map((tag) => (
        <span key={tag} style={{ color: 'var(--secondary-color)' }}>
          {tag}
        </span>
      ))}

      {!item.isAvailable && (
        <span style={{ color: 'var(--muted-text-color)' }}>Currently Unavailable</span>
      )}
    </div>
  );
}

export function MenuItemCard({
  item,
  currency,
  layout,
  cardStyle,
  buttonStyle,
  orderingDisabled = false,
  orderingDisabledLabel = 'Unavailable',
  isFavorite = false,
  onToggleFavorite,
  onOpenDetails,
  onQuickAdd,
}: MenuItemCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const hasImage = Boolean(item.imageUrl) && !imgFailed;
  const hasCustomizations = item.variants.length > 0 || item.addOns.length > 0;
  const btnRadius = getButtonRadiusClass(buttonStyle);
  const cardClass = getCardStyleClass(cardStyle);

  const canAdd = item.isAvailable && !orderingDisabled;

  const handleActionClick = () => {
    if (!canAdd) return;
    if (hasCustomizations) {
      onOpenDetails(item);
    } else {
      onQuickAdd(item);
    }
  };

  const cardSurfaceStyle =
    cardStyle === 'minimal'
      ? {
          backgroundColor: 'transparent',
          borderColor: 'var(--border-color)',
        }
      : {
          backgroundColor: 'var(--surface-color)',
          borderColor: 'var(--border-color)',
        };

  const favoriteButton = onToggleFavorite ? (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleFavorite(item.id);
      }}
      aria-pressed={isFavorite}
      aria-label={
        isFavorite
          ? `Remove ${item.name} from favorites`
          : `Save ${item.name} to favorites`
      }
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-opacity hover:opacity-80 cursor-pointer"
      style={{
        color: isFavorite ? '#DC2626' : 'var(--muted-text-color)',
      }}
    >
      <Heart
        className="h-4 w-4"
        fill={isFavorite ? 'currentColor' : 'none'}
        aria-hidden="true"
      />
    </button>
  ) : null;

  const actionButton = (
    <button
      type="button"
      disabled={!canAdd}
      onClick={handleActionClick}
      aria-label={
        !item.isAvailable
          ? `${item.name} is currently unavailable`
          : orderingDisabled
            ? `${orderingDisabledLabel}`
            : hasCustomizations
              ? `Customize and add ${item.name}`
              : `Add ${item.name} to cart`
      }
      className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 px-3.5 py-1.5 text-xs font-semibold transition-opacity cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${btnRadius}`}
      style={{
        backgroundColor: canAdd
          ? 'var(--primary-color)'
          : 'var(--surface-muted-color)',
        color: canAdd
          ? 'var(--primary-contrast-color)'
          : 'var(--muted-text-color)',
      }}
    >
      {!item.isAvailable ? (
        <span>Unavailable</span>
      ) : orderingDisabled ? (
        <span>{orderingDisabledLabel}</span>
      ) : (
        <>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{hasCustomizations ? 'Select' : 'Add'}</span>
        </>
      )}
    </button>
  );

  // LARGE IMAGE LAYOUT
  if (layout === 'LARGE_IMAGE') {
    return (
      <article
        className={`flex flex-col overflow-hidden ${cardClass} ${
          item.isAvailable ? '' : 'opacity-65'
        }`}
        style={cardSurfaceStyle}
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => onOpenDetails(item)}
            className="group relative block aspect-[16/10] w-full overflow-hidden text-left cursor-pointer"
            aria-label={`View details for ${item.name}`}
          >
            {hasImage ? (
              <img
                src={item.imageUrl}
                alt={item.name}
                loading="lazy"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            ) : (
              <DishPlaceholder />
            )}
          </button>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(item.id)}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite
                  ? `Remove ${item.name} from favorites`
                  : `Save ${item.name} to favorites`
              }
              className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full border shadow-sm cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-color)',
                borderColor: 'var(--border-color)',
                color: isFavorite ? '#DC2626' : 'var(--text-color)',
              }}
            >
              <Heart
                className="h-4 w-4"
                fill={isFavorite ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between gap-3 p-4">
          <div className="space-y-1.5">
            <DietaryLine item={item} />
            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              className="block w-full text-left cursor-pointer"
            >
              <h3
                className="text-base font-semibold leading-snug"
                style={{
                  color: 'var(--text-color)',
                  fontFamily: 'var(--menu-heading-font)',
                }}
              >
                {item.name}
              </h3>
            </button>
            {item.description && (
              <p
                className="line-clamp-2 text-sm leading-relaxed"
                style={{ color: 'var(--muted-text-color)' }}
              >
                {item.description}
              </p>
            )}
            {hasCustomizations && (
              <p className="text-xs" style={{ color: 'var(--secondary-color)' }}>
                Customizable
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span
              className="text-base font-semibold tabular-nums"
              style={{ color: 'var(--text-color)' }}
            >
              {formatPrice(item.price, currency)}
            </span>
            {actionButton}
          </div>
        </div>
      </article>
    );
  }

  // COMPACT LIST LAYOUT
  if (layout === 'COMPACT') {
    return (
      <article
        className={`flex items-center justify-between gap-2.5 py-3 ${
          cardStyle === 'minimal' ? 'border-b' : `${cardClass} px-3.5`
        } ${item.isAvailable ? '' : 'opacity-65'}`}
        style={cardSurfaceStyle}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {hasImage && (
            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-color)' }}
              aria-label={`View details for ${item.name}`}
            >
              <img
                src={item.imageUrl}
                alt={item.name}
                loading="lazy"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <DietaryLine item={item} />
            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              className="block w-full text-left cursor-pointer"
            >
              <h3
                className="truncate text-sm font-semibold sm:text-base"
                style={{
                  color: 'var(--text-color)',
                  fontFamily: 'var(--menu-heading-font)',
                }}
              >
                {item.name}
              </h3>
            </button>
            {item.description && (
              <p
                className="truncate text-xs"
                style={{ color: 'var(--muted-text-color)' }}
              >
                {item.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {favoriteButton}
          <span
            className="text-sm font-semibold tabular-nums"
            style={{ color: 'var(--text-color)' }}
          >
            {formatPrice(item.price, currency)}
          </span>
          {actionButton}
        </div>
      </article>
    );
  }

  // CLASSIC LIST & CARD GRID LAYOUTS
  const isClassic = layout === 'CLASSIC';
  return (
    <article
      className={`flex gap-3.5 sm:gap-4 ${
        isClassic
          ? cardStyle === 'minimal'
            ? 'border-b py-4'
            : `${cardClass} p-4`
          : `${cardClass} p-4`
      } ${item.isAvailable ? '' : 'opacity-65'}`}
      style={cardSurfaceStyle}
    >
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              <DietaryLine item={item} />
              <button
                type="button"
                onClick={() => onOpenDetails(item)}
                className="block w-full text-left cursor-pointer"
              >
                <h3
                  className="text-base font-semibold leading-snug"
                  style={{
                    color: 'var(--text-color)',
                    fontFamily: 'var(--menu-heading-font)',
                  }}
                >
                  {item.name}
                </h3>
              </button>
            </div>
            {favoriteButton}
          </div>
          {item.description && (
            <p
              className="line-clamp-2 text-sm leading-relaxed"
              style={{ color: 'var(--muted-text-color)' }}
            >
              {item.description}
            </p>
          )}
          {hasCustomizations && (
            <p className="text-xs" style={{ color: 'var(--secondary-color)' }}>
              {item.variants.length > 0 && item.addOns.length > 0
                ? 'Options & add-ons available'
                : item.variants.length > 0
                  ? 'Multiple options available'
                  : 'Add-ons available'}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span
            className="text-sm font-semibold tabular-nums sm:text-base"
            style={{ color: 'var(--text-color)' }}
          >
            {formatPrice(item.price, currency)}
          </span>
          {actionButton}
        </div>
      </div>

      {(hasImage || !isClassic) && (
        <button
          type="button"
          onClick={() => onOpenDetails(item)}
          className="h-24 w-24 shrink-0 self-start overflow-hidden rounded-xl border sm:h-28 sm:w-28 cursor-pointer"
          style={{ borderColor: 'var(--border-color)' }}
          aria-label={`View details for ${item.name}`}
        >
          {hasImage ? (
            <img
              src={item.imageUrl}
              alt={item.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <DishPlaceholder compact />
          )}
        </button>
      )}
    </article>
  );
}
