import type {
  ButtonStyle,
  ItemCardStyle,
  MenuCategory,
  MenuItem,
  MenuLayoutOption,
} from '../../types/models';
import { MenuItemCard } from './MenuItemCard';

export interface MenuSectionProps {
  category: MenuCategory;
  items: MenuItem[];
  currency: string;
  layout: MenuLayoutOption;
  cardStyle: ItemCardStyle;
  buttonStyle: ButtonStyle;
  forceSingleColumn?: boolean;
  orderingDisabled?: boolean;
  orderingDisabledLabel?: string;
  isFavorite?: (itemId: string) => boolean;
  onToggleFavorite?: (itemId: string) => void;
  onOpenDetails: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

export function MenuSection({
  category,
  items,
  currency,
  layout,
  cardStyle,
  buttonStyle,
  forceSingleColumn = false,
  orderingDisabled = false,
  orderingDisabledLabel,
  isFavorite,
  onToggleFavorite,
  onOpenDetails,
  onQuickAdd,
}: MenuSectionProps) {
  if (items.length === 0) return null;

  const isGridLayout = layout === 'CARD' || layout === 'LARGE_IMAGE';
  const gridClass = isGridLayout
    ? forceSingleColumn
      ? 'grid grid-cols-1 gap-4'
      : layout === 'LARGE_IMAGE'
        ? 'grid grid-cols-1 sm:grid-cols-2 gap-5'
        : 'grid grid-cols-1 md:grid-cols-2 gap-4'
    : cardStyle === 'minimal'
      ? 'flex flex-col'
      : layout === 'COMPACT'
        ? 'flex flex-col gap-2'
        : 'flex flex-col gap-3';

  return (
    <section
      id={`menu-category-${category.id}`}
      aria-labelledby={`menu-category-heading-${category.id}`}
      className="space-y-3.5 scroll-mt-32"
    >
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h2
            id={`menu-category-heading-${category.id}`}
            className="text-lg font-bold tracking-tight sm:text-xl"
            style={{
              color: 'var(--text-color)',
              fontFamily: 'var(--menu-heading-font)',
            }}
          >
            {category.name}
          </h2>
          {category.description && (
            <p
              className="mt-0.5 text-sm leading-relaxed"
              style={{ color: 'var(--muted-text-color)' }}
            >
              {category.description}
            </p>
          )}
        </div>
        <span
          className="shrink-0 text-xs font-medium tabular-nums"
          style={{ color: 'var(--muted-text-color)' }}
        >
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      <div className={gridClass}>
        {items.map((item) => (
          <MenuItemCard
            key={item.id}
            item={item}
            currency={currency}
            layout={layout}
            cardStyle={cardStyle}
            buttonStyle={buttonStyle}
            orderingDisabled={orderingDisabled}
            orderingDisabledLabel={orderingDisabledLabel}
            isFavorite={isFavorite ? isFavorite(item.id) : false}
            onToggleFavorite={onToggleFavorite}
            onOpenDetails={onOpenDetails}
            onQuickAdd={onQuickAdd}
          />
        ))}
      </div>
    </section>
  );
}
