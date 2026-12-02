import { useCallback, useEffect, useMemo, useState } from 'react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { ArrowLeft, ClipboardList, RefreshCw } from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import { ROUTES } from '../../constants/routes';
import { useActiveRestaurant } from '../../hooks/useActiveRestaurant';
import { orderService } from '../../services/orderService';
import type { Order } from '../../types/models';
import { formatPrice } from '../../utils/currency';
import {
  filterOrders,
  formatOrderDateTime,
  type DatePreset,
} from '../../utils/orderLifecycle';
import { OrderDetails } from '../../components/admin/OrderDetails';
import { OrderFilters } from '../../components/admin/OrderFilters';
import { OrderStatusBadge } from '../../components/admin/OrderStatusBadge';
import { PrintableOrderTicket } from '../../components/admin/PrintableOrderTicket';
import { Button, ButtonLink, EmptyState, ErrorState, Loader } from '../../components/ui';

const PAGE_SIZE = 25;

export function AdminOrderHistoryPage() {
  const { restaurantId, restaurant, loading: restaurantLoading } = useActiveRestaurant();

  const [orders, setOrders] = useState<Order[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [tableFilter, setTableFilter] = useState<'ALL' | string>('ALL');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customDate, setCustomDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  // Drawer & Print
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [printJob, setPrintJob] = useState<{
    order: Order;
    mode: 'order' | 'kitchen';
  } | null>(null);

  useEffect(() => {
    if (!printJob) return;
    const id = window.setTimeout(() => window.print(), 80);
    const handleAfterPrint = () => setPrintJob(null);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printJob]);

  const loadFirstPage = useCallback(async () => {
    if (!restaurantId) {
      setOrders([]);
      setLastDoc(null);
      setHasMore(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const page = await orderService.getOrders(restaurantId, {
        pageSize: PAGE_SIZE,
        status: statusFilter,
        datePreset,
        customDate,
      });
      setOrders(page.orders);
      setLastDoc(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load order history. Check your connection.'
      );
    } finally {
      setLoading(false);
    }
  }, [restaurantId, statusFilter, datePreset, customDate]);

  useEffect(() => {
    void loadFirstPage();
  }, [loadFirstPage]);

  const handleLoadMore = async () => {
    if (!restaurantId || !lastDoc || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = await orderService.getOrders(restaurantId, {
        pageSize: PAGE_SIZE,
        cursor: lastDoc,
        status: statusFilter,
        datePreset,
        customDate,
      });
      setOrders((prev) => {
        const seen = new Set(prev.map((o) => o.id));
        const uniqueNext = nextPage.orders.filter((o) => !seen.has(o.id));
        return [...prev, ...uniqueNext];
      });
      setLastDoc(nextPage.lastDoc);
      setHasMore(nextPage.hasMore);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load more orders. Check your connection.'
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const availableTables = useMemo(() => {
    const set = new Set<number>();
    for (const o of orders) {
      if (o.tableNumber !== null) set.add(o.tableNumber);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [orders]);

  const visibleOrders = useMemo(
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

  const currency = restaurant?.currency || orders[0]?.currency || 'INR';

  if (restaurantLoading) {
    return <Loader label="Loading restaurant workspace…" />;
  }

  if (!restaurantId || !restaurant) {
    return (
      <EmptyState
        icon={<ClipboardList className="h-6 w-6" />}
        title="No restaurant selected"
        description="Select or create a restaurant to browse historical orders."
        action={<ButtonLink to={ROUTES.ONBOARDING}>Create Restaurant</ButtonLink>}
      />
    );
  }

  return (
    <>
      <div className="no-print space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ButtonLink
                to={ROUTES.ADMIN_ORDERS}
                variant="ghost"
                size="sm"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                className="-ml-2"
              >
                Live Orders
              </ButtonLink>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-zinc-900">
              Order History
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              Paginated archive of completed, cancelled, and active orders for {restaurant.name}.
            </p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void loadFirstPage()}
            disabled={loading}
          >
            Refresh
          </Button>
        </div>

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
          includeAllDateOption
        />

        {error ? (
          <ErrorState
            title="Could not load order history"
            message={error}
            onRetry={() => void loadFirstPage()}
          />
        ) : loading ? (
          <Loader label="Loading order history…" />
        ) : visibleOrders.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No orders found"
            description="Orders placed by customers will appear here. Try adjusting your date or status filters."
          />
        ) : (
          <div className="space-y-4">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-hidden rounded-2xl border border-zinc-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      <th className="px-4 py-3">Order Number</th>
                      <th className="px-4 py-3">Date &amp; Time</th>
                      <th className="px-4 py-3">Table</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Items</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-sm">
                    {visibleOrders.map((order) => {
                      const itemCount = order.items.reduce((s, i) => s + i.quantity, 0);
                      return (
                        <tr
                          key={order.id}
                          onClick={() => setSelectedOrder(order)}
                          className="hover:bg-zinc-50/90 transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-3.5 font-mono font-bold text-zinc-900 whitespace-nowrap">
                            {order.orderNumber}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-zinc-600 whitespace-nowrap">
                            {formatOrderDateTime(order.createdAt)}
                          </td>
                          <td className="px-4 py-3.5 text-zinc-800 whitespace-nowrap">
                            {order.tableNumber !== null ? `Table ${order.tableNumber}` : 'Dine-In'}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-medium text-zinc-900">{order.customer.name}</p>
                            <p className="font-mono text-xs text-zinc-500">
                              {order.customer.phone}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-zinc-700 whitespace-nowrap tabular-nums">
                            {itemCount} {itemCount === 1 ? 'item' : 'items'}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-bold text-zinc-900 whitespace-nowrap tabular-nums">
                            {formatPrice(order.total, order.currency || currency)}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <OrderStatusBadge status={order.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden space-y-3">
              {visibleOrders.map((order) => {
                const itemCount = order.items.reduce((s, i) => s + i.quantity, 0);
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="w-full rounded-xl border border-zinc-200 bg-white p-4 text-left space-y-2.5 hover:border-zinc-300 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-zinc-900">
                        {order.orderNumber}
                      </span>
                      <OrderStatusBadge status={order.status} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-zinc-600">
                      <span>
                        {order.tableNumber !== null ? `Table ${order.tableNumber}` : 'Dine-In'} ·{' '}
                        {order.customer.name}
                      </span>
                      <span className="font-mono">
                        {formatOrderDateTime(order.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-zinc-100 pt-2 text-sm">
                      <span className="text-xs text-zinc-500">
                        {itemCount} {itemCount === 1 ? 'item' : 'items'}
                      </span>
                      <span className="font-mono font-bold text-zinc-900 tabular-nums">
                        {formatPrice(order.total, order.currency || currency)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {hasMore && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="secondary"
                  loading={loadingMore}
                  onClick={() => void handleLoadMore()}
                >
                  Load More Orders
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <OrderDetails
        order={selectedOrder}
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        onPrintOrder={(order) => setPrintJob({ order, mode: 'order' })}
        onPrintKitchenTicket={(order) => setPrintJob({ order, mode: 'kitchen' })}
      />

      <PrintableOrderTicket
        order={printJob?.order ?? null}
        restaurantName={restaurant.name}
        mode={printJob?.mode ?? 'order'}
      />
    </>
  );
}
