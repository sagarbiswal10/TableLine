import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BellRing,
  ChefHat,
  ClipboardList,
  History,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import { ROUTES } from '../../constants/routes';
import { useActiveRestaurant } from '../../hooks/useActiveRestaurant';
import { useAuth } from '../../hooks/useAuth';
import { useOrders } from '../../hooks/useOrders';
import { useToast } from '../../hooks/useToast';
import { orderService } from '../../services/orderService';
import type { Order } from '../../types/models';
import { formatPrice } from '../../utils/currency';
import {
  computeDailyOrderSummary,
  filterOrders,
  formatOrderClockTime,
  type DatePreset,
} from '../../utils/orderLifecycle';
import { OrderBoard } from '../../components/admin/OrderBoard';
import { OrderDetails } from '../../components/admin/OrderDetails';
import { OrderFilters } from '../../components/admin/OrderFilters';
import { OrderStatusBadge } from '../../components/admin/OrderStatusBadge';
import { PreparationTimeDialog } from '../../components/admin/PreparationTimeDialog';
import { PrintableOrderTicket } from '../../components/admin/PrintableOrderTicket';
import { RejectOrderDialog } from '../../components/admin/RejectOrderDialog';
import { ButtonLink, EmptyState, ErrorState, Loader } from '../../components/ui';

