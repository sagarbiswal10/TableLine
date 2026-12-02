import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Printer, RefreshCw } from 'lucide-react';
import type { AnalyticsDateRangeSelection } from '../../../types/models';
import type { ResolvedAnalyticsDateRange } from '../../../utils/analyticsEngine';
import { DateRangeSelector } from './DateRangeSelector';

export interface AnalyticsHeaderProps {
  restaurantName: string;
  selection: AnalyticsDateRangeSelection;
  onSelectionChange: (next: AnalyticsDateRangeSelection) => void;
  range: ResolvedAnalyticsDateRange;
  refreshing?: boolean;
  onRefresh: () => void;
  canExportOrders: boolean;
  canExportSales: boolean;
  canExportMenu: boolean;
  onExportOrders: () => void;
  onExportSales: () => void;
  onExportMenu: () => void;
  onPrint: () => void;
  truncated?: boolean;
}

export function AnalyticsHeader({
  restaurantName,
  selection,
  onSelectionChange,
  range,
  refreshing = false,
  onRefresh,
  canExportOrders,
  canExportSales,
  canExportMenu,
  onExportOrders,
  onExportSales,
  onExportMenu,
  onPrint,
  truncated = false,
}: AnalyticsHeaderProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const hasAnyExport = canExportOrders || canExportSales || canExportMenu;

  useEffect(() => {
    if (!exportOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [exportOpen]);

  return (
    <div className="space-y-4">
      {/* Print-only clean report header */}
      <div className="print-only border-b border-zinc-300 pb-3 mb-4">
        <h1 className="text-xl font-bold text-zinc-900">{restaurantName} — Analytics Report</h1>
        <p className="mt-1 text-xs text-zinc-600">
          Period: {range.label} ({range.startDateKey} to {range.endDateKey}) · Timezone:{' '}
          {range.timeZone} · Printed: {new Date().toLocaleString()}
        </p>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-tight text-zinc-900">
            Analytics & Reports
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            {restaurantName} · {range.startDateKey}
            {range.endDateKey !== range.startDateKey ? ` to ${range.endDateKey}` : ''} ·{' '}
            {range.timeZone}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 min-h-[38px] rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>

          {hasAnyExport && (
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((prev) => !prev)}
                aria-expanded={exportOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 min-h-[38px] rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                <span>Export Report</span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              </button>

              {exportOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 z-30 w-52 rounded-lg border border-zinc-200 bg-white py-1 shadow-lg"
                >
                  {canExportOrders && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setExportOpen(false);
                        onExportOrders();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 cursor-pointer"
                    >
                      Orders Report (CSV)
                    </button>
                  )}
                  {canExportSales && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setExportOpen(false);
                        onExportSales();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 cursor-pointer"
                    >
                      Sales Report (CSV)
                    </button>
                  )}
                  {canExportMenu && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setExportOpen(false);
                        onExportMenu();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 cursor-pointer"
                    >
                      Menu Performance (CSV)
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5 min-h-[38px] rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      <DateRangeSelector
        value={selection}
        onChange={onSelectionChange}
        timeZone={range.timeZone}
      />

      {truncated && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          Showing the latest 1,000 orders in this range to keep queries fast. Narrow the date range for complete historical detail.
        </div>
      )}
    </div>
  );
}
