import { useMemo } from 'react';
import type { CategoryPerformanceRow } from '../../../utils/analyticsEngine';
import { formatPrice } from '../../../utils/currency';
import { ReportTable, type ReportTableColumn } from './ReportTable';

export interface CategoryPerformanceProps {
  categories: readonly CategoryPerformanceRow[];
  currency: string;
  loading?: boolean;
  compact?: boolean;
  headerAction?: React.ReactNode;
}

export function CategoryPerformance({
  categories,
  currency,
  loading = false,
  compact = false,
  headerAction,
}: CategoryPerformanceProps) {
  const displayRows = compact ? categories.slice(0, 6) : categories;
  const maxRevenue = Math.max(...displayRows.map((c) => c.revenue), 0);

  const columns = useMemo<ReportTableColumn<CategoryPerformanceRow>[]>(
    () => [
      {
        key: 'categoryName',
        header: 'Category',
        render: (row) => <span className="font-medium text-zinc-900">{row.categoryName}</span>,
      },
      {
        key: 'quantitySold',
        header: 'Items Sold',
        align: 'right',
        render: (row) => row.quantitySold,
      },
      {
        key: 'orderCount',
        header: 'Orders',
        align: 'right',
        render: (row) => row.orderCount,
      },
      {
        key: 'revenue',
        header: 'Revenue',
        align: 'right',
        render: (row) => (
          <span className="font-semibold text-zinc-900">
            {formatPrice(row.revenue, currency)}
          </span>
        ),
      },
      {
        key: 'revenuePercent',
        header: 'Share',
        align: 'right',
        render: (row) => <span className="text-zinc-600">{row.revenuePercent}%</span>,
      },
    ],
    [currency]
  );

  return (
    <div className="space-y-6">
      {/* Revenue by Category Horizontal Bar Chart */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">Category Performance</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Revenue share by menu category (excludes cancelled orders)
            </p>
          </div>
          {headerAction}
        </div>

        {loading ? (
          <div className="mt-4 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="h-3 w-36 rounded bg-zinc-100 animate-pulse" />
                <div className="h-2.5 w-full rounded bg-zinc-100 animate-pulse" />
              </div>
            ))}
          </div>
        ) : displayRows.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 px-4 py-8 text-center">
            <p className="text-xs text-zinc-500">No category sales recorded in this period.</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            {displayRows.map((cat) => {
              const barPct = maxRevenue > 0 ? Math.max(2, (cat.revenue / maxRevenue) * 100) : 0;
              return (
                <div key={cat.categoryId} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-zinc-800 truncate">{cat.categoryName}</span>
                    <span className="font-mono text-zinc-700 tabular-nums whitespace-nowrap shrink-0">
                      {formatPrice(cat.revenue, currency)}{' '}
                      <span className="text-zinc-400">({cat.revenuePercent}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      style={{ width: `${barPct}%` }}
                      className="h-full rounded-full bg-emerald-700 transition-all"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full Category Breakdown Table (shown on Analytics page) */}
      {!compact && (
        <div className="rounded-xl border border-zinc-200 bg-white print-card-avoid-break">
          <div className="border-b border-zinc-200 px-5 py-4">
            <h3 className="text-sm font-semibold text-zinc-900">Category Breakdown Table</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Total items sold, orders containing each category, and revenue contribution
            </p>
          </div>
          <ReportTable
            columns={columns}
            rows={categories}
            rowKey={(row) => row.categoryId}
            loading={loading}
            emptyTitle="No category performance data yet."
          />
        </div>
      )}
    </div>
  );
}
