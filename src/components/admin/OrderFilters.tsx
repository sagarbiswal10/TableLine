import { Calendar, Search, X } from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import type { DatePreset } from '../../utils/orderLifecycle';

export interface OrderFiltersProps {
  search: string;
  onSearchChange: (val: string) => void;
  status: 'ALL' | OrderStatus;
  onStatusChange: (val: 'ALL' | OrderStatus) => void;
  tableNumber: 'ALL' | string;
  onTableNumberChange: (val: 'ALL' | string) => void;
  availableTables: number[];
  datePreset: DatePreset;
  onDatePresetChange: (val: DatePreset) => void;
  customDate: string;
  onCustomDateChange: (val: string) => void;
  includeAllDateOption?: boolean;
}

export function OrderFilters({
  search,
  onSearchChange,
  status,
  onStatusChange,
  tableNumber,
  onTableNumberChange,
  availableTables,
  datePreset,
  onDatePresetChange,
  customDate,
  onCustomDateChange,
  includeAllDateOption = false,
}: OrderFiltersProps) {
  const hasActiveFilter =
    Boolean(search.trim()) ||
    status !== 'ALL' ||
    tableNumber !== 'ALL' ||
    (datePreset !== 'today' && !includeAllDateOption);

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        {/* Search Input */}
        <div className="relative lg:col-span-4">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search order #, customer, phone, table…"
            aria-label="Search orders"
            className="min-h-[42px] w-full rounded-lg border border-zinc-200 bg-zinc-50/70 pl-9 pr-8 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:bg-white focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Status Filter */}
        <div className="lg:col-span-2">
          <select
            value={status}
            onChange={(e) => onStatusChange(e.target.value as 'ALL' | OrderStatus)}
            aria-label="Filter by order status"
            className="min-h-[42px] w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 focus:border-emerald-700 focus:outline-none"
          >
            <option value="ALL">All statuses</option>
            <option value={OrderStatus.PENDING}>Pending</option>
            <option value={OrderStatus.CONFIRMED}>Confirmed</option>
            <option value={OrderStatus.PREPARING}>Preparing</option>
            <option value={OrderStatus.READY}>Ready</option>
            <option value={OrderStatus.COMPLETED}>Completed</option>
            <option value={OrderStatus.CANCELLED}>Cancelled</option>
          </select>
        </div>

        {/* Table Filter */}
        <div className="lg:col-span-2">
          <select
            value={tableNumber}
            onChange={(e) => onTableNumberChange(e.target.value)}
            aria-label="Filter by table"
            className="min-h-[42px] w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 focus:border-emerald-700 focus:outline-none"
          >
            <option value="ALL">All tables</option>
            {availableTables.map((num) => (
              <option key={num} value={String(num)}>
                Table {num}
              </option>
            ))}
            <option value="NO_TABLE">No table</option>
          </select>
        </div>

        {/* Date Filter */}
        <div className="lg:col-span-4 flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 flex-1 min-w-[200px]">
            {(
              [
                ...(includeAllDateOption ? [{ id: 'all', label: 'All' }] : []),
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'custom', label: 'Custom' },
              ] as Array<{ id: DatePreset; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onDatePresetChange(opt.id)}
                className={[
                  'flex-1 min-h-[36px] rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                  datePreset === opt.id
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {datePreset === 'custom' && (
            <div className="relative flex-1 min-w-[140px]">
              <Calendar
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="date"
                value={customDate}
                onChange={(e) => onCustomDateChange(e.target.value)}
                aria-label="Custom order date"
                className="min-h-[40px] w-full rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 py-1.5 text-xs font-medium text-zinc-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {hasActiveFilter && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onStatusChange('ALL');
              onTableNumberChange('ALL');
              onDatePresetChange(includeAllDateOption ? 'all' : 'today');
            }}
            className="text-xs font-medium text-emerald-700 hover:text-emerald-800 underline underline-offset-2 cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      )}
    </div>
  );
}
