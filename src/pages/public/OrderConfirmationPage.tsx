import { useEffect } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ReceiptText, RefreshCw } from 'lucide-react';
import { OrderStatus } from '../../constants/roles';
import { buildCustomerMenuPath, ROUTES } from '../../constants/routes';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useOrder } from '../../hooks/useOrder';
import { useTheme } from '../../hooks/useTheme';
import { orderService } from '../../services/orderService';
import type { PublicOrderView } from '../../types/models';
import { getButtonRadiusClass } from '../../utils/themeUtils';
import { OfflineBanner } from '../../components/customer/OfflineBanner';
import { OrderSummary } from '../../components/customer/OrderSummary';
import { OrderTracking } from '../../components/customer/OrderTracking';

function OrderTrackingSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 sm:px-6 sm:py-12"
      aria-busy="true"
      aria-label="Loading live order status"
    >
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 text-center space-y-4">
        <div className="mx-auto h-14 w-14 animate-pulse rounded-full bg-zinc-200" />
        <div className="mx-auto h-3 w-24 animate-pulse rounded bg-zinc-200" />
        <div className="mx-auto h-7 w-60 animate-pulse rounded bg-zinc-200" />
        <div className="mx-auto h-16 w-44 animate-pulse rounded-2xl bg-zinc-100" />
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3">
        <div className="h-4 w-32 animate-pulse rounded bg-zinc-200" />
        <div className="h-10 w-full animate-pulse rounded-xl bg-zinc-100" />
        <div className="h-10 w-full animate-pulse rounded-xl bg-zinc-100" />
      </div>
    </div>
  );
}

export function OrderConfirmationPage() {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const isOnline = useOnlineStatus();
  const routeState = location.state as {
    initialOrder?: PublicOrderView;
    justPlaced?: boolean;
  } | null;
  const initialOrder = routeState?.initialOrder ?? null;
  const justPlaced = Boolean(routeState?.justPlaced);

  const { status, order, restaurant, syncWarning, errorMessage, retry } = useOrder({
    orderId,
    queryRestaurantId: searchParams.get('r'),
    queryAccessToken: searchParams.get('t'),
    initialOrder,
  });

  const { theme, style } = useTheme(restaurant?.theme);
  const btnRadius = getButtonRadiusClass(theme.buttonStyle);

  // Align client clock with server time so customer & kitchen countdowns stay in sync
  useEffect(() => {
    void orderService.syncServerClockOffset();
  }, []);

  useEffect(() => {
    if (order) {
      document.title = `Order ${order.orderNumber} — ${order.restaurantName}`;
    } else {
      document.title = 'Order Tracking — Tableline';
    }
    return () => {
      document.title = 'Tableline — Digital Restaurant Menu & Ordering Platform';
    };
  }, [order]);

  if (status === 'loading') {
    return (
      <div
        style={{
          ...style,
          backgroundColor: 'var(--background-color)',
          color: 'var(--text-color)',
          fontFamily: 'var(--menu-body-font)',
        }}
        className="min-h-screen"
      >
        <OrderTrackingSkeleton />
      </div>
    );
  }

  if (status === 'not-found' || status === 'error' || !order) {
    return (
      <div
        style={{
          ...style,
          backgroundColor: 'var(--background-color)',
          color: 'var(--text-color)',
          fontFamily: 'var(--menu-body-font)',
        }}
        className="flex min-h-screen items-center justify-center px-4 py-12"
      >
        <div
          className="w-full max-w-md rounded-2xl border px-6 py-10 text-center space-y-4"
          style={{
            backgroundColor: 'var(--surface-color)',
            borderColor: 'var(--border-color)',
          }}
        >
          {!isOnline && <OfflineBanner />}

          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: 'var(--surface-muted-color)',
              borderColor: 'var(--border-color)',
            }}
          >
            <ReceiptText
              className="h-5 w-5"
              style={{ color: 'var(--primary-color)' }}
              aria-hidden="true"
            />
          </div>
          <div>
            <h1
              className="text-lg font-bold"
              style={{ fontFamily: 'var(--menu-heading-font)' }}
            >
              {status === 'error' ? 'Unable to load order status.' : 'Order not found'}
            </h1>
            <p
              className="mt-1.5 text-sm leading-relaxed"
              style={{ color: 'var(--muted-text-color)' }}
            >
              {status === 'error'
                ? errorMessage ||
                  'Please check your connection and try again to see live kitchen updates.'
                : 'This order link is invalid or belongs to another browser session. Orders are kept private for your security.'}
            </p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center pt-1">
            {status === 'error' && (
              <button
                type="button"
                onClick={retry}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer ${btnRadius}`}
                style={{
                  backgroundColor: 'var(--primary-color)',
                  color: 'var(--primary-contrast-color)',
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Try Again</span>
              </button>
            )}
            <Link
              to={ROUTES.HOME}
              className={`inline-flex min-h-[44px] items-center justify-center border px-5 py-2.5 text-sm font-semibold ${btnRadius}`}
              style={
                status === 'error'
                  ? {
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-color)',
                    }
                  : {
                      backgroundColor: 'var(--primary-color)',
                      borderColor: 'var(--primary-color)',
                      color: 'var(--primary-contrast-color)',
                    }
              }
            >
              Return to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const menuPath = buildCustomerMenuPath(order.restaurantSlug);

  return (
    <div
      style={{
        ...style,
        backgroundColor: 'var(--background-color)',
        color: 'var(--text-color)',
        fontFamily: 'var(--menu-body-font)',
      }}
      className="min-h-screen flex flex-col"
    >
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <div className="space-y-5">
          {!isOnline && <OfflineBanner />}

          {/* Live Order Status, Preparation Countdown & Progress Timeline */}
          <OrderTracking
            order={order}
            syncWarning={syncWarning}
            buttonRadiusClass={btnRadius}
            timezone={restaurant?.timezone}
            justPlaced={justPlaced}
          />

          {/* Collapsible Snapshot Order Summary */}
          <OrderSummary
            order={order}
            defaultExpanded={
              order.status === OrderStatus.COMPLETED ||
              order.status === OrderStatus.PENDING
            }
          />

          <div className="flex justify-center pt-1">
            <Link
              to={menuPath}
              className={`inline-flex min-h-[46px] items-center justify-center px-6 py-2.5 text-sm font-semibold transition-opacity hover:opacity-95 ${btnRadius}`}
              style={{
                backgroundColor: 'var(--primary-color)',
                color: 'var(--primary-contrast-color)',
              }}
            >
              Back to Menu
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
