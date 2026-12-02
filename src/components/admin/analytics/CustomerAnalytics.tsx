import { ShieldCheck } from 'lucide-react';
import type { CustomerAnalyticsResult } from '../../../utils/analyticsEngine';
import { formatPrice } from '../../../utils/currency';
import { KpiCard } from '../dashboard/KpiCard';

export interface CustomerAnalyticsProps {
  customers: CustomerAnalyticsResult | null;
  currency: string;
  loading?: boolean;
}

export function CustomerAnalytics({
  customers,
  currency,
  loading = false,
}: CustomerAnalyticsProps) {
  const total = customers?.totalCustomers ?? 0;
  const repeat = customers?.repeatCustomers ?? 0;
  const newCount = customers?.newCustomers ?? 0;
  const repeatPct = customers?.repeatRatePercent ?? 0;
  const newPct = total > 0 ? Math.max(0, Math.round((100 - repeatPct) * 10) / 10) : 0;

  return (
    <div className="space-y-6">
      {/* Aggregated Privacy-Safe KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label="Total Customers"
          value={String(total)}
          sublabel="Unique guests in range"
          tooltip="Deduplicated by normalized customer phone number; anonymous orders counted individually."
          loading={loading}
        />
        <KpiCard
          label="Repeat Customers"
          value={String(repeat)}
          sublabel={total > 0 ? `${repeatPct}% of customers` : 'No repeat guests yet'}
          tooltip={customers?.repeatDefinition}
          loading={loading}
        />
        <KpiCard
          label="New Customers"
          value={String(newCount)}
          sublabel={total > 0 ? `${newPct}% of customers` : 'Single-order guests'}
          loading={loading}
        />
        <KpiCard
          label="Avg Orders / Customer"
          value={customers ? String(customers.averageOrdersPerCustomer) : '0'}
          sublabel="Non-cancelled orders"
          loading={loading}
        />
        <KpiCard
          label="Avg Customer Order Value"
          value={formatPrice(customers?.averageCustomerOrderValue ?? 0, currency)}
          sublabel="Completed orders only"
          loading={loading}
        />
      </div>

      {/* Repeat vs New Split Bar */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">
            Repeat vs New Customer Distribution
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            {customers?.repeatDefinition ??
              'Repeat customers are unique normalized phone numbers with 2 or more non-cancelled orders in the selected date range.'}
          </p>
        </div>

        {total === 0 ? (
          <p className="text-xs text-zinc-500">No customer order data recorded in this period.</p>
        ) : (
          <>
            <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-zinc-100">
              {repeatPct > 0 && (
                <div
                  style={{ width: `${repeatPct}%` }}
                  className="bg-emerald-700 transition-all"
                  title={`Repeat: ${repeatPct}%`}
                />
              )}
              {newPct > 0 && (
                <div
                  style={{ width: `${newPct}%` }}
                  className="bg-zinc-900 transition-all"
                  title={`New: ${newPct}%`}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-600">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-700" aria-hidden="true" />
                <span>
                  Repeat Customers:{' '}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {repeat} ({repeatPct}%)
                  </strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-zinc-900" aria-hidden="true" />
                <span>
                  Single-Order / New:{' '}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {newCount} ({newPct}%)
                  </strong>
                </span>
              </span>
              <span className="text-zinc-500 font-mono tabular-nums">
                {customers?.identifiedValidOrders ?? 0} phone-identified ·{' '}
                {customers?.anonymousValidOrders ?? 0} anonymous orders
              </span>
            </div>
          </>
        )}
      </div>

      {/* Explicit Privacy Assurance Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3.5 text-xs text-zinc-600">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-zinc-900">Privacy-first aggregation:</strong>{' '}
          Customer analytics are computed strictly as aggregated counts and averages. Individual guest phone numbers and raw contact directories are never exposed in analytics views.
        </p>
      </div>
    </div>
  );
}
