import { useMemo } from 'react';
import { QrCode } from 'lucide-react';
import type {
  TablePerformanceResult,
  TablePerformanceRow,
} from '../../../utils/analyticsEngine';
import { formatPrice } from '../../../utils/currency';
import { ReportTable, type ReportTableColumn } from './ReportTable';

export interface TablePerformanceProps {
  tablePerformance: TablePerformanceResult | null;
  currency: string;
  loading?: boolean;
}

export function TablePerformance({
  tablePerformance,
  currency,
  loading = false,
}: TablePerformanceProps) {
  const columns = useMemo<ReportTableColumn<TablePerformanceRow>[]>(
    () => [
      {
        key: 'tableLabel',
        header: 'Table',
        render: (row) => <span className="font-medium text-zinc-900">{row.tableLabel}</span>,
      },
      {
        key: 'orders',
        header: 'Orders',
        align: 'right',
        render: (row) => row.orders,
      },
      {
        key: 'completedOrders',
        header: 'Completed',
        align: 'right',
        render: (row) => row.completedOrders,
      },
      {
        key: 'revenue',
        header: 'Completed Revenue',
        align: 'right',
        render: (row) => (
          <span className="font-semibold text-zinc-900">
            {formatPrice(row.revenue, currency)}
          </span>
        ),
      },
      {
        key: 'averageOrderValue',
        header: 'Avg Order Value',
        align: 'right',
        render: (row) => formatPrice(row.averageOrderValue, currency),
      },
    ],
    [currency]
  );

  const topTable = tablePerformance?.topTable ?? null;

  return (
    <div className="space-y-6">
      {topTable && !loading && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700">
                <QrCode className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Top Table by Revenue
                </p>
                <h3 className="mt-0.5 text-base font-bold text-zinc-900">
                  {topTable.tableLabel}
                </h3>
                <p className="text-xs text-zinc-500">
                  Highest completed order revenue recorded for a table in this period
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-[11px] text-zinc-500">Orders</p>
                <p className="font-mono text-xl font-semibold text-zinc-900 tabular-nums">
                  {topTable.orders}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Revenue</p>
                <p className="font-mono text-xl font-semibold text-emerald-800 tabular-nums">
                  {formatPrice(topTable.revenue, currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Avg Order Value</p>
                <p className="font-mono text-xl font-semibold text-zinc-900 tabular-nums">
                  {formatPrice(topTable.averageOrderValue, currency)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-zinc-200 bg-white print-card-avoid-break">
        <div className="border-b border-zinc-200 px-5 py-4">
          <h3 className="text-sm font-semibold text-zinc-900">Table Performance</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Order count and completed revenue grouped by table number (excludes cancelled orders)
          </p>
        </div>
        <ReportTable
          columns={columns}
          rows={tablePerformance?.tables ?? []}
          rowKey={(row) => row.tableKey}
          loading={loading}
          emptyTitle="No table activity recorded yet."
          emptyDescription="Dine-in QR table orders and counter orders will appear here."
        />
      </div>
    </div>
  );
}
