import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Copy,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  Store,
} from 'lucide-react';
import { buildCustomerMenuPath, ROUTES } from '../../constants/routes';
import { ROLE_LABELS } from '../../constants/roles';
import { useDashboardAnalytics } from '../../hooks/useDashboardAnalytics';
import { usePermissions } from '../../hooks/usePermissions';
import { useRestaurant } from '../../hooks/useRestaurant';
import { useToast } from '../../hooks/useToast';
import type { AnalyticsDateRangeSelection } from '../../types/models';
import { formatPrice } from '../../utils/currency';
import { getPublicMenuUrl } from '../../services/qrService';
import { RestaurantStatusControl } from '../../components/admin/RestaurantStatusControl';
import { ActiveOrders } from '../../components/admin/dashboard/ActiveOrders';
import { KpiCard } from '../../components/admin/dashboard/KpiCard';
import { OrdersChart } from '../../components/admin/dashboard/OrdersChart';
import { QuickActions } from '../../components/admin/dashboard/QuickActions';
import { RecentOrders } from '../../components/admin/dashboard/RecentOrders';
import { SalesChart } from '../../components/admin/dashboard/SalesChart';
import { CategoryPerformance } from '../../components/admin/analytics/CategoryPerformance';
import { DateRangeSelector } from '../../components/admin/analytics/DateRangeSelector';
import { KitchenPerformance } from '../../components/admin/analytics/KitchenPerformance';
import { MenuPerformance } from '../../components/admin/analytics/MenuPerformance';
import { PeakHours } from '../../components/admin/analytics/PeakHours';
import { Badge, Button, ButtonLink, Card, EmptyState, Loader } from '../../components/ui';

