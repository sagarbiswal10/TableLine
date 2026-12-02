import { ArrowUpDown, Search, X } from 'lucide-react';
import type { ButtonStyle } from '../../types/models';
import type { MenuSortOption } from '../../utils/customerMenuUtils';
import { getButtonRadiusClass } from '../../utils/themeUtils';

export interface MenuSearchProps {
  query: string;
  onChange: (value: string) => void;
  matchCount: number;
  buttonStyle: ButtonStyle;
  sortBy?: MenuSortOption;
  onSortChange?: (sort: MenuSortOption) => void;
  showSortControl?: boolean;
}

export function MenuSearch({
  query,
  onChange,
  matchCount,
  buttonStyle,
  sortBy = 'default',
  onSortChange,
  showSortControl = false,
}: MenuSearchProps) {
  const hasQuery = query.trim().length > 0;
  const radiusClass = getButtonRadiusClass(buttonStyle);

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--muted-text-color)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Search dishes..."
            aria-label="Search dishes"
            className={`w-full min-h-[44px] border pl-10 pr-10 py-2.5 text-sm transition-colors focus:outline-none ${radiusClass}`}
            style={{
              backgroundColor: 'var(--surface-color)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-color)',
            }}
          />
          {hasQuery && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="Clear Search"
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md transition-opacity hover:opacity-75 cursor-pointer"
              style={{ color: 'var(--muted-text-color)' }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {showSortControl && onSortChange && (
          <div className="relative shrink-0">
            <ArrowUpDown
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: 'var(--muted-text-color)' }}
              aria-hidden="true"
            />
            <select
              aria-label="Sort dishes"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as MenuSortOption)}
              className={`min-h-[44px] w-full sm:w-auto appearance-none border pl-8 pr-7 py-2 text-xs font-medium transition-colors focus:outline-none cursor-pointer ${radiusClass}`}
              style={{
                backgroundColor: 'var(--surface-color)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-color)',
              }}
            >
              <option value="default">Menu order</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        )}
      </div>

      {hasQuery && (
        <div className="flex items-center justify-between gap-3 text-xs">
          <p className="tabular-nums" style={{ color: 'var(--muted-text-color)' }}>
            {matchCount === 0
              ? 'No dishes found.'
              : `${matchCount} ${matchCount === 1 ? 'dish' : 'dishes'} found`}
          </p>
          <button
            type="button"
            onClick={() => onChange('')}
            className="font-medium underline underline-offset-2 cursor-pointer"
            style={{ color: 'var(--primary-color)' }}
          >
            Clear Search
          </button>
        </div>
      )}
    </div>
  );
}
