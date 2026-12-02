import { useMemo, useState } from 'react';
import { OrderStatus } from '../../../constants/roles';
import type { Order } from '../../../types/models';
import type { OrderStatusBreakdown } from '../../../utils/analyticsEngine';
import { formatPrice } from '../../../utils/currency';
import { toEpochMs } from '../../../utils/orderLifecycle';
import { OrderStatusBadge } from '../OrderStatusBadge';
import { ReportTable, type ReportTableColumn } from './ReportTable';

function formatOrderAge(epochMs: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - epochMs) / 60_000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(epochMs).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export interface OrderAnalyticsProps {
  breakdown: OrderStatusBreakdown | null;
  orders: readonly Order[];
  currency: string;
  loading?: boolean;
  canViewTotals?: boolean;
}

const STATUS_ITEMS: { status: OrderStatus; label: string }[] = [
  { status: OrderStatus.PENDING, label: 'Pending' },
  { status: OrderStatus.CONFIRMED, label: 'Confirmed' },
  { status: OrderStatus.PREPARING, label: 'Preparing' },
  { status: OrderStatus.READY, label: 'Ready' },
  { status: OrderStatus.COMPLETED, label: 'Completed' },
  { status: OrderStatus.CANCELLED, label: 'Cancelled' },
];

export function OrderAnalytics({
  breakdown,
  orders,
  currency,
  loading = false,
  canViewTotals = true,
}: OrderAnalyticsProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');

  const filteredOrders = useMemo(() => {
    const list =
      statusFilter === 'ALL' ? orders : orders.filter((o) => o.status === statusFilter);
    return list.slice(0, 50);
  }, [orders, statusFilter]);

  const columns = useMemo<ReportTableColumn<Order>[]>(() => {
    const base: ReportTableColumn<Order>[] = [
      {
        key: 'orderNumber',
        header: 'Order',
        render: (o) => (
          <span className="font-mono font-semibold text-zinc-900">#{o.orderNumber}</span>
        ),
      },
      {
        key: 'table',
        header: 'Table',
        render: (o) =>
          typeof o.tableNumber === 'number' ? `Table ${o.tableNumber}` : 'Counter',
      },
      {
        key: 'items',
        header: 'Items',
        render: (o) => {
          const qty = (o.items || []).reduce((acc, i) => acc + (i.quantity || 0), 0);
          return `${qty} ${qty === 1 ? 'item' : 'items'}`;
        },
      },
      {
        key: 'status',
        header: 'Status',
        render: (o) => <OrderStatusBadge status={o.status} />,
      },
      {
        key: 'createdAt',
        header: 'Placed',
        render: (o) => {
          const ms = toEpochMs(o.createdAt);
          return ms !== null ? formatOrderAge(ms) : '—';
        },
      },
    ];

    if (canViewTotals) {
      base.push({
        key: 'total',
        header: 'Total',
        align: 'right',
        render: (o) => (
          <span className="font-semibold text-zinc-900">{formatPrice(o.total, currency)}</span>
        ),
      });
    }

    return base;
  }, [canViewTotals, currency]);

  const total = breakdown?.total ?? 0;

  return (
    <div className="space-y-6">
      {/* Status Counts Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {STATUS_ITEMS.map((item) => {
          const count = breakdown?.counts[item.status] ?? 0;
          const active = statusFilter === item.status;
          return (
            <button
              key={item.status}
              type="button"
              onClick={() => setStatusFilter(active ? 'ALL' : item.status)}
              className={[
                'rounded-xl border p-4 text-left transition-colors cursor-pointer print-card-avoid-break',
                active
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : 'border-zinc-200 bg-white text-zinc-900 hover:border-zinc-300',
              ].join(' ')}
            >
              <p className={`text-xs font-medium ${active ? 'text-zinc-300' : 'text-zinc-500'}`}>
                {item.label}
              </p>
              {loading ? (
                <div className="mt-2 h-7 w-10 rounded bg-zinc-100 animate-pulse" />
              ) : (
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">{count}</p>
              )}
            </button>
          );
        })}
      </div>

      {/* Distribution Visual Bar (Completed vs Cancelled vs Active) */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">Order Completion Distribution</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Completed vs cancelled vs active orders in selected period
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-zinc-700 tabular-nums">
            {total} total {total === 1 ? 'order' : 'orders'}
          </span>
        </div>

        {total === 0 ? (
          <p className="mt-4 text-xs text-zinc-500">No order data yet.</p>
        ) : (
          <>
            <div className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-zinc-100">
              {(breakdown?.completedPercent ?? 0) > 0 && (
                <div
                  style={{ width: `${breakdown!.completedPercent}%` }}
                  className="bg-emerald-700 transition-all"
                  title={`Completed: ${breakdown!.completedPercent}%`}
                />
              )}
              {(breakdown?.otherPercent ?? 0) > 0 && (
                <div
                  style={{ width: `${breakdown!.otherPercent}%` }}
                  className="bg-zinc-400 transition-all"
                  title={`Active / In Progress: ${breakdown!.otherPercent}%`}
                />
              )}
              {(breakdown?.cancelledPercent ?? 0) > 0 && (
                <div
                  style={{ width: `${breakdown!.cancelledPercent}%` }}
                  className="bg-rose-600 transition-all"
                  title={`Cancelled: ${breakdown!.cancelledPercent}%`}
                />
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-600">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-700" aria-hidden="true" />
                <span>
                  Completed:{' '}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {breakdown?.completedCount ?? 0} ({breakdown?.completedPercent ?? 0}%)
                  </strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-zinc-400" aria-hidden="true" />
                <span>
                  Active:{' '}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {breakdown?.otherActiveCount ?? 0} ({breakdown?.otherPercent ?? 0}%)
                  </strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-rose-600" aria-hidden="true" />
                <span>
                  Cancelled:{' '}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {breakdown?.cancelledCount ?? 0} ({breakdown?.cancelledPercent ?? 0}%)
                  </strong>
                </span>
              </span>
            </div>
          </>
        )}
      </div>

      {/* Filtered Order Log */}
      <div className="rounded-xl border border-zinc-200 bg-white print-card-avoid-break">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              {statusFilter === 'ALL' ? 'Period Orders' : `${statusFilter} Orders`}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Showing up to 50 most recent orders matching the filter
            </p>
          </div>
          {statusFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer no-print"
            >
              Clear status filter
            </button>
          )}
        </div>

        <ReportTable
          columns={columns}
          rows={filteredOrders}
          rowKey={(o) => o.id}
          loading={loading}
          emptyTitle="No matching orders."
          emptyDescription="Try clearing the status filter or expanding the selected date range."
        />
      </div>
    </div>
  );
}
