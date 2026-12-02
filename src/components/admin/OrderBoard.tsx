import { useMemo, useState } from 'react';
import { BellRing, CheckCheck, CheckCircle2, Flame } from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import type { Order } from '../../types/models';
import { sortOrdersForQueue } from '../../utils/orderLifecycle';
import { OrderCard } from './OrderCard';

export interface OrderBoardProps {
  orders: Order[];
  busyOrderIds: ReadonlySet<string>;
  onSelectOrder: (order: Order) => void;
  onAccept: (order: Order) => void;
  onReject: (order: Order) => void;
  onStartPreparing: (order: Order) => void;
  onAdjustTime: (order: Order) => void;
  onMarkReady: (order: Order) => void;
  onComplete: (order: Order) => void;
}

const BOARD_COLUMNS = [
  {
    status: OrderStatus.PENDING,
    title: 'Pending',
    emptyText: 'No incoming orders waiting for review.',
    accentDot: 'bg-amber-500',
    headerBg: 'bg-amber-50/70 border-amber-200/70',
    icon: BellRing,
    iconColor: 'text-amber-700',
  },
  {
    status: OrderStatus.CONFIRMED,
    title: 'Confirmed',
    emptyText: 'Accepted orders ready to start cooking appear here.',
    accentDot: 'bg-sky-500',
    headerBg: 'bg-sky-50/70 border-sky-200/70',
    icon: CheckCircle2,
    iconColor: 'text-sky-700',
  },
  {
    status: OrderStatus.PREPARING,
    title: 'Preparing',
    emptyText: 'No orders currently cooking.',
    accentDot: 'bg-orange-500',
    headerBg: 'bg-orange-50/70 border-orange-200/70',
    icon: Flame,
    iconColor: 'text-orange-700',
  },
  {
    status: OrderStatus.READY,
    title: 'Ready',
    emptyText: 'Orders ready to serve to tables appear here.',
    accentDot: 'bg-emerald-600',
    headerBg: 'bg-emerald-50/70 border-emerald-200/70',
    icon: CheckCheck,
    iconColor: 'text-emerald-700',
  },
] as const;

type MobileTab = 'PENDING_GROUP' | 'PREPARING' | 'READY';

export function OrderBoard({
  orders,
  busyOrderIds,
  onSelectOrder,
  onAccept,
  onReject,
  onStartPreparing,
  onAdjustTime,
  onMarkReady,
  onComplete,
}: OrderBoardProps) {
  const [mobileTab, setMobileTab] = useState<MobileTab>('PENDING_GROUP');

  // Group strictly by single status so an order can never appear in two columns
  const grouped = useMemo(() => {
    const map: Record<OrderStatus, Order[]> = {
      [OrderStatus.PENDING]: [],
      [OrderStatus.CONFIRMED]: [],
      [OrderStatus.PREPARING]: [],
      [OrderStatus.READY]: [],
      [OrderStatus.COMPLETED]: [],
      [OrderStatus.CANCELLED]: [],
    };
    const seen = new Set<string>();
    for (const order of orders) {
      if (seen.has(order.id)) continue;
      seen.add(order.id);
      if (map[order.status]) {
        map[order.status].push(order);
      }
    }
    return {
      [OrderStatus.PENDING]: sortOrdersForQueue(map[OrderStatus.PENDING], 'oldest'),
      [OrderStatus.CONFIRMED]: sortOrdersForQueue(map[OrderStatus.CONFIRMED], 'oldest'),
      [OrderStatus.PREPARING]: sortOrdersForQueue(map[OrderStatus.PREPARING], 'oldest', {
        prioritizePreparingUrgency: true,
      }),
      [OrderStatus.READY]: sortOrdersForQueue(map[OrderStatus.READY], 'oldest'),
    };
  }, [orders]);

  const pendingAndConfirmedCount =
    grouped[OrderStatus.PENDING].length + grouped[OrderStatus.CONFIRMED].length;

  const mobileOrders = useMemo(() => {
    if (mobileTab === 'PENDING_GROUP') {
      return [...grouped[OrderStatus.PENDING], ...grouped[OrderStatus.CONFIRMED]];
    }
    if (mobileTab === 'PREPARING') return grouped[OrderStatus.PREPARING];
    return grouped[OrderStatus.READY];
  }, [grouped, mobileTab]);

  return (
    <div className="space-y-4">
      {/* Mobile Tabbed View (< md) */}
      <div className="md:hidden space-y-4">
        <div
          role="tablist"
          aria-label="Order status lanes"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-zinc-200 bg-white p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'PENDING_GROUP'}
            onClick={() => setMobileTab('PENDING_GROUP')}
            className={[
              'min-h-[42px] rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer',
              mobileTab === 'PENDING_GROUP'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:bg-zinc-100',
            ].join(' ')}
          >
            Pending ({pendingAndConfirmedCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'PREPARING'}
            onClick={() => setMobileTab('PREPARING')}
            className={[
              'min-h-[42px] rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer',
              mobileTab === 'PREPARING'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:bg-zinc-100',
            ].join(' ')}
          >
            Preparing ({grouped[OrderStatus.PREPARING].length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'READY'}
            onClick={() => setMobileTab('READY')}
            className={[
              'min-h-[42px] rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer',
              mobileTab === 'READY'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:bg-zinc-100',
            ].join(' ')}
          >
            Ready ({grouped[OrderStatus.READY].length})
          </button>
        </div>

        {mobileOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 bg-white px-5 py-10 text-center text-sm text-zinc-500">
            No orders in this stage right now.
          </div>
        ) : (
          <div className="space-y-3">
            {mobileOrders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                busy={busyOrderIds.has(order.id)}
                onSelect={onSelectOrder}
                onAccept={onAccept}
                onReject={onReject}
                onStartPreparing={onStartPreparing}
                onAdjustTime={onAdjustTime}
                onMarkReady={onMarkReady}
                onComplete={onComplete}
              />
            ))}
          </div>
        )}
      </div>

      {/* Tablet (2-column) & Desktop (4-column Kanban) */}
      <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {BOARD_COLUMNS.map((col) => {
          const Icon = col.icon;
          const colOrders = grouped[col.status];
          return (
            <section
              key={col.status}
              aria-label={`${col.title} orders`}
              className="flex flex-col rounded-2xl border border-zinc-200 bg-zinc-100/60 overflow-hidden min-h-[420px]"
            >
              <header
                className={`flex items-center justify-between gap-2 border-b px-4 py-3 ${col.headerBg}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`h-4 w-4 shrink-0 ${col.iconColor}`} aria-hidden="true" />
                  <h2 className="text-sm font-bold text-zinc-900 truncate">{col.title}</h2>
                </div>
                <span className="inline-flex min-w-[26px] items-center justify-center rounded-md bg-white/90 border border-zinc-200 px-2 py-0.5 font-mono text-xs font-bold text-zinc-900 tabular-nums">
                  {colOrders.length}
                </span>
              </header>

              <div className="flex-1 p-3 space-y-3">
                {colOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-200 bg-white/70 px-4 py-10 text-center text-xs text-zinc-500 leading-relaxed">
                    {col.emptyText}
                  </div>
                ) : (
                  colOrders.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      busy={busyOrderIds.has(order.id)}
                      onSelect={onSelectOrder}
                      onAccept={onAccept}
                      onReject={onReject}
                      onStartPreparing={onStartPreparing}
                      onAdjustTime={onAdjustTime}
                      onMarkReady={onMarkReady}
                      onComplete={onComplete}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
