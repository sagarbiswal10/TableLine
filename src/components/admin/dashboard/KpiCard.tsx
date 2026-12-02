import { useState } from 'react';
import { Info } from 'lucide-react';
import type { PeriodComparison } from '../../../utils/analyticsEngine';

export interface KpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  tooltip?: string;
  comparison?: PeriodComparison;
  /** Set true for metrics like Cancelled Orders where a decrease is favorable */
  invertTrend?: boolean;
  loading?: boolean;
}

export function KpiCard({
  label,
  value,
  sublabel,
  tooltip,
  comparison,
  invertTrend = false,
  loading = false,
}: KpiCardProps) {
  const [showTooltip, setShowTooltip] = useState(false);

  if (loading) {
    return (
      <div
        className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break"
        aria-busy="true"
      >
        <div className="h-3.5 w-24 rounded bg-zinc-100 animate-pulse" />
        <div className="mt-3 h-8 w-32 rounded bg-zinc-100 animate-pulse" />
        <div className="mt-2.5 h-3 w-28 rounded bg-zinc-100 animate-pulse" />
      </div>
    );
  }

  let trendColorClass = 'text-zinc-500';
  if (comparison && comparison.direction === 'up') {
    trendColorClass = invertTrend ? 'text-rose-700' : 'text-emerald-700';
  } else if (comparison && comparison.direction === 'down') {
    trendColorClass = invertTrend ? 'text-emerald-700' : 'text-rose-700';
  }

  return (
    <div className="relative rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-zinc-500 truncate">{label}</p>
        {tooltip && (
          <div className="relative shrink-0 no-print">
            <button
              type="button"
              onClick={() => setShowTooltip((prev) => !prev)}
              onMouseEnter={() => setShowTooltip(true)}
              onMouseLeave={() => setShowTooltip(false)}
              onBlur={() => setShowTooltip(false)}
              aria-label={`Metric definition for ${label}`}
              className="inline-flex h-5 w-5 items-center justify-center rounded text-zinc-400 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-emerald-700 cursor-pointer"
            >
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {showTooltip && (
              <div
                role="tooltip"
                className="absolute right-0 top-6 z-30 w-56 rounded-lg border border-zinc-200 bg-zinc-900 px-3 py-2 text-[11px] leading-relaxed text-zinc-100 shadow-lg"
              >
                {tooltip}
              </div>
            )}
          </div>
        )}
      </div>

      <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 tabular-nums truncate">
        {value}
      </p>

      <div className="mt-2 min-h-[18px] text-xs leading-snug">
        {comparison ? (
          comparison.direction === 'none' ? (
            <span className="text-zinc-400">{comparison.formatted}</span>
          ) : (
            <span className="inline-flex flex-wrap items-center gap-1">
              <span className={`font-mono font-semibold tabular-nums ${trendColorClass}`}>
                {comparison.formatted}
              </span>
              <span className="text-zinc-500">{comparison.comparisonLabel}</span>
            </span>
          )
        ) : sublabel ? (
          <span className="text-zinc-500">{sublabel}</span>
        ) : null}
      </div>
    </div>
  );
}
