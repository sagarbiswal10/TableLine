import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, BarChart3, Plus, Store } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { useAnalyticsData } from '../../hooks/useAnalyticsData';
import { usePermissions } from '../../hooks/usePermissions';
import { useRestaurant } from '../../hooks/useRestaurant';
import { useToast } from '../../hooks/useToast';
import { analyticsService } from '../../services/analyticsService';
import type { AnalyticsDateRangeSelection } from '../../types/models';
import { formatPrice } from '../../utils/currency';
import { AnalyticsHeader } from '../../components/admin/analytics/AnalyticsHeader';
import { CategoryPerformance } from '../../components/admin/analytics/CategoryPerformance';
import { CustomerAnalytics } from '../../components/admin/analytics/CustomerAnalytics';
import { KitchenPerformance } from '../../components/admin/analytics/KitchenPerformance';
import { MenuPerformance } from '../../components/admin/analytics/MenuPerformance';
import { OrderAnalytics } from '../../components/admin/analytics/OrderAnalytics';
import { PeakHours } from '../../components/admin/analytics/PeakHours';
import { SalesOverview } from '../../components/admin/analytics/SalesOverview';
import { TablePerformance } from '../../components/admin/analytics/TablePerformance';
import { KpiCard } from '../../components/admin/dashboard/KpiCard';
import { OrdersChart } from '../../components/admin/dashboard/OrdersChart';
import { SalesChart } from '../../components/admin/dashboard/SalesChart';
import { Button, ButtonLink, EmptyState, Loader } from '../../components/ui';

type AnalyticsTabId =
  | 'overview'
  | 'sales'
  | 'orders'
  | 'menu'
  | 'customers'
  | 'tables'
  | 'kitchen';

interface AnalyticsTabDefinition {
  id: AnalyticsTabId;
  label: string;
  visible: boolean;
}

