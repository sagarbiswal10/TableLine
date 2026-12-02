import {
  BellRing,
  Check,
  CheckCheck,
  CheckCircle2,
  Flame,
  ReceiptText,
  XCircle,
} from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import type { PublicOrderTimelineEntry } from '../../types/models';
import { formatOrderClockTime } from '../../utils/orderLifecycle';

export interface OrderStatusTimelineProps {
  status: OrderStatus;
  timeline?: PublicOrderTimelineEntry[];
}

const TIMELINE_STEPS = [
  {
    status: OrderStatus.PENDING,
    label: 'Order Received',
    icon: ReceiptText,
  },
  {
    status: OrderStatus.CONFIRMED,
    label: 'Order Accepted',
    icon: CheckCircle2,
  },
  {
    status: OrderStatus.PREPARING,
    label: 'Preparing',
    icon: Flame,
  },
  {
    status: OrderStatus.READY,
    label: 'Ready',
    icon: BellRing,
  },
  {
    status: OrderStatus.COMPLETED,
    label: 'Completed',
    icon: CheckCheck,
  },
] as const;

const STEP_INDEX: Record<OrderStatus, number> = {
  [OrderStatus.PENDING]: 0,
  [OrderStatus.CONFIRMED]: 1,
  [OrderStatus.PREPARING]: 2,
  [OrderStatus.READY]: 3,
  [OrderStatus.COMPLETED]: 4,
  [OrderStatus.CANCELLED]: -1,
};

export function OrderStatusTimeline({ status, timeline }: OrderStatusTimelineProps) {
  const timeByStatus = new Map<OrderStatus, string>();
  if (Array.isArray(timeline)) {
    for (const entry of timeline) {
      if (entry.status && entry.timestamp) {
        timeByStatus.set(entry.status, entry.timestamp);
      }
    }
  }

  if (status === OrderStatus.CANCELLED) {
    const cancelledAt = timeByStatus.get(OrderStatus.CANCELLED);
    return (
      <div
        className="rounded-xl border border-red-200 bg-red-50/90 px-4 py-3.5 text-red-900"
        role="status"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
            <XCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold">Order Cancelled</p>
            <p className="text-xs text-red-800">
              {cancelledAt
                ? `Updated at ${formatOrderClockTime(cancelledAt)}`
                : 'This order is no longer active.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeIdx = STEP_INDEX[status] ?? 0;

  return (
    <div aria-label="Order progress" className="space-y-3">
      <p
        className="text-[11px] font-semibold uppercase tracking-wider"
        style={{ color: 'var(--muted-text-color)' }}
      >
        Order Progress
      </p>

      <ol className="relative space-y-0">
        {TIMELINE_STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isCompleted = idx < activeIdx || status === OrderStatus.COMPLETED;
          const isCurrent = idx === activeIdx && status !== OrderStatus.COMPLETED;
          const isLast = idx === TIMELINE_STEPS.length - 1;
          const ts = timeByStatus.get(step.status);

          return (
            <li key={step.status} className="relative flex items-start gap-3.5 pb-5 last:pb-0">
              {/* Vertical connector line */}
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="absolute left-[15px] top-8 bottom-0 w-0.5 transition-colors"
                  style={{
                    backgroundColor: isCompleted
                      ? 'var(--primary-color)'
                      : 'var(--border-color)',
                  }}
                />
              )}

              {/* Step Node */}
              <span
                className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all"
                style={
                  isCompleted
                    ? {
                        backgroundColor: 'var(--primary-color)',
                        borderColor: 'var(--primary-color)',
                        color: 'var(--primary-contrast-color)',
                      }
                    : isCurrent
                    ? {
                        backgroundColor: 'var(--surface-color)',
                        borderColor: 'var(--primary-color)',
                        borderWidth: '2px',
                        color: 'var(--primary-color)',
                      }
                    : {
                        backgroundColor: 'var(--surface-muted-color)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--muted-text-color)',
                      }
                }
              >
                {isCompleted ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Icon className="h-4 w-4" aria-hidden="true" />
                )}
              </span>

              {/* Step Label & Timestamp */}
              <div className="flex min-w-0 flex-1 items-center justify-between gap-2 pt-1">
                <div className="min-w-0">
                  <p
                    className={[
                      'text-sm leading-snug',
                      isCurrent || isCompleted ? 'font-bold' : 'font-medium',
                    ].join(' ')}
                    style={{
                      color:
                        isCurrent || isCompleted
                          ? 'var(--text-color)'
                          : 'var(--muted-text-color)',
                    }}
                  >
                    {step.label}
                  </p>
                  {isCurrent && (
                    <p
                      className="text-xs font-medium mt-0.5"
                      style={{ color: 'var(--primary-color)' }}
                    >
                      In progress
                    </p>
                  )}
                </div>

                {ts && (isCompleted || isCurrent) && (
                  <span
                    className="shrink-0 font-mono text-xs tabular-nums"
                    style={{ color: 'var(--muted-text-color)' }}
                  >
                    {formatOrderClockTime(ts)}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
