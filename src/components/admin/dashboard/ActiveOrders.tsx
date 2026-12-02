import { Link } from 'react-router-dom';
import { ArrowRight, ChefHat, Clock } from 'lucide-react';
import { OrderStatus } from '../../../constants/roles';
import { ROUTES } from '../../../constants/routes';
import type { LiveOperationalSnapshot } from '../../../utils/analyticsEngine';

export interface ActiveOrdersProps {
  snapshot: LiveOperationalSnapshot;
  loading?: boolean;
  canAccessKitchen?: boolean;
}

const LIVE_BUCKETS: {
  status: OrderStatus;
  label: string;
  key: keyof Pick<LiveOperationalSnapshot, 'pending' | 'confirmed' | 'preparing' | 'ready'>;
  accentText: string;
}[] = [
  { status: OrderStatus.PENDING, label: 'Pending', key: 'pending', accentText: 'text-amber-700' },
  {
    status: OrderStatus.CONFIRMED,
    label: 'Confirmed',
    key: 'confirmed',
    accentText: 'text-zinc-900',
  },
  {
    status: OrderStatus.PREPARING,
    label: 'Preparing',
    key: 'preparing',
    accentText: 'text-emerald-800',
  },
  { status: OrderStatus.READY, label: 'Ready', key: 'ready', accentText: 'text-emerald-700' },
];

export function ActiveOrders({
  snapshot,
  loading = false,
  canAccessKitchen = false,
}: ActiveOrdersProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 print-card-avoid-break">
      {/* Real-time Active Orders Pipeline */}
      <div className="lg:col-span-2 rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">Live Active Orders</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Real-time operational queue · Click any status to filter live orders
            </p>
          </div>
          <Link
            to={ROUTES.ADMIN_ORDERS}
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 no-print"
          >
            <span>Open Orders</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {LIVE_BUCKETS.map((item) => {
            const count = snapshot[item.key];
            return (
              <Link
                key={item.status}
                to={`${ROUTES.ADMIN_ORDERS}?status=${item.status}`}
                className="group rounded-lg border border-zinc-200 bg-zinc-50/70 px-3.5 py-3 transition-colors hover:border-emerald-700/50 hover:bg-white focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-600">{item.label}</span>
                  <ArrowRight
                    className="h-3 w-3 text-zinc-300 group-hover:text-emerald-700 transition-transform group-hover:translate-x-0.5 no-print"
                    aria-hidden="true"
                  />
                </div>
                {loading ? (
                  <div className="mt-2 h-7 w-10 rounded bg-zinc-200/70 animate-pulse" />
                ) : (
                  <p
                    className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                      count > 0 ? item.accentText : 'text-zinc-400'
                    }`}
                  >
                    {count}
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Live Kitchen Status Panel */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-zinc-900">Live Kitchen Status</h3>
            <ChefHat className="h-4 w-4 text-zinc-400" aria-hidden="true" />
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            Real-time prep timers computed in memory
          </p>

          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
              <span className="text-xs text-zinc-600">Preparing Now</span>
              {loading ? (
                <span className="h-5 w-12 rounded bg-zinc-100 animate-pulse" />
              ) : (
                <span className="font-mono text-base font-semibold text-zinc-900 tabular-nums">
                  {snapshot.preparingNow}{' '}
                  <span className="font-sans text-xs font-normal text-zinc-500">
                    {snapshot.preparingNow === 1 ? 'order' : 'orders'}
                  </span>
                </span>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
                <Clock className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                Average Time Remaining
              </span>
              {loading ? (
                <span className="h-5 w-16 rounded bg-zinc-100 animate-pulse" />
              ) : (
                <span className="font-mono text-base font-semibold text-zinc-900 tabular-nums">
                  {snapshot.averageTimeRemainingMinutes !== null
                    ? `${snapshot.averageTimeRemainingMinutes} min`
                    : '—'}
                </span>
              )}
            </div>
          </div>
        </div>

        {canAccessKitchen && (
          <div className="mt-4 pt-3 border-t border-zinc-100 no-print">
            <Link
              to={ROUTES.ADMIN_KITCHEN}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-900 hover:text-emerald-700"
            >
              <span>Open Kitchen Display</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
