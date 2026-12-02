import { Check, CheckCheck, Clock, Flame, MapPin, User, X } from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import { usePreparationTimer } from '../../hooks/usePreparationTimer';
import type { Order } from '../../types/models';
import { formatPrice } from '../../utils/currency';
import { formatRelativeOrderTime } from '../../utils/orderLifecycle';
import { Button } from '../ui';
import { OrderStatusBadge } from './OrderStatusBadge';

export interface OrderCardProps {
  order: Order;
  busy?: boolean;
  onSelect: (order: Order) => void;
  onAccept: (order: Order) => void;
  onReject: (order: Order) => void;
  onStartPreparing: (order: Order) => void;
  onAdjustTime: (order: Order) => void;
  onMarkReady: (order: Order) => void;
  onComplete: (order: Order) => void;
}

export function OrderCard({
  order,
  busy = false,
  onSelect,
  onAccept,
  onReject,
  onStartPreparing,
  onAdjustTime,
  onMarkReady,
  onComplete,
}: OrderCardProps) {
  const isPreparing = order.status === OrderStatus.PREPARING;
  const countdown = usePreparationTimer(order.estimatedReadyAt, isPreparing);
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const currency = order.currency || 'INR';

  const timerToneClass = countdown.isExpired
    ? 'border-red-300 bg-red-50 text-red-800'
    : countdown.urgency === 'urgent'
    ? 'border-red-300 bg-red-50 text-red-700'
    : countdown.urgency === 'warning'
    ? 'border-amber-300 bg-amber-50 text-amber-800'
    : 'border-orange-200 bg-orange-50 text-orange-900';

  return (
    <article
      className={[
        'rounded-xl border bg-white p-4 shadow-2xs transition-colors',
        order.status === OrderStatus.PENDING
          ? 'border-amber-300/90 ring-1 ring-amber-200/60'
          : 'border-zinc-200 hover:border-zinc-300',
      ].join(' ')}
    >
      {/* Clickable Card Body to Open Order Detail Drawer */}
      <button
        type="button"
        onClick={() => onSelect(order)}
        className="w-full text-left space-y-3 cursor-pointer focus:outline-none"
        aria-label={`View details for Order ${order.orderNumber}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-base font-bold tracking-tight text-zinc-900">
              {order.orderNumber}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-600">
              <span className="inline-flex items-center gap-1 font-semibold text-zinc-800">
                <MapPin className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                {order.tableNumber !== null ? `Table ${order.tableNumber}` : 'Dine-In'}
              </span>
              <span aria-hidden="true" className="text-zinc-300">
                ·
              </span>
              <span className="inline-flex items-center gap-1 truncate">
                <User className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                <span className="truncate">{order.customer.name}</span>
              </span>
            </div>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        {/* Concise Item Preview */}
        <div className="rounded-lg bg-zinc-50 border border-zinc-100 px-3 py-2 space-y-1">
          {order.items.slice(0, 3).map((item, idx) => (
            <p key={`${item.menuItemId}-${idx}`} className="text-xs text-zinc-700 truncate">
              <span className="font-semibold tabular-nums text-zinc-900">{item.quantity}×</span>{' '}
              {item.name}
              {item.variant ? (
                <span className="text-zinc-500"> ({item.variant.name})</span>
              ) : null}
            </p>
          ))}
          {order.items.length > 3 && (
            <p className="text-[11px] font-medium text-zinc-500">
              +{order.items.length - 3} more {order.items.length - 3 === 1 ? 'dish' : 'dishes'}
            </p>
          )}
        </div>

        {/* Live Preparation Timer Strip */}
        {isPreparing && (
          <div
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${timerToneClass}`}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {countdown.isExpired ? 'Preparation time reached' : countdown.statusLabel}
            </span>
            <span className="font-mono text-sm font-bold tabular-nums">
              {countdown.formattedTime}
            </span>
          </div>
        )}

        {/* Metadata Row: Item Count, Total, Relative Time */}
        <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
          <span className="text-zinc-500 tabular-nums">
            {itemCount} {itemCount === 1 ? 'Item' : 'Items'} ·{' '}
            {formatRelativeOrderTime(order.createdAt)}
          </span>
          <span className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
            {formatPrice(order.total, currency)}
          </span>
        </div>
      </button>

      {/* Valid Lifecycle Action Buttons */}
      <div className="mt-3 pt-3 border-t border-zinc-100 flex items-center gap-2">
        {order.status === OrderStatus.PENDING && (
          <>
            <Button
              size="sm"
              variant="primary"
              loading={busy}
              disabled={busy}
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={() => onAccept(order)}
              className="flex-1 min-w-0"
            >
              Accept
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              leftIcon={<X className="h-3.5 w-3.5" />}
              onClick={() => onReject(order)}
              className="shrink-0 text-red-700 hover:bg-red-50 hover:border-red-200"
            >
              Reject
            </Button>
          </>
        )}

        {order.status === OrderStatus.CONFIRMED && (
          <Button
            size="sm"
            variant="dark"
            fullWidth
            loading={busy}
            disabled={busy}
            leftIcon={<Flame className="h-3.5 w-3.5" />}
            onClick={() => onStartPreparing(order)}
          >
            Start Preparing
          </Button>
        )}

        {order.status === OrderStatus.PREPARING && (
          <>
            <Button
              size="sm"
              variant="primary"
              loading={busy}
              disabled={busy}
              leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
              onClick={() => onMarkReady(order)}
              className="flex-1 min-w-0"
            >
              Mark Ready
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => onAdjustTime(order)}
              aria-label={`Adjust preparation time for ${order.orderNumber}`}
              className="shrink-0"
            >
              + Time
            </Button>
          </>
        )}

        {order.status === OrderStatus.READY && (
          <Button
            size="sm"
            variant="dark"
            fullWidth
            loading={busy}
            disabled={busy}
            leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
            onClick={() => onComplete(order)}
          >
            Complete
          </Button>
        )}
      </div>
    </article>
  );
}
