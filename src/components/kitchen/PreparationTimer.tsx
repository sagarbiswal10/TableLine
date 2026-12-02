import { AlertTriangle, Clock } from 'lucide-react';
import { usePreparationTimer } from '../../hooks/usePreparationTimer';
import type { TimestampLike } from '../../utils/orderLifecycle';

export interface PreparationTimerProps {
  estimatedReadyAt: TimestampLike;
  preparationTimeMinutes?: number | null;
  enabled?: boolean;
}

/**
 * High-visibility Kitchen Display countdown component.
 * Never relies only on color: displays explicit status text ("Almost ready", "Preparation time reached").
 */
export function PreparationTimer({
  estimatedReadyAt,
  preparationTimeMinutes,
  enabled = true,
}: PreparationTimerProps) {
  const countdown = usePreparationTimer(estimatedReadyAt, enabled);

  if (!enabled) return null;

  const containerClass = countdown.isExpired
    ? 'border-red-500/70 bg-red-950/70 text-red-100'
    : countdown.urgency === 'urgent'
    ? 'border-red-500/60 bg-red-950/50 text-red-100'
    : countdown.urgency === 'warning'
    ? 'border-amber-400/60 bg-amber-950/50 text-amber-100'
    : 'border-sky-500/40 bg-sky-950/40 text-sky-100';

  const labelColor = countdown.isExpired
    ? 'text-red-300'
    : countdown.urgency === 'urgent'
    ? 'text-red-300'
    : countdown.urgency === 'warning'
    ? 'text-amber-300'
    : 'text-sky-300';

  return (
    <div
      className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 ${containerClass}`}
      aria-live="polite"
    >
      <div className="min-w-0">
        <p className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${labelColor}`}>
          {countdown.isExpired || countdown.urgency === 'urgent' ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>
            {countdown.isExpired
              ? 'Preparation time reached'
              : countdown.urgency === 'urgent' || countdown.urgency === 'warning'
              ? 'Almost ready'
              : 'Preparing'}
          </span>
        </p>
        <p className="mt-0.5 text-xs text-zinc-300">
          {countdown.isExpired
            ? 'Confirm manually when dish is plated'
            : preparationTimeMinutes
            ? `Target: ${preparationTimeMinutes} min`
            : 'Live kitchen countdown'}
        </p>
      </div>

      <div className="text-right shrink-0">
        <p className="font-mono text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums leading-none">
          {countdown.formattedTime}
        </p>
        {!countdown.isExpired && (
          <p className="mt-1 text-[11px] font-medium text-zinc-300">remaining</p>
        )}
      </div>
    </div>
  );
}
