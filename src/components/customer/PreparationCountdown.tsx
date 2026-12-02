import { Clock, Flame } from 'lucide-react';
import { usePreparationTimer } from '../../hooks/usePreparationTimer';
import { formatReadyAroundTime } from '../../utils/customerMenuUtils';
import type { TimestampLike } from '../../utils/orderLifecycle';

export interface PreparationCountdownProps {
  estimatedReadyAt: TimestampLike;
  preparationTimeMinutes: number | null;
  active: boolean;
  timezone?: string | null;
}

/**
 * Live customer preparation countdown derived strictly from Firestore's estimatedReadyAt
 * and server-aligned time. Hidden automatically once order leaves PREPARING status.
 * Never auto-marks an order READY when the countdown reaches 00:00.
 */
export function PreparationCountdown({
  estimatedReadyAt,
  preparationTimeMinutes,
  active,
  timezone,
}: PreparationCountdownProps) {
  const countdown = usePreparationTimer(estimatedReadyAt, active);

  if (!active || !estimatedReadyAt) {
    return null;
  }

  const readyAroundLabel = formatReadyAroundTime(estimatedReadyAt, timezone);
  const isOverdue = countdown.isExpired;
  const isLowTime = !isOverdue && countdown.urgency === 'warning';

  return (
    <div
      className="rounded-2xl border p-5 sm:p-6 text-center space-y-3"
      style={{
        backgroundColor: isOverdue
          ? '#FFFBEB'
          : isLowTime
            ? 'var(--surface-color)'
            : 'var(--surface-muted-color)',
        borderColor: isOverdue
          ? '#F59E0B'
          : isLowTime
            ? 'var(--accent-color)'
            : 'var(--primary-color)',
      }}
      aria-live="polite"
    >
      <div
        className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
        style={{
          color: isOverdue ? '#B45309' : 'var(--primary-color)',
        }}
      >
        <Flame className="h-4 w-4" aria-hidden="true" />
        <span>{isOverdue ? 'Still Preparing' : 'Preparing Your Order'}</span>
      </div>

      {isOverdue ? (
        <div className="space-y-1.5">
          <p className="font-mono text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-amber-900">
            00:00
          </p>
          <p className="text-sm font-semibold text-amber-950">
            Taking longer than expected
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          <p
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--muted-text-color)' }}
          >
            Estimated Ready In
          </p>
          <p
            className="font-mono text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums"
            style={{ color: 'var(--text-color)' }}
          >
            {countdown.formattedTime}
          </p>
          {readyAroundLabel && (
            <p
              className="text-sm font-medium tabular-nums"
              style={{ color: 'var(--text-color)' }}
            >
              Ready Around {readyAroundLabel}
            </p>
          )}
          {isLowTime && (
            <p
              className="text-xs font-semibold"
              style={{ color: 'var(--accent-color)' }}
            >
              Almost ready
            </p>
          )}
        </div>
      )}

      <p
        className="text-xs leading-relaxed flex items-center justify-center gap-1.5"
        style={{ color: isOverdue ? '#92400E' : 'var(--muted-text-color)' }}
      >
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          {isOverdue
            ? 'Our kitchen is finishing up your dishes.'
            : 'Please wait while our kitchen prepares your food.'}
          {preparationTimeMinutes !== null && !isOverdue
            ? ` (Est. ${preparationTimeMinutes} min)`
            : ''}
        </span>
      </p>
    </div>
  );
}
