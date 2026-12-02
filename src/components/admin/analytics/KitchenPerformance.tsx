import { CheckCircle2, Clock, Info } from 'lucide-react';
import type { KitchenPerformanceResult } from '../../../utils/analyticsEngine';
import { KpiCard } from '../dashboard/KpiCard';

export interface KitchenPerformanceProps {
  kitchen: KitchenPerformanceResult | null;
  loading?: boolean;
  compact?: boolean;
  headerAction?: React.ReactNode;
}

export function KitchenPerformance({
  kitchen,
  loading = false,
  compact = false,
  headerAction,
}: KitchenPerformanceProps) {
  const hasTiming = Boolean(kitchen?.hasPrepTimingData);
  const onTimePct = kitchen?.onTimePercent ?? null;
  const latePct =
    onTimePct !== null ? Math.max(0, Math.round((100 - onTimePct) * 10) / 10) : null;

  if (compact) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">Kitchen Performance</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Measured prep timing and completion accuracy
              </p>
            </div>
            {headerAction}
          </div>

          {loading ? (
            <div className="mt-4 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-9 rounded-lg bg-zinc-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3">
                  <p className="text-[11px] text-zinc-500">Avg Actual Prep</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-zinc-900 tabular-nums">
                    {kitchen?.averageActualMinutes !== null && kitchen?.averageActualMinutes !== undefined
                      ? `${kitchen.averageActualMinutes} min`
                      : '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3">
                  <p className="text-[11px] text-zinc-500">On-Time Ready</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-emerald-800 tabular-nums">
                    {onTimePct !== null ? `${onTimePct}%` : '—'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-xs text-zinc-600">
                <span>
                  Marked Ready:{' '}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {kitchen?.ordersMarkedReady ?? 0}
                  </strong>
                </span>
                <span>
                  Completed:{' '}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {kitchen?.ordersCompleted ?? 0}
                  </strong>
                </span>
                <span>
                  Cancelled:{' '}
                  <strong className="font-mono text-zinc-900 tabular-nums">
                    {kitchen?.ordersCancelled ?? 0}
                  </strong>
                </span>
              </div>

              {!hasTiming && (kitchen?.ordersMarkedReady ?? 0) > 0 && (
                <p className="text-[11px] text-zinc-500">
                  Prep timing data available for newer orders only.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Honest notice for legacy orders missing prep timing timestamps */}
      {!loading && (!hasTiming || kitchen?.hasLegacyOrdersWithoutTiming) && (
        <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3.5 text-xs text-zinc-700">
          <Info className="h-4 w-4 shrink-0 text-zinc-500 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            {!hasTiming
              ? 'Data available for newer orders only — prep time averages and on-time delivery metrics require kitchen preparation timestamps recorded when orders transition through Preparing and Ready.'
              : 'Some earlier orders in this range do not include preparation timestamps. Prep duration and variance averages reflect measured orders only.'}
          </p>
        </div>
      )}

      {/* Operational Kitchen KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Avg Actual Prep Time"
          value={
            kitchen?.averageActualMinutes !== null && kitchen?.averageActualMinutes !== undefined
              ? `${kitchen.averageActualMinutes} min`
              : '—'
          }
          sublabel={
            kitchen && kitchen.measuredPrepOrders > 0
              ? `Measured across ${kitchen.measuredPrepOrders} ${
                  kitchen.measuredPrepOrders === 1 ? 'order' : 'orders'
                }`
              : 'Data available for newer orders only'
          }
          tooltip="Average elapsed minutes from preparationStartedAt to readyAt."
          loading={loading}
        />
        <KpiCard
          label="Avg Estimated Prep Time"
          value={
            kitchen?.averageEstimatedMinutes !== null &&
            kitchen?.averageEstimatedMinutes !== undefined
              ? `${kitchen.averageEstimatedMinutes} min`
              : '—'
          }
          sublabel={
            kitchen?.varianceMinutes !== null && kitchen?.varianceMinutes !== undefined
              ? `Variance: ${kitchen.varianceMinutes > 0 ? '+' : ''}${kitchen.varianceMinutes} min`
              : 'No variance baseline yet'
          }
          tooltip="Average kitchen-assigned preparation estimate across measured orders."
          loading={loading}
        />
        <KpiCard
          label="On-Time Ready Rate"
          value={onTimePct !== null ? `${onTimePct}%` : '—'}
          sublabel={
            kitchen && kitchen.onTimeEvaluatedOrders > 0
              ? `${kitchen.onTimeCount} on-time · ${kitchen.lateCount} late`
              : 'Awaiting timed completions'
          }
          tooltip="Percentage of timed orders marked READY on or before estimatedReadyAt."
          loading={loading}
        />
        <KpiCard
          label="Average Delay (Late Orders)"
          value={
            kitchen?.averageDelayMinutes !== null && kitchen?.averageDelayMinutes !== undefined
              ? `${kitchen.averageDelayMinutes} min`
              : '—'
          }
          sublabel={
            kitchen && kitchen.lateCount > 0
              ? `Across ${kitchen.lateCount} late ${kitchen.lateCount === 1 ? 'order' : 'orders'}`
              : kitchen && kitchen.onTimeEvaluatedOrders > 0
              ? 'Zero late orders'
              : 'No late orders recorded'
          }
          tooltip="Average minutes past estimatedReadyAt among orders marked ready late."
          loading={loading}
        />
      </div>

      {/* On-Time vs Late Visual Comparison + Ticket Volume Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">On-Time vs Late Delivery</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Comparison of actual Ready timestamp against kitchen ETA
              </p>
            </div>
            <Clock className="h-4 w-4 text-zinc-400" aria-hidden="true" />
          </div>

          {onTimePct === null ? (
            <p className="text-xs text-zinc-500">
              No orders with both estimated and actual ready timestamps in this range yet.
            </p>
          ) : (
            <>
              <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-zinc-100">
                {onTimePct > 0 && (
                  <div
                    style={{ width: `${onTimePct}%` }}
                    className="bg-emerald-700 transition-all"
                  />
                )}
                {latePct !== null && latePct > 0 && (
                  <div
                    style={{ width: `${latePct}%` }}
                    className="bg-amber-600 transition-all"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-6 text-xs text-zinc-600">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-700" aria-hidden="true" />
                  <span>
                    On-Time:{' '}
                    <strong className="font-mono text-zinc-900 tabular-nums">
                      {kitchen?.onTimeCount ?? 0} ({onTimePct}%)
                    </strong>
                  </span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" aria-hidden="true" />
                  <span>
                    Late:{' '}
                    <strong className="font-mono text-zinc-900 tabular-nums">
                      {kitchen?.lateCount ?? 0} ({latePct ?? 0}%)
                    </strong>
                  </span>
                </span>
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">Kitchen Ticket Throughput</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Operational volume processed by kitchen staff in this range
              </p>
            </div>
            <CheckCircle2 className="h-4 w-4 text-zinc-400" aria-hidden="true" />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3">
              <p className="text-[11px] text-zinc-500">Marked Ready</p>
              <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 tabular-nums">
                {kitchen?.ordersMarkedReady ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3">
              <p className="text-[11px] text-zinc-500">Completed</p>
              <p className="mt-1 font-mono text-xl font-semibold text-emerald-800 tabular-nums">
                {kitchen?.ordersCompleted ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3">
              <p className="text-[11px] text-zinc-500">Cancelled</p>
              <p className="mt-1 font-mono text-xl font-semibold text-rose-700 tabular-nums">
                {kitchen?.ordersCancelled ?? 0}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
