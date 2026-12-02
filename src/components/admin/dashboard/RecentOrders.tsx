import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList } from 'lucide-react';
import { ROUTES } from '../../../constants/routes';
import type { Order } from '../../../types/models';
import { formatPrice } from '../../../utils/currency';
import { toEpochMs } from '../../../utils/orderLifecycle';
import { OrderStatusBadge } from '../OrderStatusBadge';

function formatOrderAge(epochMs: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - epochMs) / 60_000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(epochMs).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export interface RecentOrdersProps {
  orders: readonly Order[];
  currency: string;
  loading?: boolean;
  canViewOrders?: boolean;
}

export function RecentOrders({
  orders,
  currency,
  loading = false,
  canViewOrders = true,
}: RecentOrdersProps) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white print-card-avoid-break">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">Recent Orders</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Latest orders placed at your restaurant
          </p>
        </div>
        {canViewOrders && (
          <Link
            to={ROUTES.ADMIN_ORDERS}
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap no-print"
          >
            <span>View All Orders</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>

      {loading ? (
        <div className="divide-y divide-zinc-100 px-5 py-2">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center justify-between py-3.5">
              <div className="space-y-1.5">
                <div className="h-3.5 w-28 rounded bg-zinc-100 animate-pulse" />
                <div className="h-3 w-40 rounded bg-zinc-100 animate-pulse" />
              </div>
              <div className="h-4 w-16 rounded bg-zinc-100 animate-pulse" />
            </div>
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
          <ClipboardList className="h-5 w-5 text-zinc-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-zinc-800">No order data yet.</p>
          <p className="mt-1 text-xs text-zinc-500 max-w-sm">
            Orders placed from your table QR menus will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 pl-5 pr-3">Order</th>
                <th className="py-2.5 px-3">Table</th>
                <th className="py-2.5 px-3">Items</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Placed</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-sm">
              {orders.map((order) => {
                const createdMs = toEpochMs(order.createdAt);
                const itemQty = (order.items || []).reduce(
                  (acc, i) => acc + (Number.isFinite(i.quantity) ? i.quantity : 0),
                  0
                );
                return (
                  <tr key={order.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="py-3 pl-5 pr-3 font-mono text-xs font-semibold text-zinc-900 whitespace-nowrap">
                      #{order.orderNumber}
                    </td>
                    <td className="py-3 px-3 text-xs text-zinc-700 whitespace-nowrap">
                      {typeof order.tableNumber === 'number'
                        ? `Table ${order.tableNumber}`
                        : 'Counter'}
                    </td>
                    <td className="py-3 px-3 text-xs text-zinc-600 whitespace-nowrap">
                      {itemQty} {itemQty === 1 ? 'item' : 'items'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="py-3 px-3 text-xs text-zinc-500 whitespace-nowrap">
                      {createdMs !== null ? formatOrderAge(createdMs) : '—'}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono text-xs font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                      {formatPrice(order.total, currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
