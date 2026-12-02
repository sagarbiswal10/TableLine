import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  ChefHat,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Palette,
  Plus,
  QrCode,
  Settings,
  Store,
  Users,
} from 'lucide-react';
import { ADMIN_NAV_ITEMS, buildCustomerMenuPath, ROUTES } from '../constants/routes';
import { ROLE_LABELS } from '../constants/roles';
import { useAuth } from '../hooks/useAuth';
import { useActiveRestaurant } from '../hooks/useActiveRestaurant';
import { usePendingOrdersBadge } from '../hooks/usePendingOrdersBadge';
import { usePermissions } from '../hooks/usePermissions';
import { useRestaurantStatus } from '../hooks/useRestaurantStatus';
import { useToast } from '../hooks/useToast';
import { BrandMark } from '../components/common/BrandMark';
import { VerificationNotice } from '../components/common/VerificationNotice';
import { Badge, ButtonLink, ConfirmDialog, Drawer } from '../components/ui';

const NAV_ICON_MAP: Record<string, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  orders: ClipboardList,
  kitchen: ChefHat,
  menu: BookOpen,
  tables: QrCode,
  staff: Users,
  analytics: BarChart3,
  branding: Palette,
  settings: Settings,
};

export interface AdminLayoutProps {
  children: ReactNode;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const { user, logout } = useAuth();
  const { memberships, restaurantId, membership, restaurant, selectRestaurant } =
    useActiveRestaurant();
  const { role: effectiveRole, can, canAccessNav } = usePermissions();
  const operatingStatus = useRestaurantStatus(restaurant);
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const pendingOrdersCount = usePendingOrdersBadge(
    can('view_orders') ? restaurantId : null
  );

  const visibleNavItems = membership
    ? ADMIN_NAV_ITEMS.filter((item) => canAccessNav(item.id))
    : ADMIN_NAV_ITEMS.filter((item) => item.id === 'dashboard');

  const isDashboardPath =
    location.pathname === ROUTES.ADMIN || location.pathname === ROUTES.ADMIN_DASHBOARD;

  const currentNav = isDashboardPath
    ? ADMIN_NAV_ITEMS.find((item) => item.id === 'dashboard') ?? ADMIN_NAV_ITEMS[0]
    : ADMIN_NAV_ITEMS.find((item) => item.path === location.pathname) ??
      ADMIN_NAV_ITEMS.find(
        (item) =>
          item.path !== ROUTES.ADMIN &&
          item.path !== ROUTES.ADMIN_DASHBOARD &&
          location.pathname.startsWith(item.path)
      ) ??
      ADMIN_NAV_ITEMS[0];

  const headerTitle =
    location.pathname === ROUTES.ADMIN_MENU_SCANNER
      ? 'AI Menu Scanner'
      : location.pathname === ROUTES.ADMIN_ORDERS_HISTORY
      ? 'Order History'
      : currentNav.label;

