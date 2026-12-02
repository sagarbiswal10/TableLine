import {
  Check,
  CheckCheck,
  Clock,
  Flame,
  Loader2,
  Plus,
  Printer,
  User,
  X,
} from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import type { Order } from '../../types/models';
import { formatRelativeOrderTime } from '../../utils/orderLifecycle';
import { OrderStatusBadge } from '../admin/OrderStatusBadge';
import { PreparationTimer } from './PreparationTimer';

export interface KitchenOrderCardProps {
  order: Order;
  busy?: boolean;
  onAccept: (order: Order) => void;
  onReject: (order: Order) => void;
  onStartPreparing: (order: Order) => void;
  onQuickExtend: (order: Order, extraMinutes: number) => void;
  onAdjustTime: (order: Order) => void;
  onMarkReady: (order: Order) => void;
  onComplete: (order: Order) => void;
  onPrintTicket: (order: Order) => void;
}

export function KitchenOrderCard({
  order,
  busy = false,
  onAccept,
  onReject,
  onStartPreparing,
  onQuickExtend,
  onAdjustTime,
  onMarkReady,
  onComplete,
  onPrintTicket,
}: KitchenOrderCardProps) {
  const isPending = order.status === OrderStatus.PENDING;
  const isConfirmed = order.status === OrderStatus.CONFIRMED;
  const isPreparing = order.status === OrderStatus.PREPARING;
  const isReady = order.status === OrderStatus.READY;

  const cardBorder = isPending
    ? 'border-amber-400/70 bg-zinc-900 shadow-lg shadow-amber-950/20'
    : isConfirmed
    ? 'border-sky-500/60 bg-zinc-900'
    : isPreparing
    ? 'border-orange-500/60 bg-zinc-900'
    : 'border-emerald-500/60 bg-zinc-900';

  return (
    <article
      className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-colors ${cardBorder}`}
      data-testid={`kitchen-order-card-${order.id}`}
    >
      {/* Top Header: Order #, Big Table Badge, Relative Time, Print */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              {order.orderNumber}
            </span>
            <span className="inline-flex items-center rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              {order.tableNumber !== null ? `TABLE ${order.tableNumber}` : 'DINE-IN'}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1 font-medium text-zinc-200">
              <User className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              {order.customer.name}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeOrderTime(order.createdAt)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <OrderStatusBadge status={order.status} tone="dark" />
          <button
            type="button"
            onClick={() => onPrintTicket(order)}
            aria-label={`Print kitchen ticket for ${order.orderNumber}`}
            title="Print Kitchen Ticket"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white transition-colors cursor-pointer"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Prominent Kitchen Item List — All Variants, Add-Ons & Special Instructions Visible */}
      <ul className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/70">
        {order.items.map((item, idx) => (
          <li key={`${item.menuItemId}-${idx}`} className="px-3.5 py-3 space-y-1">
            <p className="text-base sm:text-lg font-bold text-white leading-snug">
              <span className="font-mono text-emerald-400 tabular-nums mr-1.5">
                {item.quantity} ×
              </span>
              {item.name}
            </p>

            {item.variants && item.variants.length > 0 ? (
              <p className="pl-7 text-sm font-semibold text-sky-300">
                {item.variants.map((v) => `${v.groupName}: ${v.optionName}`).join(' · ')}
              </p>
            ) : item.variant ? (
              <p className="pl-7 text-sm font-semibold text-sky-300">{item.variant.name}</p>
            ) : null}

            {item.addOns && item.addOns.length > 0 && (
              <p className="pl-7 text-sm font-medium text-zinc-300">
                + {item.addOns.map((a) => a.name).join(', ')}
              </p>
            )}

            {item.specialInstructions && (
              <p className="ml-7 mt-1 inline-block rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-200">
                Note: {item.specialInstructions}
              </p>
            )}
          </li>
        ))}
      </ul>

      {/* Order-Level Special Notes */}
      {order.notes && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-3.5 py-2.5 text-sm text-amber-100">
          <span className="font-bold uppercase text-xs tracking-wider text-amber-300 block">
            Order Notes
          </span>
          <p className="mt-0.5 font-medium">{order.notes}</p>
        </div>
      )}

      {/* Live Preparation Countdown (Only when PREPARING) */}
      {isPreparing && (
        <div className="space-y-2.5">
          <PreparationTimer
            estimatedReadyAt={order.estimatedReadyAt}
            preparationTimeMinutes={order.preparationTimeMinutes}
            enabled={isPreparing}
          />

          {/* Quick Timer Adjustment Controls */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onQuickExtend(order, 5)}
              className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs font-bold text-zinc-100 hover:bg-zinc-700 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              5 min
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onQuickExtend(order, 10)}
              className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs font-bold text-zinc-100 hover:bg-zinc-700 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              10 min
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onAdjustTime(order)}
              className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs font-bold text-zinc-100 hover:bg-zinc-700 disabled:opacity-50 cursor-pointer"
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Adjust
            </button>
          </div>
        </div>
      )}

      {/* Large Touch-Friendly Primary Operational Controls */}
      <div className="pt-1">
        {isPending && (
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => onAccept(order)}
              className="col-span-2 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-base font-bold text-white hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-5 w-5" aria-hidden="true" />
              )}
              <span>ACCEPT</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onReject(order)}
              className="min-h-[52px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/50 bg-red-950/60 px-3 py-3 text-sm font-bold text-red-200 hover:bg-red-900/70 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>REJECT</span>
            </button>
          </div>
        )}

        {isConfirmed && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onStartPreparing(order)}
            className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-base font-bold text-white hover:bg-sky-500 active:bg-sky-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {busy ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Flame className="h-5 w-5" aria-hidden="true" />
            )}
            <span>START PREPARING</span>
          </button>
        )}

        {isPreparing && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onMarkReady(order)}
            className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-base font-bold text-white hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {busy ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCheck className="h-5 w-5" aria-hidden="true" />
            )}
            <span>MARK READY</span>
          </button>
        )}

        {isReady && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onComplete(order)}
            className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-base font-bold text-zinc-950 hover:bg-zinc-200 active:bg-zinc-300 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {busy ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCheck className="h-5 w-5" aria-hidden="true" />
            )}
            <span>COMPLETE ORDER</span>
          </button>
        )}
      </div>
    </article>
  );
}
