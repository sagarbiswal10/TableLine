import {
  Check,
  CheckCheck,
  ChefHat,
  Clock,
  Flame,
  History,
  MapPin,
  Phone,
  Printer,
  User,
  X,
} from 'lucide-react';
import { OrderStatus, ROLE_LABELS, type UserRole } from '../../constants/roles';
import { usePreparationTimer } from '../../hooks/usePreparationTimer';
import type { Order } from '../../types/models';
import { formatPrice } from '../../utils/currency';
import { formatOrderDateTime } from '../../utils/orderLifecycle';
import { Button, Drawer } from '../ui';
import { OrderStatusBadge } from './OrderStatusBadge';

export interface OrderDetailsProps {
  order: Order | null;
  open: boolean;
  busy?: boolean;
  onClose: () => void;
  onAccept?: (order: Order) => void;
  onReject?: (order: Order) => void;
  onStartPreparing?: (order: Order) => void;
  onAdjustTime?: (order: Order) => void;
  onMarkReady?: (order: Order) => void;
  onComplete?: (order: Order) => void;
  onPrintOrder: (order: Order) => void;
  onPrintKitchenTicket: (order: Order) => void;
}

function formatRoleLabel(role?: UserRole | 'CUSTOMER' | 'SYSTEM' | null): string {
  if (!role) return 'System';
  if (role === 'CUSTOMER') return 'Customer';
  if (role === 'SYSTEM') return 'System';
  return ROLE_LABELS[role] ?? role;
}

