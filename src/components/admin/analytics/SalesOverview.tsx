import type { DashboardAnalyticsSummary } from '../../../services/analyticsService';
import type { ChartGranularity } from '../../../utils/analyticsEngine';
import { formatPrice } from '../../../utils/currency';
import { KpiCard } from '../dashboard/KpiCard';
import { OrdersChart } from '../dashboard/OrdersChart';
import { SalesChart } from '../dashboard/SalesChart';

export interface SalesOverviewProps {
  summary: DashboardAnalyticsSummary | null;
  currency: string;
  granularity: ChartGranularity;
  loading?: boolean;
}

export function SalesOverview({
  summary,
  currency,
  granularity,
  loading = false,
}: SalesOverviewProps) {
  const sales = summary?.sales;
  const cmp = summary?.comparisons;

  return (
    <div className="space-y-6">
      {/* Primary Financial KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Completed Revenue"
          value={sales ? formatPrice(sales.completedRevenue, currency) : formatPrice(0, currency)}
          tooltip="Sum of order totals for COMPLETED orders only. Excludes cancelled and in-progress orders."
          comparison={cmp?.completedRevenue}
          loading={loading}
        />
        <KpiCard
          label="Gross Order Value"
          value={sales ? formatPrice(sales.grossOrderValue, currency) : formatPrice(0, currency)}
          tooltip="Combined value of all orders created in this range across every status."
          sublabel={sales ? `${sales.totalOrders} total orders` : undefined}
          loading={loading}
        />
        <KpiCard
          label="Average Order Value"
          value={sales ? formatPrice(sales.averageOrderValue, currency) : formatPrice(0, currency)}
          tooltip="Completed Revenue divided by Completed Orders. Excludes cancelled orders."
          comparison={cmp?.averageOrderValue}
          loading={loading}
        />
        <KpiCard
          label="Cancelled Order Value"
          value={sales ? formatPrice(sales.cancelledValue, currency) : formatPrice(0, currency)}
          tooltip="Total value of orders marked CANCELLED in this range."
          sublabel={sales ? `${sales.cancelledOrders} cancelled orders` : undefined}
          loading={loading}
        />
      </div>

      {/* Revenue Components Breakdown */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
        <h3 className="text-sm font-semibold text-zinc-900">
          Completed Revenue Breakdown
        </h3>
        <p className="mt-0.5 text-xs text-zinc-500">
          Authoritative subtotal, tax, and service charge captured from completed order snapshots
        </p>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5">
            <p className="text-xs text-zinc-500">Subtotal</p>
            <p className="mt-1 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
              {loading
                ? '—'
                : formatPrice(sales?.completedSubtotal ?? 0, currency)}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5">
            <p className="text-xs text-zinc-500">Tax Collected</p>
            <p className="mt-1 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
              {loading ? '—' : formatPrice(sales?.completedTax ?? 0, currency)}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5">
            <p className="text-xs text-zinc-500">Service Charge</p>
            <p className="mt-1 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
              {loading
                ? '—'
                : formatPrice(sales?.completedServiceCharge ?? 0, currency)}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5">
            <p className="text-xs text-zinc-500">In-Progress Value</p>
            <p className="mt-1 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
              {loading ? '—' : formatPrice(sales?.inProgressValue ?? 0, currency)}
            </p>
          </div>
        </div>
      </div>

      {/* Sales Trend & Order Trend Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SalesChart
          buckets={summary?.timeSeries ?? []}
          currency={currency}
          granularity={granularity}
          loading={loading}
        />
        <OrdersChart
          buckets={summary?.timeSeries ?? []}
          granularity={granularity}
          loading={loading}
        />
      </div>
    </div>
  );
}
