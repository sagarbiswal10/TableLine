import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BellRing,
  CheckCircle2,
  Flame,
  Inbox,
  Maximize2,
  Minimize2,
  PauseCircle,
  PlayCircle,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import type { Order } from '../../types/models';
import { sortOrdersForQueue, type OrderSortOrder } from '../../utils/orderLifecycle';
import { KitchenColumn } from './KitchenColumn';
import { KitchenOrderCard } from './KitchenOrderCard';

export interface KitchenBoardProps {
  restaurantName: string;
  orders: Order[];
  busyOrderIds: ReadonlySet<string>;
  soundEnabled: boolean;
  onToggleSound: () => void;
  sortOrder: OrderSortOrder;
  onToggleSortOrder: () => void;
  isFullScreen: boolean;
  onToggleFullScreen: () => void;
  onOpenSettings: () => void;
  newOrderCount: number;
  latestNewOrderNumber: string | null;
  onDismissNewOrderAlert: () => void;
  onAccept: (order: Order) => void;
  onReject: (order: Order) => void;
  onStartPreparing: (order: Order) => void;
  onQuickExtend: (order: Order, extraMinutes: number) => void;
  onAdjustTime: (order: Order) => void;
  onMarkReady: (order: Order) => void;
  onComplete: (order: Order) => void;
  onPrintTicket: (order: Order) => void;
  canPauseOrdering?: boolean;
  orderingPaused?: boolean;
  pausingOrdering?: boolean;
  onToggleOrderingPause?: () => void;
}

type KitchenMobileTab = 'new' | 'preparing' | 'ready';