export function AdminDashboardPage() {
  const { memberships, restaurant, membership, loading, saving, togglePublished } =
    useRestaurant();
  const { role: effectiveRole, can } = usePermissions();
  const toast = useToast();

  const [dateSelection, setDateSelection] = useState<AnalyticsDateRangeSelection>({
    preset: 'today',
  });

  const canViewSales = can('view_sales');
  const canViewOrders = can('view_orders');
  const canViewAnalytics = can('view_analytics');
  const canViewMenuPerf = can('view_menu_performance') || canViewSales;
  const canViewKitchenPerf = can('view_kitchen_analytics');
  const canAccessKitchen = can('access_kitchen');

  const {
    range,
    derived,
    loading: analyticsLoading,
    refreshing,
    error: analyticsError,
    refresh,
    liveOrdersLoading,
    liveSnapshot,
    recentOrders,
  } = useDashboardAnalytics({
    restaurant,
    selection: dateSelection,
    canViewAnalytics,
    canViewOrders,
  });

  if (loading) {
    return <Loader label="Loading restaurant workspace…" />;
  }

  if (memberships.length === 0 || !restaurant) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <EmptyState
          icon={<Store className="h-5 w-5" />}
          title="Create your first restaurant"
          description="Set up a restaurant tenant to claim your public QR menu link, manage dishes, and route live orders to your kitchen."
          action={
            <ButtonLink
              to={ROUTES.ONBOARDING}
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Create Restaurant
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const publicMenuPath = buildCustomerMenuPath(restaurant.slug);
  const fullPublicUrl = getPublicMenuUrl(restaurant.slug);

  const handleCopyLink = async () => {
    if (!fullPublicUrl) {
      toast.error(
        'Public URL required',
        'Set VITE_APP_URL to your deployed HTTPS URL before copying your public menu link.'
      );
      return;
    }
    try {
      await navigator.clipboard.writeText(fullPublicUrl);
      toast.success('Menu link copied', fullPublicUrl);
    } catch {
      toast.info('Menu URL', fullPublicUrl);
    }
  };

  const handleTogglePublished = async () => {
    const nextValue = !restaurant.isPublished;
    try {
      await togglePublished(nextValue);
      toast.success(
        nextValue ? 'Restaurant menu published' : 'Restaurant moved to draft',
        nextValue
          ? 'Your public QR menu link is now live.'
          : 'Your public menu is hidden from guests.'
      );
    } catch (err) {
      toast.error(
        'Could not update visibility',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const sales = derived?.dashboard.sales;
  const cmp = derived?.dashboard.comparisons;
  const timeSeries = derived?.dashboard.timeSeries ?? [];
  const isTodayPreset = dateSelection.preset === 'today';

  return (
    <div className="space-y-6">
      {/* Restaurant Tenant Overview Header */}
      <Card padding="md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold tracking-tight text-zinc-900 truncate">
                {restaurant.name}
              </h2>
              <Badge tone={restaurant.isPublished ? 'success' : 'neutral'}>
                {restaurant.isPublished ? 'Published' : 'Draft'}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-500">
              <span className="font-mono">{publicMenuPath}</span>
              <span aria-hidden="true">·</span>
              <span>{restaurant.currency}</span>
              <span aria-hidden="true">·</span>
              <span>{range.timeZone}</span>
              {(effectiveRole || membership) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Role: {ROLE_LABELS[effectiveRole ?? membership!.role]}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            {can('manage_restaurant') && (
              <Button
                variant="secondary"
                size="sm"
                loading={saving}
                onClick={() => void handleTogglePublished()}
                leftIcon={<Globe className="h-3.5 w-3.5" />}
              >
                {restaurant.isPublished ? 'Unpublish' : 'Publish'}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopyLink}
              leftIcon={<Copy className="h-3.5 w-3.5" />}
            >
              Copy menu URL
            </Button>
            <ButtonLink
              to={publicMenuPath}
              variant="primary"
              size="sm"
              rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
            >
              Open Public Menu
            </ButtonLink>
          </div>
        </div>
      </Card>

      {/* Quick Operational Status Control (Open / Paused / Closed) */}
      <RestaurantStatusControl restaurant={restaurant} />

      {/* Role-Gated Quick Actions */}
      <QuickActions restaurant={restaurant} />

      {/* Live Operations Strip (Always Real-Time, Separate from Historical Date Filter) */}
      {(canViewOrders || canAccessKitchen) && (
        <section aria-label="Live operations">
          <ActiveOrders
            snapshot={liveSnapshot}
            loading={liveOrdersLoading}
            canAccessKitchen={canAccessKitchen}
          />
        </section>
      )}

      {/* Historical Analytics Date Range Selector + Refresh */}
      {(canViewAnalytics || canViewOrders) && (
        <section aria-label="Performance overview" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-zinc-900">
                Performance Overview
              </h3>
              <p className="text-xs text-zinc-500">
                {range.label} ({range.startDateKey}
                {range.endDateKey !== range.startDateKey ? ` to ${range.endDateKey}` : ''}) ·{' '}
                {range.timeZone}
              </p>
            </div>
            <div className="no-print flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 min-h-[34px] rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
              {canViewAnalytics && (
                <Link
                  to={ROUTES.ADMIN_ANALYTICS}
                  className="inline-flex items-center gap-1 min-h-[34px] rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap"
                >
                  <span>Full Analytics</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>

          <DateRangeSelector
            value={dateSelection}
            onChange={setDateSelection}
            timeZone={range.timeZone}
            compact
          />

          {/* Error Recovery Banner */}
          {analyticsError && (
            <div
              role="alert"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Unable to load analytics.</p>
                  <p className="mt-0.5 text-rose-800">{analyticsError}</p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => void refresh()}>
                Retry
              </Button>
            </div>
          )}

          {/* Top KPI Summary Cards (Strictly Role-Gated) */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              canViewSales ? 'xl:grid-cols-6' : 'xl:grid-cols-4'
            } gap-4`}
          >
            {canViewSales && (
              <KpiCard
                label={isTodayPreset ? "Today's Sales" : 'Completed Sales'}
                value={formatPrice(sales?.completedRevenue ?? 0, restaurant.currency)}
                tooltip="Sum of order totals for COMPLETED orders in the selected period. Excludes cancelled and in-progress orders."
                comparison={cmp?.completedRevenue}
                loading={analyticsLoading}
              />
            )}

            <KpiCard
              label={isTodayPreset ? "Today's Orders" : 'Total Orders'}
              value={String(sales?.totalOrders ?? 0)}
              tooltip="All orders placed in the selected date range across all statuses."
              comparison={cmp?.totalOrders}
              loading={analyticsLoading}
            />

            <KpiCard
              label="Completed Orders"
              value={String(sales?.completedOrders ?? 0)}
              tooltip="Orders fulfilled and marked COMPLETED."
              comparison={cmp?.completedOrders}
              loading={analyticsLoading}
            />

            <KpiCard
              label="Cancelled Orders"
              value={String(sales?.cancelledOrders ?? 0)}
              tooltip="Orders marked CANCELLED in this period."
              comparison={cmp?.cancelledOrders}
              invertTrend
              loading={analyticsLoading}
            />

            {canViewSales && (
              <KpiCard
                label="Avg Order Value"
                value={formatPrice(sales?.averageOrderValue ?? 0, restaurant.currency)}
                tooltip="Completed Revenue divided by Completed Orders (excludes cancelled orders)."
                comparison={cmp?.averageOrderValue}
                loading={analyticsLoading}
              />
            )}

            <KpiCard
              label="Active Orders"
              value={String(liveSnapshot.totalActive)}
              sublabel="Real-time open queue"
              tooltip="Live count of Pending, Confirmed, Preparing, and Ready orders right now."
              loading={liveOrdersLoading}
            />
          </div>

          {/* Revenue & Order Volume Charts */}
          {(canViewSales || canViewOrders) && (
            <div
              className={`grid grid-cols-1 ${
                canViewSales ? 'xl:grid-cols-2' : ''
              } gap-4`}
            >
              {canViewSales && (
                <SalesChart
                  buckets={timeSeries}
                  currency={restaurant.currency}
                  granularity={range.granularity}
                  loading={analyticsLoading}
                />
              )}
              <OrdersChart
                buckets={timeSeries}
                granularity={range.granularity}
                loading={analyticsLoading}
              />
            </div>
          )}

          {/* Top 5 Selling Items & Category Performance */}
          {canViewMenuPerf && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <MenuPerformance
                menu={derived?.menu ?? null}
                categories={derived?.categories ?? []}
                currency={restaurant.currency}
                loading={analyticsLoading}
                compact
                headerAction={
                  canViewAnalytics ? (
                    <Link
                      to={`${ROUTES.ADMIN_ANALYTICS}?tab=menu`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap no-print"
                    >
                      <span>View All</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  ) : null
                }
              />
              <CategoryPerformance
                categories={derived?.categories ?? []}
                currency={restaurant.currency}
                loading={analyticsLoading}
                compact
                headerAction={
                  canViewAnalytics ? (
                    <Link
                      to={`${ROUTES.ADMIN_ANALYTICS}?tab=menu`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap no-print"
                    >
                      <span>Breakdown</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  ) : null
                }
              />
            </div>
          )}

          {/* Peak Hours & Kitchen Performance */}
          {(canViewSales || canViewOrders || canViewKitchenPerf) && (
            <div
              className={`grid grid-cols-1 ${
                canViewKitchenPerf && (canViewSales || canViewOrders)
                  ? 'xl:grid-cols-3'
                  : ''
              } gap-4`}
            >
              {(canViewSales || canViewOrders) && (
                <div className={canViewKitchenPerf ? 'xl:col-span-2' : ''}>
                  <PeakHours
                    peakHours={derived?.peakHours ?? null}
                    currency={restaurant.currency}
                    timeZone={range.timeZone}
                    loading={analyticsLoading}
                    compact
                    showRevenue={canViewSales}
                  />
                </div>
              )}

              {canViewKitchenPerf && (
                <KitchenPerformance
                  kitchen={derived?.kitchen ?? null}
                  loading={analyticsLoading}
                  compact
                  headerAction={
                    canViewAnalytics ? (
                      <Link
                        to={`${ROUTES.ADMIN_ANALYTICS}?tab=kitchen`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap no-print"
                      >
                        <span>Details</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    ) : null
                  }
                />
              )}
            </div>
          )}

          {/* Recent Orders Feed */}
          {canViewOrders && (
            <RecentOrders
              orders={recentOrders}
              currency={restaurant.currency}
              loading={isTodayPreset ? liveOrdersLoading : analyticsLoading}
              canViewOrders={canViewOrders}
            />
          )}
        </section>
      )}
    </div>
  );
}
