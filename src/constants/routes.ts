export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  ONBOARDING: '/onboarding',
  CUSTOMER_MENU: '/menu/:restaurantSlug',
  CART: '/cart',
  CHECKOUT: '/checkout',
  ORDER_CONFIRMATION: '/order/:orderId',
  ADMIN: '/admin',
  ADMIN_DASHBOARD: '/admin/dashboard',
  ADMIN_MENU: '/admin/menu',
  ADMIN_MENU_SCANNER: '/admin/menu/scanner',
  ADMIN_TABLES: '/admin/tables',
  ADMIN_ORDERS: '/admin/orders',
  ADMIN_ORDERS_HISTORY: '/admin/orders/history',
  ADMIN_KITCHEN: '/admin/kitchen',
  ADMIN_STAFF: '/admin/staff',
  ADMIN_ANALYTICS: '/admin/analytics',
  ADMIN_BRANDING: '/admin/branding',
  ADMIN_SETTINGS: '/admin/settings',
  KITCHEN: '/kitchen',
} as const;

export function buildCustomerMenuPath(slug: string, tableToken?: string): string {
  const base = `/menu/${encodeURIComponent(slug)}`;
  return tableToken ? `${base}?table=${encodeURIComponent(tableToken)}` : base;
}

export function buildOrderConfirmationPath(
  orderId: string,
  options?: { restaurantId?: string; accessToken?: string }
): string {
  const base = `/order/${encodeURIComponent(orderId)}`;
  const params = new URLSearchParams();
  if (options?.restaurantId) params.set('r', options.restaurantId);
  if (options?.accessToken) params.set('t', options.accessToken);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export interface AdminNavItem {
  id: string;
  label: string;
  path: string;
  description: string;
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: ROUTES.ADMIN_DASHBOARD,
    description: 'Overview, sales KPIs & live operations',
  },
  {
    id: 'orders',
    label: 'Orders',
    path: ROUTES.ADMIN_ORDERS,
    description: 'Active dine-in orders and history',
  },
  {
    id: 'kitchen',
    label: 'Kitchen',
    path: ROUTES.ADMIN_KITCHEN,
    description: 'Kitchen display configuration & launch',
  },
  {
    id: 'menu',
    label: 'Menu',
    path: ROUTES.ADMIN_MENU,
    description: 'Categories, dishes, and AI menu import',
  },
  {
    id: 'tables',
    label: 'Tables & QR',
    path: ROUTES.ADMIN_TABLES,
    description: 'Dining tables and scannable QR codes',
  },
  {
    id: 'staff',
    label: 'Staff',
    path: ROUTES.ADMIN_STAFF,
    description: 'Team members and role permissions',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    path: ROUTES.ADMIN_ANALYTICS,
    description: 'Sales, menu, customer & kitchen reports',
  },
  {
    id: 'branding',
    label: 'Branding',
    path: ROUTES.ADMIN_BRANDING,
    description: 'Logo, cover media, and storefront look',
  },
  {
    id: 'settings',
    label: 'Settings',
    path: ROUTES.ADMIN_SETTINGS,
    description: 'Restaurant profile, currency, and hours',
  },
];