  const handleSignOut = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast.info('Signed out', 'You have been signed out safely.');
      navigate(ROUTES.LOGIN, { replace: true });
    } catch {
      toast.error('Sign out failed', 'Could not complete sign out. Please try again.');
    } finally {
      setLoggingOut(false);
      setLogoutDialogOpen(false);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5 border-b border-zinc-200">
        <BrandMark to={ROUTES.ADMIN} />
      </div>

      {/* Multi-tenant restaurant switcher */}
      <div className="px-4 py-4 border-b border-zinc-200 space-y-2.5">
        <label
          htmlFor="restaurant-tenant-select"
          className="block text-xs font-medium text-zinc-500"
        >
          Active restaurant
        </label>
        {memberships.length > 0 ? (
          <select
            id="restaurant-tenant-select"
            value={restaurantId ?? ''}
            onChange={(e) => selectRestaurant(e.target.value)}
            className="w-full min-h-[40px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
          >
            {memberships.map((m) => (
              <option key={m.restaurantId} value={m.restaurantId}>
                {m.restaurantName}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs text-zinc-500">
            <Store className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
            <span>No restaurant yet</span>
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-zinc-500">
          <span>
            {effectiveRole
              ? `Role · ${ROLE_LABELS[effectiveRole]}`
              : 'Workspace setup'}
          </span>
          <Link
            to={ROUTES.ONBOARDING}
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New</span>
          </Link>
        </div>
      </div>

      {/* Primary Admin Navigation */}
      <nav aria-label="Restaurant admin navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = NAV_ICON_MAP[item.id] ?? LayoutDashboard;
            return (
              <li key={item.id}>
                <NavLink
                  to={item.path}
                  end={item.path === ROUTES.ADMIN || item.path === ROUTES.ADMIN_DASHBOARD}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) => {
                    const active = isActive || (item.id === 'dashboard' && isDashboardPath);
                    return [
                      'flex items-center gap-3 rounded-lg px-3 min-h-[42px] text-sm font-medium transition-colors duration-150 whitespace-nowrap',
                      active
                        ? 'bg-emerald-50 text-emerald-900'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
                    ].join(' ');
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.id === 'orders' && pendingOrdersCount > 0 && (
                    <span
                      aria-label={`${pendingOrdersCount} pending orders`}
                      className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                      {pendingOrdersCount > 99 ? '99+' : pendingOrdersCount}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Account Footer */}
      <div className="border-t border-zinc-200 p-4 space-y-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-zinc-900 truncate">
            {user?.displayName || 'Restaurant Owner'}
          </p>
          <p className="text-xs text-zinc-500 truncate">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setLogoutDialogOpen(true);
          }}
          className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-50 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-zinc-200 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <Drawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="Navigation"
        side="left"
      >
        <div className="-mx-5 -my-4 h-[calc(100vh-5rem)]">{sidebarContent}</div>
      </Drawer>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 print:pl-0">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-zinc-200 bg-white/95 backdrop-blur-xs px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-lg text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            >
              <MenuIcon className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-zinc-900 truncate">
                {headerTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {restaurant && (
              <Badge
                tone={
                  operatingStatus.orderingStatus === 'PAUSED'
                    ? 'warning'
                    : operatingStatus.restaurantStatus === 'OPEN'
                    ? 'success'
                    : 'danger'
                }
                className="hidden md:inline-flex"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    operatingStatus.orderingStatus === 'PAUSED'
                      ? 'bg-amber-500'
                      : operatingStatus.restaurantStatus === 'OPEN'
                      ? 'bg-emerald-500'
                      : 'bg-red-500'
                  }`}
                  aria-hidden="true"
                />
                {operatingStatus.orderingStatus === 'PAUSED'
                  ? 'Paused'
                  : operatingStatus.restaurantStatus === 'OPEN'
                  ? 'Open'
                  : 'Closed'}
              </Badge>
            )}
            {restaurant?.slug && (
              <Link
                to={buildCustomerMenuPath(restaurant.slug)}
                className="inline-flex items-center gap-1.5 min-h-[40px] rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
              >
                <span>View Menu</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
            {can('access_kitchen') && (
              <ButtonLink
                to={ROUTES.ADMIN_KITCHEN}
                variant="dark"
                size="sm"
                leftIcon={<ChefHat className="h-3.5 w-3.5" />}
                className="hidden sm:inline-flex"
              >
                Kitchen Display
              </ButtonLink>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          <VerificationNotice />
          {children}
        </main>
      </div>

      <ConfirmDialog
        open={logoutDialogOpen}
        onClose={() => setLogoutDialogOpen(false)}
        onConfirm={handleSignOut}
        title="Sign out of Tableline"
        description="You will be signed out of this browser session. You can sign back in at any time."
        confirmLabel="Sign out"
        loading={loggingOut}
      />
    </div>
  );
}
