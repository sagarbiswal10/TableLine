import { Heart } from 'lucide-react';
import type { ButtonStyle, MenuCategory } from '../../types/models';
import { FAVORITES_CATEGORY_ID } from '../../utils/customerMenuUtils';
import { getButtonRadiusClass } from '../../utils/themeUtils';

export interface CategoryNavigationProps {
  categories: MenuCategory[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  buttonStyle: ButtonStyle;
  favoriteCount?: number;
}

export function CategoryNavigation({
  categories,
  selectedCategoryId,
  onSelectCategory,
  buttonStyle,
  favoriteCount = 0,
}: CategoryNavigationProps) {
  if (categories.length === 0) return null;

  const radiusClass = getButtonRadiusClass(buttonStyle);
  const favoritesSelected = selectedCategoryId === FAVORITES_CATEGORY_ID;

  return (
    <nav
      aria-label="Menu categories"
      className="sticky top-14 z-20 -mx-4 border-b px-4 py-2 sm:-mx-6 sm:px-6"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--background-color) 94%, transparent)',
        borderColor: 'var(--border-color)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div
        role="tablist"
        aria-label="Filter menu by category"
        className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategoryId === 'all'}
          onClick={() => onSelectCategory('all')}
          className={`min-h-[44px] shrink-0 whitespace-nowrap border px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${radiusClass}`}
          style={
            selectedCategoryId === 'all'
              ? {
                  backgroundColor: 'var(--primary-color)',
                  color: 'var(--primary-contrast-color)',
                  borderColor: 'var(--primary-color)',
                }
              : {
                  backgroundColor: 'var(--surface-color)',
                  color: 'var(--text-color)',
                  borderColor: 'var(--border-color)',
                }
          }
        >
          All
        </button>

        {favoriteCount > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={favoritesSelected}
            onClick={() => onSelectCategory(FAVORITES_CATEGORY_ID)}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${radiusClass}`}
            style={
              favoritesSelected
                ? {
                    backgroundColor: 'var(--primary-color)',
                    color: 'var(--primary-contrast-color)',
                    borderColor: 'var(--primary-color)',
                  }
                : {
                    backgroundColor: 'var(--surface-color)',
                    color: 'var(--text-color)',
                    borderColor: 'var(--border-color)',
                  }
            }
          >
            <Heart
              className="h-3.5 w-3.5 shrink-0"
              fill={favoritesSelected ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <span>Favorites</span>
            <span className="tabular-nums text-xs opacity-80">{favoriteCount}</span>
          </button>
        )}

        {categories.map((category) => {
          const isActive = selectedCategoryId === category.id;
          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectCategory(category.id)}
              className={`min-h-[44px] shrink-0 whitespace-nowrap border px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${radiusClass}`}
              style={
                isActive
                  ? {
                      backgroundColor: 'var(--primary-color)',
                      color: 'var(--primary-contrast-color)',
                      borderColor: 'var(--primary-color)',
                    }
                  : {
                      backgroundColor: 'var(--surface-color)',
                      color: 'var(--text-color)',
                      borderColor: 'var(--border-color)',
                    }
              }
            >
              {category.name}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