export function KitchenBoard({
  restaurantName,
  orders,
  busyOrderIds,
  soundEnabled,
  onToggleSound,
  sortOrder,
  onToggleSortOrder,
  isFullScreen,
  onToggleFullScreen,
  onOpenSettings,
  newOrderCount,
  latestNewOrderNumber,
  onDismissNewOrderAlert,
  onAccept,
  onReject,
  onStartPreparing,
  onQuickExtend,
  onAdjustTime,
  onMarkReady,
  onComplete,
  onPrintTicket,
  canPauseOrdering = false,
  orderingPaused = false,
  pausingOrdering = false,
  onToggleOrderingPause,
}: KitchenBoardProps) {
  const [mobileTab, setMobileTab] = useState<KitchenMobileTab>('new');

  const { pendingOrders, confirmedOrders, newColumnOrders, preparingOrders, readyOrders } =
    useMemo(() => {
      const seen = new Set<string>();
      const pending: Order[] = [];
      const confirmed: Order[] = [];
      const preparing: Order[] = [];
      const ready: Order[] = [];

      for (const order of orders) {
        if (seen.has(order.id)) continue;
        seen.add(order.id);
        if (order.status === OrderStatus.PENDING) pending.push(order);
        else if (order.status === OrderStatus.CONFIRMED) confirmed.push(order);
        else if (order.status === OrderStatus.PREPARING) preparing.push(order);
        else if (order.status === OrderStatus.READY) ready.push(order);
      }

      const sortedPending = sortOrdersForQueue(pending, sortOrder);
      const sortedConfirmed = sortOrdersForQueue(confirmed, sortOrder);
      const sortedPreparing = sortOrdersForQueue(preparing, sortOrder, {
        prioritizePreparingUrgency: true,
      });
      const sortedReady = sortOrdersForQueue(ready, sortOrder);

      return {
        pendingOrders: sortedPending,
        confirmedOrders: sortedConfirmed,
        newColumnOrders: [...sortedPending, ...sortedConfirmed],
        preparingOrders: sortedPreparing,
        readyOrders: sortedReady,
      };
    }, [orders, sortOrder]);

  return (
    <div className="space-y-5">
      {/* New Order Live Visual Alert Banner */}
      {newOrderCount > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/70 bg-amber-500/20 px-4 py-3.5 text-amber-100"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-zinc-950 shrink-0">
              <BellRing className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-extrabold uppercase tracking-wider text-amber-300">
                NEW ORDER{newOrderCount > 1 ? `S (${newOrderCount})` : ''}
              </p>
              <p className="text-xs text-amber-100">
                {latestNewOrderNumber
                  ? `Order ${latestNewOrderNumber} just arrived and is waiting for acceptance.`
                  : 'New customer order arrived and is waiting for acceptance.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissNewOrderAlert}
            aria-label="Dismiss new order alert"
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-950/60 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-900/80 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dismiss</span>
          </button>
        </div>
      )}

      {/* High-Visibility Operational Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Kitchen Display
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">{restaurantName}</p>
          </div>

          {/* Live Active Counters */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 tabular-nums">
              Pending: {pendingOrders.length}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-300 tabular-nums">
              Accepted: {confirmedOrders.length}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/40 bg-orange-500/10 px-3 py-1.5 text-xs font-bold text-orange-300 tabular-nums">
              Preparing: {preparingOrders.length}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300 tabular-nums">
              Ready: {readyOrders.length}
            </span>
          </div>
        </div>

        {/* Fast Touch Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {canPauseOrdering && onToggleOrderingPause && (
            <button
              type="button"
              disabled={pausingOrdering}
              onClick={onToggleOrderingPause}
              className={[
                'min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60',
                orderingPaused
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800',
              ].join(' ')}
            >
              {orderingPaused ? (
                <>
                  <PlayCircle className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>Resume Ordering</span>
                </>
              ) : (
                <>
                  <PauseCircle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <span>Pause Ordering</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSortOrder}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            <ArrowUpDown className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            <span>{sortOrder === 'oldest' ? 'Oldest First' : 'Newest First'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute new order sound' : 'Enable new order sound'}
            className={[
              'min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors',
              soundEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:bg-zinc-800',
            ].join(' ')}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Sound {soundEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Kitchen settings"
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            <Settings className="h-4 w-4 text-zinc-400" aria-hidden="true" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullScreen}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700 cursor-pointer"
          >
            {isFullScreen ? (
              <>
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
                <span>Exit Full Screen</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
                <span>Full Screen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile / Small Tablet Tab Switcher (< lg) */}
      <div className="lg:hidden space-y-4">
        <div
          role="tablist"
          aria-label="Kitchen lanes"
          className="grid grid-cols-3 gap-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'new'}
            onClick={() => setMobileTab('new')}
            className={[
              'min-h-[46px] rounded-xl px-2 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer',
              mobileTab === 'new'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-300 hover:bg-zinc-800',
            ].join(' ')}
          >
            New ({newColumnOrders.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'preparing'}
            onClick={() => setMobileTab('preparing')}
            className={[
              'min-h-[46px] rounded-xl px-2 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer',
              mobileTab === 'preparing'
                ? 'bg-orange-500 text-zinc-950'
                : 'text-zinc-300 hover:bg-zinc-800',
            ].join(' ')}
          >
            Preparing ({preparingOrders.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'ready'}
            onClick={() => setMobileTab('ready')}
            className={[
              'min-h-[46px] rounded-xl px-2 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer',
              mobileTab === 'ready'
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-300 hover:bg-zinc-800',
            ].join(' ')}
          >
            Ready ({readyOrders.length})
          </button>
        </div>

        <div className="space-y-4">
          {(mobileTab === 'new'
            ? newColumnOrders
            : mobileTab === 'preparing'
            ? preparingOrders
            : readyOrders
          ).map((order) => (
            <KitchenOrderCard
              key={order.id}
              order={order}
              busy={busyOrderIds.has(order.id)}
              onAccept={onAccept}
              onReject={onReject}
              onStartPreparing={onStartPreparing}
              onQuickExtend={onQuickExtend}
              onAdjustTime={onAdjustTime}
              onMarkReady={onMarkReady}
              onComplete={onComplete}
              onPrintTicket={onPrintTicket}
            />
          ))}

          {((mobileTab === 'new' && newColumnOrders.length === 0) ||
            (mobileTab === 'preparing' && preparingOrders.length === 0) ||
            (mobileTab === 'ready' && readyOrders.length === 0)) && (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 px-6 py-12 text-center text-sm text-zinc-400">
              No active tickets in this column.
            </div>
          )}
        </div>
      </div>

      {/* Desktop / Landscape Tablet 3-Column Kitchen Board */}
      <div className="hidden lg:grid lg:grid-cols-3 gap-5 items-start">
        <KitchenColumn
          title="NEW & ACCEPTED"
          subtitle="Pending approval or ready to cook"
          count={newColumnOrders.length}
          icon={<Inbox className="h-5 w-5 text-amber-400 shrink-0" aria-hidden="true" />}
          accentBorderClass="border-amber-500/30"
          emptyMessage="Incoming customer orders will appear here automatically."
        >
          {newColumnOrders.map((order) => (
            <KitchenOrderCard
              key={order.id}
              order={order}
              busy={busyOrderIds.has(order.id)}
              onAccept={onAccept}
              onReject={onReject}
              onStartPreparing={onStartPreparing}
              onQuickExtend={onQuickExtend}
              onAdjustTime={onAdjustTime}
              onMarkReady={onMarkReady}
              onComplete={onComplete}
              onPrintTicket={onPrintTicket}
            />
          ))}
        </KitchenColumn>

        <KitchenColumn
          title="PREPARING"
          subtitle="Sorted by least time remaining"
          count={preparingOrders.length}
          icon={<Flame className="h-5 w-5 text-orange-400 shrink-0" aria-hidden="true" />}
          accentBorderClass="border-orange-500/30"
          emptyMessage="Click Start Preparing on an accepted order to begin its countdown."
        >
          {preparingOrders.map((order) => (
            <KitchenOrderCard
              key={order.id}
              order={order}
              busy={busyOrderIds.has(order.id)}
              onAccept={onAccept}
              onReject={onReject}
              onStartPreparing={onStartPreparing}
              onQuickExtend={onQuickExtend}
              onAdjustTime={onAdjustTime}
              onMarkReady={onMarkReady}
              onComplete={onComplete}
              onPrintTicket={onPrintTicket}
            />
          ))}
        </KitchenColumn>

        <KitchenColumn
          title="READY"
          subtitle="Plated and ready for table delivery"
          count={readyOrders.length}
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />}
          accentBorderClass="border-emerald-500/30"
          emptyMessage="Orders marked ready will wait here until served and completed."
        >
          {readyOrders.map((order) => (
            <KitchenOrderCard
              key={order.id}
              order={order}
              busy={busyOrderIds.has(order.id)}
              onAccept={onAccept}
              onReject={onReject}
              onStartPreparing={onStartPreparing}
              onQuickExtend={onQuickExtend}
              onAdjustTime={onAdjustTime}
              onMarkReady={onMarkReady}
              onComplete={onComplete}
              onPrintTicket={onPrintTicket}
            />
          ))}
        </KitchenColumn>
      </div>
    </div>
  );
}