export function OrderDetails({
  order,
  open,
  busy = false,
  onClose,
  onAccept,
  onReject,
  onStartPreparing,
  onAdjustTime,
  onMarkReady,
  onComplete,
  onPrintOrder,
  onPrintKitchenTicket,
}: OrderDetailsProps) {
  const isPreparing = Boolean(order && order.status === OrderStatus.PREPARING);
  const countdown = usePreparationTimer(order?.estimatedReadyAt, isPreparing);

  if (!order) {
    return (
      <Drawer open={open} onClose={onClose} title="Order Details" size="lg">
        <div />
      </Drawer>
    );
  }

  const currency = order.currency || 'INR';

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={`Order ${order.orderNumber}`}
      description={`Placed ${formatOrderDateTime(order.createdAt)}`}
      size="lg"
      footer={
        <div className="space-y-2.5">
          {/* Primary Lifecycle Action Bar */}
          {order.status === OrderStatus.PENDING && onAccept && onReject && (
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                loading={busy}
                disabled={busy}
                leftIcon={<Check className="h-4 w-4" />}
                onClick={() => onAccept(order)}
                className="flex-1 min-w-0"
              >
                Accept Order
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                leftIcon={<X className="h-4 w-4" />}
                onClick={() => onReject(order)}
                className="shrink-0"
              >
                Reject
              </Button>
            </div>
          )}

          {order.status === OrderStatus.CONFIRMED && onStartPreparing && (
            <Button
              variant="dark"
              fullWidth
              loading={busy}
              disabled={busy}
              leftIcon={<Flame className="h-4 w-4" />}
              onClick={() => onStartPreparing(order)}
            >
              Start Preparing
            </Button>
          )}

          {order.status === OrderStatus.PREPARING && onMarkReady && (
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                loading={busy}
                disabled={busy}
                leftIcon={<CheckCheck className="h-4 w-4" />}
                onClick={() => onMarkReady(order)}
                className="flex-1 min-w-0"
              >
                Mark Ready
              </Button>
              {onAdjustTime && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  leftIcon={<Clock className="h-4 w-4" />}
                  onClick={() => onAdjustTime(order)}
                  className="shrink-0"
                >
                  Adjust Time
                </Button>
              )}
            </div>
          )}

          {order.status === OrderStatus.READY && onComplete && (
            <Button
              variant="dark"
              fullWidth
              loading={busy}
              disabled={busy}
              leftIcon={<CheckCheck className="h-4 w-4" />}
              onClick={() => onComplete(order)}
            >
              Complete Order
            </Button>
          )}

          {/* Print Actions */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Printer className="h-3.5 w-3.5" />}
              onClick={() => onPrintOrder(order)}
            >
              Print Order
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ChefHat className="h-3.5 w-3.5" />}
              onClick={() => onPrintKitchenTicket(order)}
            >
              Print Kitchen Ticket
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Status & Live Countdown Banner */}
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Current Status
              </p>
              <div className="mt-1">
                <OrderStatusBadge status={order.status} />
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Payment
              </p>
              <p className="mt-1 text-xs font-semibold text-zinc-800">
                {order.paymentStatus} · Pay at restaurant
              </p>
            </div>
          </div>

          {isPreparing && (
            <div className="flex items-center justify-between rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-orange-950">
              <div>
                <p className="text-xs font-semibold">
                  {countdown.isExpired
                    ? 'Preparation time reached'
                    : `Estimated ${order.preparationTimeMinutes ?? '—'} min · ${countdown.statusLabel}`}
                </p>
                {order.estimatedReadyAt && (
                  <p className="text-[11px] text-orange-800">
                    Target ready at {formatOrderDateTime(order.estimatedReadyAt)}
                  </p>
                )}
              </div>
              <span className="font-mono text-xl font-extrabold tabular-nums">
                {countdown.formattedTime}
              </span>
            </div>
          )}

          {order.status === OrderStatus.CANCELLED && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 space-y-1">
              <p className="font-semibold">
                Cancelled{order.cancelReason ? ` · ${order.cancelReason}` : ''}
              </p>
              {order.cancelNote && (
                <p className="text-red-800">Internal note: {order.cancelNote}</p>
              )}
              {order.cancelledByRole && (
                <p className="text-[11px] text-red-700">
                  Cancelled by {formatRoleLabel(order.cancelledByRole)}
                  {order.cancelledAt ? ` at ${formatOrderDateTime(order.cancelledAt)}` : ''}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Customer & Table Info */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Table
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
              <MapPin className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              {order.tableNumber !== null ? `Table ${order.tableNumber}` : 'Dine-In'}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Customer
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-zinc-900 truncate">
              <User className="h-4 w-4 text-zinc-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{order.customer.name}</span>
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Phone
            </p>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-900">
              <Phone className="h-3.5 w-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
              {order.customer.phone}
            </p>
          </div>
        </section>

        {/* Order Items Breakdown */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Items ({order.items.reduce((s, i) => s + i.quantity, 0)})
          </h3>
          <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
            {order.items.map((item, idx) => (
              <li key={`${item.menuItemId}-${idx}`} className="p-3.5 flex justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-zinc-900">
                    <span className="tabular-nums">{item.quantity}×</span> {item.name}
                  </p>
                  {item.variants && item.variants.length > 0 ? (
                    <p className="text-xs text-zinc-600">
                      {item.variants.map((v) => `${v.groupName}: ${v.optionName}`).join(' · ')}
                    </p>
                  ) : item.variant ? (
                    <p className="text-xs text-zinc-600">{item.variant.name}</p>
                  ) : null}
                  {item.addOns && item.addOns.length > 0 && (
                    <p className="text-xs text-zinc-600">
                      + {item.addOns.map((a) => a.name).join(', ')}
                    </p>
                  )}
                  {item.specialInstructions && (
                    <p className="rounded-md bg-amber-50 border border-amber-200/70 px-2 py-1 text-xs font-medium text-amber-900">
                      Note: “{item.specialInstructions}”
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                    {formatPrice(item.itemTotal, currency)}
                  </p>
                  <p className="text-[11px] text-zinc-400 tabular-nums">
                    {formatPrice(item.unitPrice, currency)} ea
                  </p>
                </div>
              </li>
            ))}
          </ul>

          {order.notes && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
              <span className="font-bold">Order Instructions: </span>
              {order.notes}
            </div>
          )}
        </section>

        {/* Price Totals */}
        <section className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2 text-sm">
          <div className="flex justify-between text-zinc-600">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">{formatPrice(order.subtotal, currency)}</span>
          </div>
          <div className="flex justify-between text-zinc-600">
            <span>Tax</span>
            <span className="font-mono tabular-nums">{formatPrice(order.tax, currency)}</span>
          </div>
          <div className="flex justify-between text-zinc-600">
            <span>Service Charge</span>
            <span className="font-mono tabular-nums">
              {formatPrice(order.serviceCharge, currency)}
            </span>
          </div>
          <div className="flex justify-between border-t border-zinc-100 pt-2.5 text-base font-bold text-zinc-900">
            <span>Total</span>
            <span className="font-mono tabular-nums">{formatPrice(order.total, currency)}</span>
          </div>
        </section>

        {/* Status History */}
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Status History
          </h3>
          <ol className="space-y-2 rounded-xl border border-zinc-200 bg-white p-4">
            {(order.statusHistory || []).map((entry, idx) => (
              <li
                key={`${entry.status}-${idx}`}
                className="flex items-start justify-between gap-3 text-xs border-b border-zinc-100 last:border-b-0 pb-2 last:pb-0"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <OrderStatusBadge status={entry.status} />
                    {entry.preparationTimeMinutes && (
                      <span className="font-medium text-zinc-700">
                        ({entry.preparationTimeMinutes} min)
                      </span>
                    )}
                  </div>
                  {entry.changedByRole && (
                    <p className="text-[11px] text-zinc-500">
                      Updated by {formatRoleLabel(entry.changedByRole)}
                    </p>
                  )}
                  {entry.note && <p className="text-[11px] text-zinc-600">{entry.note}</p>}
                </div>
                <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                  {formatOrderDateTime(entry.timestamp)}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* Preparation Time Adjustment Audit Log */}
        {order.preparationTimeHistory && order.preparationTimeHistory.length > 0 && (
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Preparation Time Adjustments
            </h3>
            <ol className="space-y-2 rounded-xl border border-zinc-200 bg-white p-4 text-xs">
              {order.preparationTimeHistory.map((adj, idx) => (
                <li
                  key={`${adj.timestamp}-${idx}`}
                  className="flex items-start justify-between gap-3 border-b border-zinc-100 last:border-b-0 pb-2 last:pb-0"
                >
                  <div>
                    <p className="font-semibold text-zinc-900">
                      {adj.adjustmentType === 'EXTEND' ? 'Extended timer' : 'Set new time'} ·{' '}
                      {adj.previousDurationMinutes ?? '—'}m → {adj.newDurationMinutes}m
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      By {formatRoleLabel(adj.changedByRole)} · Ready at{' '}
                      {formatOrderDateTime(adj.newEstimatedReadyAt)}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                    {formatOrderDateTime(adj.timestamp)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </Drawer>
  );
}
