import { useMemo, useState } from 'react';
import { Award, Search } from 'lucide-react';
import type {
  CategoryPerformanceRow,
  MenuItemPerformanceRow,
  MenuPerformanceResult,
} from '../../../utils/analyticsEngine';
import { formatPrice } from '../../../utils/currency';
import { ReportTable, type ReportTableColumn } from './ReportTable';

export interface MenuPerformanceProps {
  menu: MenuPerformanceResult | null;
  categories: readonly CategoryPerformanceRow[];
  currency: string;
  loading?: boolean;
  /** Compact mode for Dashboard (shows Top 5 only with optional link) */
  compact?: boolean;
  headerAction?: React.ReactNode;
}

type TopLimit = 5 | 10 | 20;

export function MenuPerformance({
  menu,
  categories,
  currency,
  loading = false,
  compact = false,
  headerAction,
}: MenuPerformanceProps) {
  const [topLimit, setTopLimit] = useState<TopLimit>(compact ? 5 : 10);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const filteredTopItems = useMemo(() => {
    const all = menu?.allItems ?? [];
    const term = searchTerm.trim().toLowerCase();
    return all
      .filter((item) => {
        if (selectedCategory !== 'ALL' && item.categoryName !== selectedCategory) return false;
        if (term && !item.name.toLowerCase().includes(term)) return false;
        return true;
      })
      .slice(0, compact ? 5 : topLimit);
  }, [menu, selectedCategory, searchTerm, compact, topLimit]);

  const categoryNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of categories) set.add(c.categoryName);
    for (const item of menu?.allItems ?? []) set.add(item.categoryName);
    return Array.from(set).sort();
  }, [categories, menu]);

  const columns = useMemo<ReportTableColumn<MenuItemPerformanceRow>[]>(
    () => [
      {
        key: 'name',
        header: 'Item',
        render: (row, idx) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-[11px] text-zinc-400 w-4 shrink-0 tabular-nums">
              {idx + 1}
            </span>
            <div className="min-w-0">
              <p className="font-medium text-zinc-900 truncate">{row.name}</p>
              <p className="text-[11px] text-zinc-500 truncate">{row.categoryName}</p>
            </div>
          </div>
        ),
      },
      {
        key: 'quantitySold',
        header: 'Qty Sold',
        align: 'right',
        render: (row) => (
          <span className="font-semibold text-zinc-900">{row.quantitySold}</span>
        ),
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
      ...(!compact
        ? ([
            {
              key: 'averageSellingPrice',
              header: 'Avg Price',
              align: 'right' as const,
              render: (row: MenuItemPerformanceRow) =>
                formatPrice(row.averageSellingPrice, currency),
            },
          ] as ReportTableColumn<MenuItemPerformanceRow>[])
        : []),
    ],
    [currency, compact]
  );

  const lowColumns = useMemo<ReportTableColumn<MenuItemPerformanceRow>[]>(
    () => [
      {
        key: 'name',
        header: 'Item',
        render: (row) => (
          <div className="min-w-0">
            <p className="font-medium text-zinc-900 truncate">{row.name}</p>
            <p className="text-[11px] text-zinc-500 truncate">{row.categoryName}</p>
          </div>
        ),
      },
      {
        key: 'statusTag',
        header: 'Signal',
        render: (row) => (
          <span className="text-xs font-medium text-amber-800">
            {row.statusTag ?? 'Low Sales'}
          </span>
        ),
      },
      {
        key: 'quantitySold',
        header: 'Qty Sold',
        align: 'right',
        render: (row) => row.quantitySold,
      },
      {
        key: 'revenue',
        header: 'Revenue',
        align: 'right',
        render: (row) => formatPrice(row.revenue, currency),
      },
    ],
    [currency]
  );

  if (compact) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white print-card-avoid-break">
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">Top Selling Items</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Ranked by quantity sold from order snapshots
            </p>
          </div>
          {headerAction}
        </div>
        <ReportTable
          columns={columns}
          rows={filteredTopItems}
          rowKey={(row) => row.menuItemId}
          loading={loading}
          emptyTitle="No item sales recorded yet."
        />
      </div>
    );
  }

  const best = menu?.bestSellingItem ?? null;

  return (
    <div className="space-y-6">
      {/* #1 Best Selling Item Highlight */}
      {best && !loading && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 print-card-avoid-break">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-white text-emerald-700">
                <Award className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                  #1 Best Selling Item
                </p>
                <h3 className="mt-0.5 text-base font-bold text-zinc-900">{best.name}</h3>
                <p className="text-xs text-zinc-600">{best.categoryName}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-[11px] text-zinc-500">Quantity Sold</p>
                <p className="font-mono text-xl font-semibold text-zinc-900 tabular-nums">
                  {best.quantitySold}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Revenue</p>
                <p className="font-mono text-xl font-semibold text-emerald-900 tabular-nums">
                  {formatPrice(best.revenue, currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Avg Selling Price</p>
                <p className="font-mono text-xl font-semibold text-zinc-900 tabular-nums">
                  {formatPrice(best.averageSellingPrice, currency)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Selling Items Table + Controls */}
      <div className="rounded-xl border border-zinc-200 bg-white print-card-avoid-break">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">Top Selling Items</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Revenue calculated from authoritative order item price snapshots (excludes cancelled)
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search item…"
                aria-label="Search menu item performance"
                className="min-h-[34px] w-40 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            {/* Category filter */}
            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="min-h-[34px] rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-800 focus:border-emerald-700 focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              {categoryNames.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {/* Top N toggle */}
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
              {([5, 10, 20] as TopLimit[]).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setTopLimit(n)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    topLimit === n
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  Top {n}
                </button>
              ))}
            </div>
          </div>
        </div>

        <ReportTable
          columns={columns}
          rows={filteredTopItems}
          rowKey={(row) => row.menuItemId}
          loading={loading}
          emptyTitle="No item sales recorded in this period."
          emptyDescription="Items sold in non-cancelled orders will appear here ranked by units sold."
        />
      </div>

      {/* Low Performing Items (Neutral labels: Low Sales / Needs Attention) */}
      <div className="rounded-xl border border-zinc-200 bg-white print-card-avoid-break">
        <div className="border-b border-zinc-200 px-5 py-4">
          <h3 className="text-sm font-semibold text-zinc-900">Low Performing Items</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Published menu items with zero or lowest order volume during this period
          </p>
        </div>

        <ReportTable
          columns={lowColumns}
          rows={menu?.lowPerformingItems ?? []}
          rowKey={(row) => `low-${row.menuItemId}`}
          loading={loading}
          emptyTitle="Not enough sales history to flag low-performing items yet."
          emptyDescription="Once multiple menu items record sales or published items have zero orders, they will be listed here."
        />
      </div>
    </div>
  );
}
