import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ADMIN_ACCESS_ROLES, KITCHEN_ACCESS_ROLES } from '../constants/roles';
import { ROUTES } from '../constants/routes';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { Loader } from '../components/ui/Loader';
import { AdminLayout } from '../layouts/AdminLayout';
import type { Permission } from '../types/models';
import { applyRouteSeoDefaults } from '../utils/seo';
import { ProtectedRoute } from './ProtectedRoute';

// Eagerly keep customer-critical storefront routes fast on mobile QR scan
import { LandingPage } from '../pages/public/LandingPage';
import { CustomerMenuPage } from '../pages/public/CustomerMenuPage';
import { CartPage } from '../pages/public/CartPage';
import { CheckoutPage } from '../pages/public/CheckoutPage';
import { OrderConfirmationPage } from '../pages/public/OrderConfirmationPage';
import { NotFoundPage } from '../pages/public/NotFoundPage';

// Lazy-load Auth, Onboarding, Admin Portal, and Kitchen Display to keep public menu bundle lean
const LoginPage = lazy(() =>
  import('../pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('../pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const CreateRestaurantPage = lazy(() =>
  import('../pages/onboarding/CreateRestaurantPage').then((m) => ({
    default: m.CreateRestaurantPage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import('../pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminAnalyticsPage = lazy(() =>
  import('../pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage }))
);
const AdminMenuPage = lazy(() =>
  import('../pages/admin/AdminMenuPage').then((m) => ({ default: m.AdminMenuPage }))
);
const AdminMenuScannerPage = lazy(() =>
  import('../pages/admin/AdminMenuScannerPage').then((m) => ({
    default: m.AdminMenuScannerPage,
  }))
);
const AdminBrandingPage = lazy(() =>
  import('../pages/admin/AdminBrandingPage').then((m) => ({ default: m.AdminBrandingPage }))
);
const AdminTablesPage = lazy(() =>
  import('../pages/admin/AdminTablesPage').then((m) => ({ default: m.AdminTablesPage }))
);
const AdminOrdersPage = lazy(() =>
  import('../pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminOrderHistoryPage = lazy(() =>
  import('../pages/admin/AdminOrderHistoryPage').then((m) => ({
    default: m.AdminOrderHistoryPage,
  }))
);
const AdminSettingsPage = lazy(() =>
  import('../pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminStaffPage = lazy(() =>
  import('../pages/admin/AdminStaffPage').then((m) => ({ default: m.AdminStaffPage }))
);
const KitchenDisplayPage = lazy(() =>
  import('../pages/kitchen/KitchenDisplayPage').then((m) => ({
    default: m.KitchenDisplayPage,
  }))
);

function AdminShellRoute({
  children,
  requiredPermission,
}: {
  children: React.ReactNode;
  requiredPermission?: Permission;
}) {
  return (
    <ProtectedRoute
      allowedRoles={ADMIN_ACCESS_ROLES}
      requiredPermission={requiredPermission}
    >
      <AdminLayout>{children}</AdminLayout>
    </ProtectedRoute>
  );
}

function RoutedAppShell() {
  const location = useLocation();

  useEffect(() => {
    applyRouteSeoDefaults(location.pathname);
  }, [location.pathname]);

  return (
    <ErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<Loader fullScreen label="Loading…" />}>
        <Routes>
          {/* Public Routes */}
          <Route path={ROUTES.HOME} element={<LandingPage />} />
          <Route path={ROUTES.LOGIN} element={<LoginPage />} />
          <Route path={ROUTES.REGISTER} element={<RegisterPage />} />
          <Route path={ROUTES.CUSTOMER_MENU} element={<CustomerMenuPage />} />
          <Route path={ROUTES.CART} element={<CartPage />} />
          <Route path={ROUTES.CHECKOUT} element={<CheckoutPage />} />
          <Route path={ROUTES.ORDER_CONFIRMATION} element={<OrderConfirmationPage />} />

          {/* Authenticated Onboarding */}
          <Route
            path={ROUTES.ONBOARDING}
            element={
              <ProtectedRoute>
                <CreateRestaurantPage />
              </ProtectedRoute>
            }
          />

          {/* Protected Admin Portal Routes */}
          <Route
            path={ROUTES.ADMIN}
            element={
              <AdminShellRoute requiredPermission="view_dashboard">
                <AdminDashboardPage />
              </AdminShellRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_DASHBOARD}
            element={
              <AdminShellRoute requiredPermission="view_dashboard">
                <AdminDashboardPage />
              </AdminShellRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_ANALYTICS}
            element={
              <ProtectedRoute
                allowedRoles={KITCHEN_ACCESS_ROLES}
                requiredPermission="view_analytics"
              >
                <AdminLayout>
                  <AdminAnalyticsPage />
                </AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_MENU}
            element={
              <AdminShellRoute requiredPermission="view_menu">
                <AdminMenuPage />
              </AdminShellRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_MENU_SCANNER}
            element={
              <AdminShellRoute requiredPermission="manage_menu">
                <AdminMenuScannerPage />
              </AdminShellRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_TABLES}
            element={
              <AdminShellRoute requiredPermission="manage_tables">
                <AdminTablesPage />
              </AdminShellRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_ORDERS}
            element={
              <AdminShellRoute requiredPermission="view_orders">
                <AdminOrdersPage />
              </AdminShellRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_ORDERS_HISTORY}
            element={
              <AdminShellRoute requiredPermission="view_orders">
                <AdminOrderHistoryPage />
              </AdminShellRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_KITCHEN}
            element={
              <ProtectedRoute
                allowedRoles={KITCHEN_ACCESS_ROLES}
                requiredPermission="access_kitchen"
              >
                <KitchenDisplayPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_STAFF}
            element={
              <AdminShellRoute requiredPermission="manage_staff">
                <AdminStaffPage />
              </AdminShellRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_BRANDING}
            element={
              <AdminShellRoute requiredPermission="manage_branding">
                <AdminBrandingPage />
              </AdminShellRoute>
            }
          />
          <Route
            path={ROUTES.ADMIN_SETTINGS}
            element={
              <AdminShellRoute requiredPermission="manage_settings">
                <AdminSettingsPage />
              </AdminShellRoute>
            }
          />

          {/* Protected Kitchen Portal Route */}
          <Route
            path={ROUTES.KITCHEN}
            element={
              <ProtectedRoute
                allowedRoles={KITCHEN_ACCESS_ROLES}
                requiredPermission="access_kitchen"
              >
                <KitchenDisplayPage />
              </ProtectedRoute>
            }
          />

          {/* Fallback Invalid Route */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <RoutedAppShell />
    </BrowserRouter>
  );
}