export function AdminOrdersPage() {
  const { user } = useAuth();
  const { restaurantId, restaurant, membership, loading: restaurantLoading } =
    useActiveRestaurant();
  const toast = useToast();

  const [searchParams] = useSearchParams();
  const initialStatusParam = searchParams.get('status')?.toUpperCase() || '';
  const validInitialStatus: 'ALL' | OrderStatus = Object.values(OrderStatus).includes(
    initialStatusParam as OrderStatus
  )
    ? (initialStatusParam as OrderStatus)
    : 'ALL';

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>(validInitialStatus);
  const [tableFilter, setTableFilter] = useState<'ALL' | string>('ALL');
  const [datePreset, setDatePreset] = useState<DatePreset>('today');
  const [customDate, setCustomDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  useEffect(() => {
    const param = searchParams.get('status')?.toUpperCase() || '';
    if (Object.values(OrderStatus).includes(param as OrderStatus)) {
      setStatusFilter(param as OrderStatus);
    }
  }, [searchParams]);

  // Real-time orders subscription
  const {
    orders,
    loading,
    error,
    soundEnabled,
    setSoundEnabled,
    newOrderAlertCount,
    dismissNewOrderAlert,
  } = useOrders({
    restaurantId,
    datePreset,
    customDate,
  });

  // Modals / Drawer / Printing state
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [prepDialog, setPrepDialog] = useState<{
    mode: 'start' | 'adjust';
    order: Order;
  } | null>(null);
  const [rejectOrderTarget, setRejectOrderTarget] = useState<Order | null>(null);
  const [printJob, setPrintJob] = useState<{
    order: Order;
    mode: 'order' | 'kitchen';
  } | null>(null);

  // Double-click protection per order
  const [busyOrderIds, setBusyOrderIds] = useState<Set<string>>(() => new Set());
  const busyRef = useRef<Set<string>>(new Set());

  const actor = useMemo(
    () => (user && membership ? { uid: user.uid, role: membership.role } : null),
    [user, membership]
  );

  const selectedOrder = useMemo(
    () => (selectedOrderId ? orders.find((o) => o.id === selectedOrderId) ?? null : null),
    [orders, selectedOrderId]
  );

  // Trigger native browser print after PrintableOrderTicket mounts
  useEffect(() => {
    if (!printJob) return;
    const id = window.setTimeout(() => {
      window.print();
    }, 80);
    const handleAfterPrint = () => setPrintJob(null);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printJob]);

  const runOrderAction = useCallback(
    async (
      order: Order,
      action: () => Promise<void>,
      successTitle: string,
      successDesc?: string
    ): Promise<boolean> => {
      if (busyRef.current.has(order.id)) return false;
      busyRef.current.add(order.id);
      setBusyOrderIds(new Set(busyRef.current));
      try {
        await action();
        toast.success(successTitle, successDesc);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to update order. Check your connection.';
        toast.error('Order update failed', msg);
        return false;
      } finally {
        busyRef.current.delete(order.id);
        setBusyOrderIds(new Set(busyRef.current));
      }
    },
    [toast]
  );

  const handleAccept = useCallback(
    (order: Order) => {
      if (!restaurantId || !actor) return;
      void runOrderAction(
        order,
        () => orderService.acceptOrder(restaurantId, order, actor),
        'Order accepted',
        `Order ${order.orderNumber} is now confirmed.`
      );
    },
    [restaurantId, actor, runOrderAction]
  );

  const handleConfirmReject = useCallback(
    async (options: { reason?: string; note?: string }) => {
      if (!restaurantId || !actor || !rejectOrderTarget) return;
      const target = rejectOrderTarget;
      const ok = await runOrderAction(
        target,
        () => orderService.rejectOrder(restaurantId, target, actor, options),
        'Order rejected',
        `Order ${target.orderNumber} has been cancelled.`
      );
      if (ok) {
        setRejectOrderTarget(null);
      }
    },
    [restaurantId, actor, rejectOrderTarget, runOrderAction]
  );

  const handleConfirmStartPreparing = useCallback(
    async (minutes: number) => {
      if (!restaurantId || !actor || !prepDialog) return;
      const target = prepDialog.order;
      const ok = await runOrderAction(
        target,
        () => orderService.startPreparing(restaurantId, target, minutes, actor),
        'Order started',
        `Order ${target.orderNumber} set to ${minutes} minutes.`
      );
      if (ok) {
        setPrepDialog(null);
      }
    },
    [restaurantId, actor, prepDialog, runOrderAction]
  );

  const handleConfirmAdjustTime = useCallback(
    async (adjustment: { mode: 'EXTEND' | 'SET'; minutes: number }) => {
      if (!restaurantId || !actor || !prepDialog) return;
      const target = prepDialog.order;
      const ok = await runOrderAction(
        target,
        () => orderService.adjustPreparationTime(restaurantId, target, adjustment, actor),
        'Preparation time updated',
        `Customer countdown for ${target.orderNumber} updated live.`
      );
      if (ok) {
        setPrepDialog(null);
      }
    },
    [restaurantId, actor, prepDialog, runOrderAction]
  );

  const handleMarkReady = useCallback(
    (order: Order) => {
      if (!restaurantId || !actor) return;
      void runOrderAction(
        order,
        () => orderService.markReady(restaurantId, order, actor),
        'Order marked ready',
        `Order ${order.orderNumber} is ready to serve.`
      );
    },
    [restaurantId, actor, runOrderAction]
  );

  const handleComplete = useCallback(
    (order: Order) => {
      if (!restaurantId || !actor) return;
      void runOrderAction(
        order,
        () => orderService.completeOrder(restaurantId, order, actor),
        'Order completed',
        `Order ${order.orderNumber} moved to Order History.`
      );
    },
    [restaurantId, actor, runOrderAction]
  );

  // Derived metrics & filters
  const summary = useMemo(() => computeDailyOrderSummary(orders), [orders]);

  const availableTables = useMemo(() => {
    const set = new Set<number>();
    for (const o of orders) {
      if (o.tableNumber !== null) set.add(o.tableNumber);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [orders]);

  const filteredOrders = useMemo(
    () =>
      filterOrders(orders, {
        search,
        status: statusFilter,
        tableNumber: tableFilter,
        datePreset,
        customDate,
      }),
    [orders, search, statusFilter, tableFilter, datePreset, customDate]
  );

  const showingTerminalFilter =
    statusFilter === OrderStatus.COMPLETED || statusFilter === OrderStatus.CANCELLED;

  const currency = restaurant?.currency || orders[0]?.currency || 'INR';

  if (restaurantLoading) {
    return <Loader label="Loading restaurant workspace…" />;
  }

  if (!restaurantId || !restaurant) {
    return (
      <EmptyState
        icon={<ClipboardList className="h-6 w-6" />}
        title="No restaurant selected"
        description="Create or select a restaurant workspace to manage live customer orders."
        action={<ButtonLink to={ROUTES.ONBOARDING}>Create Restaurant</ButtonLink>}
      />
    );
  }

  const summaryPeriodLabel =
    datePreset === 'today'
      ? "Today's Orders"
      : datePreset === 'yesterday'
      ? "Yesterday's Orders"
      : 'Selected Day';

  return (
    <>
      <div className="no-print space-y-6">
        {/* New Order Alert Banner */}
        {newOrderAlertCount > 0 && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                <BellRing className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold">
                  {newOrderAlertCount === 1
                    ? 'New order received!'
                    : `${newOrderAlertCount} new orders received!`}
                </p>
                <p className="text-xs text-amber-900">
                  Review incoming orders in the Pending column below.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissNewOrderAlert}
              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dismiss</span>
            </button>
          </div>
        )}

        {/* Top Operational Header & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-zinc-900">
              Live Orders Board
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              Real-time dine-in orders for {restaurant.name}. Updates sync automatically with
              Kitchen Display and customer phones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={[
                'min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                soundEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
              ].join(' ')}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Sound {soundEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <ButtonLink
              to={ROUTES.ADMIN_ORDERS_HISTORY}
              variant="secondary"
              size="sm"
              leftIcon={<History className="h-3.5 w-3.5" />}
            >
              Order History
            </ButtonLink>

            <ButtonLink
              to={ROUTES.ADMIN_KITCHEN}
              variant="dark"
              size="sm"
              leftIcon={<ChefHat className="h-3.5 w-3.5" />}
            >
              Kitchen Display
            </ButtonLink>
          </div>
        </div>

        {/* Daily Order Summary Row */}
        <section
          aria-label="Daily order summary"
          className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3"
        >
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {summaryPeriodLabel}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 tabular-nums">
              {summary.totalOrders}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Pending
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-900 tabular-nums">
              {summary.pending}
            </p>
          </div>
          <div className="rounded-xl border border-orange-200/80 bg-orange-50/40 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-800">
              Preparing
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-orange-900 tabular-nums">
              {summary.preparing}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
              Ready
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-900 tabular-nums">
              {summary.ready}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Completed
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-zinc-900 tabular-nums">
              {summary.completed}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Cancelled
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-zinc-700 tabular-nums">
              {summary.cancelled}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-2 xl:col-span-1 rounded-xl border border-emerald-200 bg-emerald-950 p-3.5 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
              Revenue
            </p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums truncate">
              {formatPrice(summary.revenue, currency)}
            </p>
          </div>
        </section>

        {/* Search & Filters */}
        <OrderFilters
          search={search}
          onSearchChange={setSearch}
          status={statusFilter}
          onStatusChange={setStatusFilter}
          tableNumber={tableFilter}
          onTableNumberChange={setTableFilter}
          availableTables={availableTables}
          datePreset={datePreset}
          onDatePresetChange={setDatePreset}
          customDate={customDate}
          onCustomDateChange={setCustomDate}
        />

        {/* Board / Error / Loading Content */}
        {error ? (
          <ErrorState title="Could not load live orders" message={error} />
        ) : loading ? (
          <Loader label="Syncing live orders…" />
        ) : showingTerminalFilter ? (
          <section className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
              <h3 className="text-sm font-bold text-zinc-900">
                {statusFilter === OrderStatus.COMPLETED
                  ? 'Completed Orders'
                  : 'Cancelled Orders'}{' '}
                ({filteredOrders.length})
              </h3>
              <ButtonLink to={ROUTES.ADMIN_ORDERS_HISTORY} variant="secondary" size="sm">
                Full History
              </ButtonLink>
            </div>
            {filteredOrders.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-zinc-500">
                No {statusFilter.toLowerCase()} orders match the current filters.
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {filteredOrders.map((order) => (
                  <li key={order.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderId(order.id)}
                      className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-zinc-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-sm font-bold text-zinc-900">
                          {order.orderNumber}
                        </span>
                        <OrderStatusBadge status={order.status} />
                        <span className="text-sm font-medium text-zinc-700 truncate">
                          {order.tableNumber !== null ? `Table ${order.tableNumber}` : 'Dine-In'} ·{' '}
                          {order.customer.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-zinc-500">
                        <span className="font-mono">{formatOrderClockTime(order.createdAt)}</span>
                        <span className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
                          {formatPrice(order.total, order.currency || currency)}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <OrderBoard
            orders={filteredOrders}
            busyOrderIds={busyOrderIds}
            onSelectOrder={(order) => setSelectedOrderId(order.id)}
            onAccept={handleAccept}
            onReject={(order) => setRejectOrderTarget(order)}
            onStartPreparing={(order) => setPrepDialog({ mode: 'start', order })}
            onAdjustTime={(order) => setPrepDialog({ mode: 'adjust', order })}
            onMarkReady={handleMarkReady}
            onComplete={handleComplete}
          />
        )}
      </div>

      {/* Order Details Slide-Over Drawer */}
      <OrderDetails
        order={selectedOrder}
        open={Boolean(selectedOrder)}
        busy={selectedOrder ? busyOrderIds.has(selectedOrder.id) : false}
        onClose={() => setSelectedOrderId(null)}
        onAccept={handleAccept}
        onReject={(order) => setRejectOrderTarget(order)}
        onStartPreparing={(order) => setPrepDialog({ mode: 'start', order })}
        onAdjustTime={(order) => setPrepDialog({ mode: 'adjust', order })}
        onMarkReady={handleMarkReady}
        onComplete={handleComplete}
        onPrintOrder={(order) => setPrintJob({ order, mode: 'order' })}
        onPrintKitchenTicket={(order) => setPrintJob({ order, mode: 'kitchen' })}
      />

      {/* Start Preparing & Adjust Time Dialog */}
      <PreparationTimeDialog
        open={Boolean(prepDialog)}
        mode={prepDialog?.mode ?? 'start'}
        order={prepDialog?.order ?? null}
        loading={prepDialog ? busyOrderIds.has(prepDialog.order.id) : false}
        onClose={() => setPrepDialog(null)}
        onConfirmStart={handleConfirmStartPreparing}
        onConfirmAdjust={handleConfirmAdjustTime}
      />

      {/* Reject Order Confirmation Dialog */}
      <RejectOrderDialog
        open={Boolean(rejectOrderTarget)}
        order={rejectOrderTarget}
        loading={rejectOrderTarget ? busyOrderIds.has(rejectOrderTarget.id) : false}
        onClose={() => setRejectOrderTarget(null)}
        onConfirm={handleConfirmReject}
      />

      {/* Printable Order / Kitchen Ticket */}
      <PrintableOrderTicket
        order={printJob?.order ?? null}
        restaurantName={restaurant.name}
        mode={printJob?.mode ?? 'order'}
      />
    </>
  );
}
