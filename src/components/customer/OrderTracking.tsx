import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  ReceiptText,
  User,
  UtensilsCrossed,
  X,
  XCircle,
} from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import { orderService } from '../../services/orderService';
import type { PublicOrderView } from '../../types/models';
import {
  detectLiveOrderUpdateNotification,
  type LiveOrderUpdateNotification,
  type OrderSnapshotForDiff,
} from '../../utils/customerMenuUtils';
import { toEpochMs } from '../../utils/orderLifecycle';
import { Button, ConfirmDialog } from '../ui';
import { OrderStatusTimeline } from './OrderStatusTimeline';
import { PreparationCountdown } from './PreparationCountdown';

export interface OrderTrackingProps {
  order: PublicOrderView;
  syncWarning?: string | null;
  buttonRadiusClass: string;
  timezone?: string | null;
  justPlaced?: boolean;
}

const CUSTOMER_STATUS_META: Record<
  OrderStatus,
  {
    eyebrow: string;
    message: string;
    helper: string;
    icon: typeof CheckCircle2;
    toneClass: string;
  }
> = {
  [OrderStatus.PENDING]: {
    eyebrow: 'Order Received',
    message: 'Your order has been received.',
    helper: 'Waiting for the restaurant to accept your order.',
    icon: ReceiptText,
    toneClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  [OrderStatus.CONFIRMED]: {
    eyebrow: 'Order Accepted',
    message: 'Your order has been accepted by the restaurant.',
    helper: 'The kitchen will begin preparing your dishes shortly.',
    icon: CheckCircle2,
    toneClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  [OrderStatus.PREPARING]: {
    eyebrow: 'In the Kitchen',
    message: 'Your food is being prepared.',
    helper: 'Live updates appear here automatically — no refresh needed.',
    icon: Flame,
    toneClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  [OrderStatus.READY]: {
    eyebrow: 'Order Ready',
    message: 'Your order is ready!',
    helper: 'Your food is ready and will be served to your table shortly.',
    icon: BellRing,
    toneClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  [OrderStatus.COMPLETED]: {
    eyebrow: 'Order Completed',
    message: 'Your order has been completed.',
    helper: 'Thank you for dining with us.',
    icon: CheckCheck,
    toneClass: 'bg-zinc-100 text-zinc-800 border-zinc-200',
  },
  [OrderStatus.CANCELLED]: {
    eyebrow: 'Order Cancelled',
    message: 'Your order was cancelled by the restaurant.',
    helper: 'Please speak with restaurant staff if you have any questions.',
    icon: XCircle,
    toneClass: 'bg-red-50 text-red-800 border-red-200',
  },
};

export function OrderTracking({
  order,
  syncWarning,
  buttonRadiusClass,
  timezone,
  justPlaced = false,
}: OrderTrackingProps) {
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [liveUpdateBanner, setLiveUpdateBanner] =
    useState<LiveOrderUpdateNotification | null>(null);

  const prevSnapshotRef = useRef<OrderSnapshotForDiff | null>(null);

  // Detect real-time status changes and kitchen prep-time updates for in-app notification
  useEffect(() => {
    const currentSnapshot: OrderSnapshotForDiff = {
      status: order.status,
      preparationTimeMinutes: order.preparationTimeMinutes,
      estimatedReadyAtMs: toEpochMs(order.estimatedReadyAt),
    };

    const notice = detectLiveOrderUpdateNotification(
      prevSnapshotRef.current,
      currentSnapshot
    );
    prevSnapshotRef.current = currentSnapshot;

    if (notice) {
      setLiveUpdateBanner(notice);
    }
  }, [order.status, order.preparationTimeMinutes, order.estimatedReadyAt]);

  const totalItemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const meta =
    CUSTOMER_STATUS_META[order.status] ?? CUSTOMER_STATUS_META[OrderStatus.PENDING];
  const StatusIcon = meta.icon;

  const isCancelledByCustomer =
    order.status === OrderStatus.CANCELLED &&
    order.cancelReason?.toLowerCase().includes('cancelled by customer');

  const headlineMessage = isCancelledByCustomer
    ? 'Your order has been cancelled.'
    : justPlaced && order.status === OrderStatus.PENDING
      ? 'Order Placed!'
      : meta.message;

  const helperCopy =
    order.status === OrderStatus.CANCELLED && order.cancelReason && !isCancelledByCustomer
      ? `Reason: ${order.cancelReason}`
      : justPlaced && order.status === OrderStatus.PENDING
        ? 'Your order has been sent to the kitchen.'
        : meta.helper;

  const handleCustomerCancel = async () => {
    setCancelling(true);
    setCancelError(null);
    const result = await orderService.cancelOrderByCustomer(
      order.restaurantId,
      order.orderId,
      order.accessToken
    );
    setCancelling(false);
    if (!result.ok) {
      setCancelError(
        result.message || 'Unable to cancel this order. It may have already been accepted.'
      );
      return;
    }
    setCancelDialogOpen(false);
  };

  const liveBannerToneClass =
    liveUpdateBanner?.tone === 'success'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
      : liveUpdateBanner?.tone === 'warning'
        ? 'border-amber-300 bg-amber-50 text-amber-950'
        : liveUpdateBanner?.tone === 'error'
          ? 'border-red-300 bg-red-50 text-red-900'
          : 'border-sky-300 bg-sky-50 text-sky-950';

  return (
    <div className="space-y-5">
      {/* Live In-App Status / Prep-Time Change Notification */}
      {liveUpdateBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold ${liveBannerToneClass}`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{liveUpdateBanner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setLiveUpdateBanner(null)}
            aria-label="Dismiss update notification"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:opacity-75 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Hero Status Card */}
      <section
        className="rounded-2xl border p-6 text-center sm:p-8"
        style={{
          backgroundColor: 'var(--surface-color)',
          borderColor: 'var(--border-color)',
        }}
      >
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full border ${meta.toneClass}`}
        >
          <StatusIcon className="h-7 w-7" aria-hidden="true" />
        </div>

        <p
          className="mt-4 text-xs font-bold uppercase tracking-widest"
          style={{
            color:
              order.status === OrderStatus.CANCELLED
                ? '#b91c1c'
                : 'var(--primary-color)',
          }}
        >
          {meta.eyebrow}
        </p>

        <h1
          className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl"
          style={{ fontFamily: 'var(--menu-heading-font)' }}
        >
          {headlineMessage}
        </h1>

        <p
          className="mt-1.5 text-sm leading-relaxed"
          style={{ color: 'var(--muted-text-color)' }}
        >
          {helperCopy}
        </p>

        <p
          className="mt-1 text-xs font-semibold"
          style={{ color: 'var(--muted-text-color)' }}
        >
          {order.restaurantName}
        </p>

        {/* Human-Friendly Order Number */}
        <div
          className="mx-auto mt-5 inline-flex flex-col items-center rounded-2xl border px-6 py-3"
          style={{
            backgroundColor: 'var(--surface-muted-color)',
            borderColor: 'var(--border-color)',
          }}
        >
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--muted-text-color)' }}
          >
            Order Number
          </span>
          <span className="mt-0.5 font-mono text-2xl font-extrabold tracking-tight">
            {order.orderNumber}
          </span>
        </div>

        {/* Key Meta Row */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium">
          {order.tableNumber !== null && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin
                className="h-3.5 w-3.5"
                style={{ color: 'var(--primary-color)' }}
                aria-hidden="true"
              />
              Table {order.tableNumber}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <User
              className="h-3.5 w-3.5"
              style={{ color: 'var(--primary-color)' }}
              aria-hidden="true"
            />
            {order.customerName}
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <UtensilsCrossed
              className="h-3.5 w-3.5"
              style={{ color: 'var(--primary-color)' }}
              aria-hidden="true"
            />
            {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'}
          </span>
        </div>
      </section>

      {/* Live Preparation Countdown (strictly while PREPARING — stops/hides once READY or COMPLETED) */}
      {order.status === OrderStatus.PREPARING && (
        <PreparationCountdown
          estimatedReadyAt={order.estimatedReadyAt}
          preparationTimeMinutes={order.preparationTimeMinutes}
          active={order.status === OrderStatus.PREPARING}
          timezone={timezone}
        />
      )}

      {/* Ready Callout Banner */}
      {order.status === OrderStatus.READY && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4 text-emerald-950"
        >
          <BellRing className="h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
          <div>
            <p className="text-base font-bold">Your order is ready!</p>
            <p className="text-xs text-emerald-800">
              {order.tableNumber !== null
                ? `Our team is bringing your order to Table ${order.tableNumber}.`
                : 'Please collect your order or wait for our staff.'}
            </p>
          </div>
        </div>
      )}

      {/* Waiting Notice for PENDING / CONFIRMED */}
      {(order.status === OrderStatus.PENDING || order.status === OrderStatus.CONFIRMED) && (
        <div
          className="flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-sm"
          style={{
            backgroundColor: 'var(--surface-color)',
            borderColor: 'var(--border-color)',
          }}
        >
          <Clock
            className="h-4 w-4 shrink-0"
            style={{ color: 'var(--primary-color)' }}
            aria-hidden="true"
          />
          <div>
            <p
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--muted-text-color)' }}
            >
              Preparation Time
            </p>
            <p className="font-semibold">
              {order.status === OrderStatus.PENDING
                ? 'Waiting for kitchen confirmation'
                : 'Accepted — kitchen will start preparing shortly'}
            </p>
          </div>
        </div>
      )}

      {/* Offline / Sync Warning */}
      {syncWarning && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{syncWarning}</span>
        </div>
      )}

      {/* Visual Status Progress Timeline */}
      <section
        className="rounded-2xl border p-5 space-y-4"
        style={{
          backgroundColor: 'var(--surface-color)',
          borderColor: 'var(--border-color)',
        }}
      >
        <OrderStatusTimeline status={order.status} timeline={order.statusTimeline} />

        {/* Customer Self-Cancel Strictly While PENDING */}
        {order.status === OrderStatus.PENDING && (
          <div
            className="border-t pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <p className="text-xs" style={{ color: 'var(--muted-text-color)' }}>
              Need to change something? You can cancel while your order is still pending.
            </p>
            <Button
              variant="danger"
              size="sm"
              className={`shrink-0 ${buttonRadiusClass}`}
              onClick={() => {
                setCancelError(null);
                setCancelDialogOpen(true);
              }}
            >
              Cancel Order
            </Button>
          </div>
        )}

        {cancelError && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {cancelError}
          </p>
        )}
      </section>

      <ConfirmDialog
        open={cancelDialogOpen}
        onClose={() => !cancelling && setCancelDialogOpen(false)}
        onConfirm={() => void handleCustomerCancel()}
        title={`Cancel Order ${order.orderNumber}?`}
        description="Are you sure you want to cancel this order? Once cancelled, it cannot be restored and you will need to place a new order."
        confirmLabel="Yes, Cancel Order"
        cancelLabel="Keep Order"
        destructive
        loading={cancelling}
      />
    </div>
  );
}