export function AdminAnalyticsPage() {
  const { memberships, restaurant, loading: restaurantLoading } = useRestaurant();
  const { can } = usePermissions();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [selection, setSelection] = useState<AnalyticsDateRangeSelection>({
    preset: 'last_7_days',
  });

  const canViewSales = can('view_sales');
  const canViewOrders = can('view_orders');
  const canViewMenuPerf = can('view_menu_performance') || canViewSales;
  const canViewCustomers = can('view_customer_analytics');
  const canViewKitchen = can('view_kitchen_analytics');
  const canExport = can('export_reports');

  const tabs = useMemo<AnalyticsTabDefinition[]>(
    () =>
      [
        {
          id: 'overview' as const,
          label: 'Overview',
          visible: canViewSales || canViewMenuPerf || canViewOrders,
        },
        {
          id: 'sales' as const,
          label: 'Sales',
          visible: canViewSales,
        },
        {
          id: 'orders' as const,
          label: 'Orders',
          visible: canViewOrders || canViewSales,
        },
        {
          id: 'menu' as const,
          label: 'Menu Performance',
          visible: canViewMenuPerf,
        },
        {
          id: 'customers' as const,
          label: 'Customers',
          visible: canViewCustomers,
        },
        {
          id: 'tables' as const,
          label: 'Tables',
          visible: canViewSales || canViewOrders,
        },
        {
          id: 'kitchen' as const,
          label: 'Kitchen Performance',
          visible: canViewKitchen,
        },
      ].filter((t) => t.visible),
    [canViewSales, canViewOrders, canViewMenuPerf, canViewCustomers, canViewKitchen]
  );

  const queryTab = searchParams.get('tab') as AnalyticsTabId | null;
  const defaultTabId: AnalyticsTabId = tabs[0]?.id ?? 'kitchen';
  const activeTab: AnalyticsTabId =
    queryTab && tabs.some((t) => t.id === queryTab) ? queryTab : defaultTabId;

  useEffect(() => {
    if (queryTab && !tabs.some((t) => t.id === queryTab) && tabs.length > 0) {
      setSearchParams({ tab: tabs[0].id }, { replace: true });
    }
  }, [queryTab, tabs, setSearchParams]);

  const handleTabSelect = (tabId: AnalyticsTabId) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const {
    dataset,
    range,
    derived,
    loading,
    refreshing,
    error,
    refresh,
  } = useAnalyticsData({
    restaurant,
    selection,
    enabled: Boolean(restaurant && tabs.length > 0),
    includeCatalog: canViewMenuPerf,
  });

  if (restaurantLoading) {
    return <Loader label="Loading analytics workspace…" />;
  }

  if (memberships.length === 0 || !restaurant) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <EmptyState
          icon={<Store className="h-5 w-5" />}
          title="No restaurant selected"
          description="Create or select a restaurant tenant to inspect sales, orders, menu performance, and kitchen metrics."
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

  if (tabs.length === 0) {
    return (
      <div className="max-w-xl mx-auto py-10">
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="Analytics access restricted"
          description="Your current role does not have permission to view analytics reports. Contact the restaurant owner or admin for access."
        />
      </div>
    );
  }

  const handleExportOrders = () => {
    if (!dataset) return;
    analyticsService.exportOrdersReport(restaurant.slug, dataset.orders, range);
    toast.success('Orders CSV exported', `${dataset.orders.length} orders included.`);
  };

  const handleExportSales = () => {
    if (!dataset) return;
    analyticsService.exportSalesReport(restaurant.slug, dataset.orders, range);
    toast.success('Sales CSV exported', `Daily breakdown for ${range.label}.`);
  };

  const handleExportMenu = () => {
    if (!derived) return;
    analyticsService.exportMenuReport(restaurant.slug, derived.menu.allItems, range);
    toast.success(
      'Menu Performance CSV exported',
      `${derived.menu.allItems.length} menu items included.`
    );
  };

  const handlePrint = () => {
    window.print();
  };

  const sales = derived?.dashboard.sales;
  const cmp = derived?.dashboard.comparisons;
  const hasAnyOrders = (dataset?.orders.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        restaurantName={restaurant.name}
        selection={selection}
        onSelectionChange={setSelection}
        range={range}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        canExportOrders={canExport && canViewOrders}
        canExportSales={canExport && canViewSales}
        canExportMenu={canExport && canViewMenuPerf}
        onExportOrders={handleExportOrders}
        onExportSales={handleExportSales}
        onExportMenu={handleExportMenu}
        onPrint={handlePrint}
        truncated={dataset?.truncated}
      />

      {/* Section Tabs (Strictly RBAC Filtered) */}
      <div className="no-print border-b border-zinc-200 overflow-x-auto">
        <nav aria-label="Analytics report sections" className="flex items-center gap-1 min-w-max">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabSelect(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={[
                  'relative px-3.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                  active
                    ? 'text-emerald-800 border-b-2 border-emerald-700'
                    : 'text-zinc-600 hover:text-zinc-900 border-b-2 border-transparent',
                ].join(' ')}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Error State with Retry */}
      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Unable to load analytics.</p>
              <p className="mt-0.5 text-rose-800">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void refresh()}>
            Retry
          </Button>
        </div>
      )}

      {/* Honest Empty Banner when zero orders exist in range */}
      {!loading && !error && !hasAnyOrders && activeTab === 'overview' && (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-white px-6 py-8 text-center">
          <p className="text-sm font-semibold text-zinc-900">No order data yet.</p>
          <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
            No orders were recorded for {range.label}. Once guests place dine-in orders through your QR menu, sales, menu performance, peak hours, and kitchen metrics will populate here automatically.
          </p>
        </div>
      )}

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              canViewSales ? 'xl:grid-cols-5' : 'xl:grid-cols-3'
            } gap-4`}
          >
            {canViewSales && (
              <KpiCard
                label="Completed Revenue"
                value={formatPrice(sales?.completedRevenue ?? 0, restaurant.currency)}
                tooltip="Completed orders only. Excludes cancelled and in-progress orders."
                comparison={cmp?.completedRevenue}
                loading={loading}
              />
            )}
            <KpiCard
              label="Total Orders"
              value={String(sales?.totalOrders ?? 0)}
              comparison={cmp?.totalOrders}
              loading={loading}
            />
            <KpiCard
              label="Completed Orders"
              value={String(sales?.completedOrders ?? 0)}
              comparison={cmp?.completedOrders}
              loading={loading}
            />
            <KpiCard
              label="Cancelled Orders"
              value={String(sales?.cancelledOrders ?? 0)}
              comparison={cmp?.cancelledOrders}
              invertTrend
              loading={loading}
            />
            {canViewSales && (
              <KpiCard
                label="Average Order Value"
                value={formatPrice(sales?.averageOrderValue ?? 0, restaurant.currency)}
                tooltip="Completed Revenue divided by Completed Orders."
                comparison={cmp?.averageOrderValue}
                loading={loading}
              />
            )}
          </div>

          <div className={`grid grid-cols-1 ${canViewSales ? 'xl:grid-cols-2' : ''} gap-4`}>
            {canViewSales && (
              <SalesChart
                buckets={derived?.dashboard.timeSeries ?? []}
                currency={restaurant.currency}
                granularity={range.granularity}
                loading={loading}
              />
            )}
            <OrdersChart
              buckets={derived?.dashboard.timeSeries ?? []}
              granularity={range.granularity}
              loading={loading}
            />
          </div>

          {canViewMenuPerf && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <MenuPerformance
                menu={derived?.menu ?? null}
                categories={derived?.categories ?? []}
                currency={restaurant.currency}
                loading={loading}
                compact
                headerAction={
                  <button
                    type="button"
                    onClick={() => handleTabSelect('menu')}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer no-print"
                  >
                    Full Menu Report →
                  </button>
                }
              />
              <CategoryPerformance
                categories={derived?.categories ?? []}
                currency={restaurant.currency}
                loading={loading}
                compact
              />
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className={canViewKitchen ? 'xl:col-span-2' : 'xl:col-span-3'}>
              <PeakHours
                peakHours={derived?.peakHours ?? null}
                currency={restaurant.currency}
                timeZone={range.timeZone}
                loading={loading}
                showRevenue={canViewSales}
              />
            </div>
            {canViewKitchen && (
              <KitchenPerformance
                kitchen={derived?.kitchen ?? null}
                loading={loading}
                compact
                headerAction={
                  <button
                    type="button"
                    onClick={() => handleTabSelect('kitchen')}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer no-print"
                  >
                    Details →
                  </button>
                }
              />
            )}
          </div>
        </div>
      )}

      {activeTab === 'sales' && canViewSales && (
        <SalesOverview
          summary={derived?.dashboard ?? null}
          currency={restaurant.currency}
          granularity={range.granularity}
          loading={loading}
        />
      )}

      {activeTab === 'orders' && (canViewOrders || canViewSales) && (
        <OrderAnalytics
          breakdown={derived?.ordersBreakdown ?? null}
          orders={dataset?.orders ?? []}
          currency={restaurant.currency}
          loading={loading}
          canViewTotals={canViewSales}
        />
      )}

      {activeTab === 'menu' && canViewMenuPerf && (
        <div className="space-y-6">
          <MenuPerformance
            menu={derived?.menu ?? null}
            categories={derived?.categories ?? []}
            currency={restaurant.currency}
            loading={loading}
          />
          <CategoryPerformance
            categories={derived?.categories ?? []}
            currency={restaurant.currency}
            loading={loading}
          />
        </div>
      )}

      {activeTab === 'customers' && canViewCustomers && (
        <CustomerAnalytics
          customers={derived?.customers ?? null}
          currency={restaurant.currency}
          loading={loading}
        />
      )}

      {activeTab === 'tables' && (canViewSales || canViewOrders) && (
        <TablePerformance
          tablePerformance={derived?.tables ?? null}
          currency={restaurant.currency}
          loading={loading}
        />
      )}

      {activeTab === 'kitchen' && canViewKitchen && (
        <KitchenPerformance
          kitchen={derived?.kitchen ?? null}
          loading={loading}
        />
      )}
    </div>
  );
}
