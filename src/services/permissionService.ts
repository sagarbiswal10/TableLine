import { isMemberActive, MemberStatus, UserRole } from '../constants/roles';
import type { OrderingSettings, Permission } from '../types/models';

export interface PermissionSubject {
  role: UserRole;
  status: MemberStatus | string;
  customPermissions?: readonly Permission[] | null;
}

export interface PermissionContextOptions {
  orderingSettings?: Partial<OrderingSettings> | null;
}

export const ALL_PERMISSIONS: readonly Permission[] = [
  'view_dashboard',
  'view_menu',
  'edit_menu',
  'manage_menu',
  'manage_tables',
  'view_orders',
  'manage_orders',
  'access_kitchen',
  'view_analytics',
  'view_sales',
  'view_menu_performance',
  'view_customer_analytics',
  'view_kitchen_analytics',
  'export_reports',
  'manage_staff',
  'manage_settings',
  'manage_branding',
  'pause_ordering',
  'manage_business_hours',
  'manage_restaurant',
  'manage_owner',
  'delete_restaurant',
] as const;

export const PERMISSION_METADATA: Record<
  Permission,
  {
    label: string;
    description: string;
    group: 'Operations' | 'Analytics' | 'Menu & Storefront' | 'Administration';
  }
> = {
  view_dashboard: {
    label: 'View Dashboard',
    description: 'Access the restaurant overview and daily operational summary.',
    group: 'Operations',
  },
  view_orders: {
    label: 'View Orders',
    description: 'View live dine-in orders and order history.',
    group: 'Operations',
  },
  manage_orders: {
    label: 'Manage Orders',
    description: 'Accept, prepare, complete, reject orders, and update prep timers.',
    group: 'Operations',
  },
  access_kitchen: {
    label: 'Access Kitchen Display',
    description: 'Open the Kitchen Display screen and manage kitchen tickets.',
    group: 'Operations',
  },
  pause_ordering: {
    label: 'Pause / Resume Ordering',
    description: 'Temporarily pause or resume incoming customer orders.',
    group: 'Operations',
  },
  view_menu: {
    label: 'View Menu',
    description: 'View categories and menu items in the Admin portal.',
    group: 'Menu & Storefront',
  },
  edit_menu: {
    label: 'Edit Menu',
    description: 'Create, edit, reorder, and toggle menu items and categories.',
    group: 'Menu & Storefront',
  },
  manage_menu: {
    label: 'Manage Menu & AI Scanner',
    description: 'Full menu management including publishing and AI menu scanning.',
    group: 'Menu & Storefront',
  },
  manage_tables: {
    label: 'Manage Tables & QR',
    description: 'Create tables, regenerate tokens, and print table QR codes.',
    group: 'Menu & Storefront',
  },
  manage_branding: {
    label: 'Manage Branding & Theme',
    description: 'Customize restaurant logo, cover media, colors, and storefront theme.',
    group: 'Menu & Storefront',
  },
  manage_business_hours: {
    label: 'Manage Business Hours',
    description: 'Configure weekly schedules and manual open/closed overrides.',
    group: 'Administration',
  },
  manage_settings: {
    label: 'Manage Settings',
    description: 'Edit general restaurant profile, ordering rules, and notifications.',
    group: 'Administration',
  },
  manage_staff: {
    label: 'Manage Staff & Roles',
    description: 'Invite team members, change roles, and deactivate staff accounts.',
    group: 'Administration',
  },
  manage_restaurant: {
    label: 'Manage Restaurant Workspace',
    description: 'Publish or unpublish the restaurant storefront and manage slug.',
    group: 'Administration',
  },
  view_analytics: {
    label: 'View Analytics Portal',
    description: 'Access the Analytics workspace and restaurant performance tabs.',
    group: 'Analytics',
  },
  view_sales: {
    label: 'View Sales & Revenue',
    description: 'View gross order value, completed revenue, AOV, and sales trend charts.',
    group: 'Analytics',
  },
  view_menu_performance: {
    label: 'View Menu Performance',
    description: 'View top-selling dishes, low-sales items, and category revenue reports.',
    group: 'Analytics',
  },
  view_customer_analytics: {
    label: 'View Customer Insights',
    description: 'View aggregated repeat customer counts and order frequency metrics.',
    group: 'Analytics',
  },
  view_kitchen_analytics: {
    label: 'View Kitchen Performance',
    description: 'View preparation times, estimated vs. actual variance, and on-time rates.',
    group: 'Analytics',
  },
  export_reports: {
    label: 'Export & Print Reports',
    description: 'Download CSV sales, order, and menu reports or print report summaries.',
    group: 'Analytics',
  },
  manage_owner: {
    label: 'Owner Protection',
    description: 'Exclusive to the primary restaurant Owner.',
    group: 'Administration',
  },
  delete_restaurant: {
    label: 'Delete Restaurant',
    description: 'Restricted to the primary Owner (currently disabled in settings).',
    group: 'Administration',
  },
};

/**
 * Permissions that an Owner or Admin may explicitly assign to a STAFF member.
 * Privilege-escalation permissions (manage_staff, manage_settings, manage_owner, delete_restaurant)
 * are intentionally excluded from STAFF custom permissions.
 */
export const STAFF_ASSIGNABLE_PERMISSIONS: readonly Permission[] = [
  'view_menu',
  'edit_menu',
  'manage_tables',
  'view_orders',
  'manage_orders',
  'access_kitchen',
  'pause_ordering',
  'view_analytics',
  'view_sales',
  'view_menu_performance',
  'view_customer_analytics',
  'view_kitchen_analytics',
  'export_reports',
] as const;

export const DEFAULT_STAFF_PERMISSIONS: readonly Permission[] = [
  'view_orders',
  'view_menu',
] as const;

export const ROLE_PERMISSION_MATRIX: Record<UserRole, readonly Permission[]> = {
  [UserRole.OWNER]: ALL_PERMISSIONS,
  [UserRole.ADMIN]: [
    'view_dashboard',
    'view_menu',
    'edit_menu',
    'manage_menu',
    'manage_tables',
    'view_orders',
    'manage_orders',
    'access_kitchen',
    'view_analytics',
    'view_sales',
    'view_menu_performance',
    'view_customer_analytics',
    'view_kitchen_analytics',
    'export_reports',
    'manage_staff',
    'manage_settings',
    'manage_branding',
    'pause_ordering',
    'manage_business_hours',
    'manage_restaurant',
  ],
  [UserRole.MANAGER]: [
    'view_dashboard',
    'view_menu',
    'edit_menu',
    'manage_menu',
    'manage_tables',
    'view_orders',
    'manage_orders',
    'access_kitchen',
    'view_analytics',
    'view_sales',
    'view_menu_performance',
    'view_customer_analytics',
    'view_kitchen_analytics',
    'export_reports',
    'pause_ordering',
  ],
  [UserRole.KITCHEN]: [
    'access_kitchen',
    'view_orders',
    'manage_orders',
    'view_analytics',
    'view_kitchen_analytics',
  ],
  [UserRole.STAFF]: ['view_dashboard'],
};

const STAFF_ASSIGNABLE_SET = new Set<Permission>(STAFF_ASSIGNABLE_PERMISSIONS);

export function sanitizeCustomPermissions(
  permissions?: readonly string[] | null
): Permission[] {
  if (!Array.isArray(permissions)) return [];
  const unique = new Set<Permission>();
  for (const p of permissions) {
    if (STAFF_ASSIGNABLE_SET.has(p as Permission)) {
      unique.add(p as Permission);
    }
  }
  return Array.from(unique);
}

/**
 * Centralized, pure RBAC check used across routes, layouts, buttons, and services.
 */
export function hasPermission(
  subject: PermissionSubject | null | undefined,
  permission: Permission,
  options?: PermissionContextOptions
): boolean {
  if (!subject) return false;
  if (!isMemberActive(subject.status)) return false;

  if (subject.role === UserRole.OWNER) {
    return true;
  }

  if (
    subject.role === UserRole.KITCHEN &&
    permission === 'pause_ordering' &&
    options?.orderingSettings?.allowKitchenPauseOrdering === true
  ) {
    return true;
  }

  if (subject.role === UserRole.STAFF) {
    if (permission === 'view_dashboard') return true;
    const assigned = sanitizeCustomPermissions(subject.customPermissions);
    if (assigned.includes(permission)) return true;
    // Granting edit_menu implies view_menu; manage_orders implies view_orders
    if (permission === 'view_menu' && assigned.includes('edit_menu')) return true;
    if (permission === 'view_orders' && assigned.includes('manage_orders')) return true;
    // Granting any specialized analytics permission implies view_analytics entry access
    if (
      permission === 'view_analytics' &&
      (assigned.includes('view_sales') ||
        assigned.includes('view_menu_performance') ||
        assigned.includes('view_customer_analytics') ||
        assigned.includes('view_kitchen_analytics'))
    ) {
      return true;
    }
    return false;
  }

  const basePermissions = ROLE_PERMISSION_MATRIX[subject.role] ?? [];
  return basePermissions.includes(permission);
}

export function getEffectivePermissions(
  subject: PermissionSubject | null | undefined,
  options?: PermissionContextOptions
): Permission[] {
  if (!subject || !isMemberActive(subject.status)) return [];
  return ALL_PERMISSIONS.filter((perm) => hasPermission(subject, perm, options));
}

export function canManageTargetStaff(
  actor: PermissionSubject | null | undefined,
  targetRole: UserRole,
  options?: { actorUid?: string; targetUid?: string }
): boolean {
  if (!actor || !isMemberActive(actor.status)) return false;
  if (!hasPermission(actor, 'manage_staff')) return false;
  // Owner protection: nobody can modify/demote/deactivate an Owner
  if (targetRole === UserRole.OWNER) return false;
  // Prevent self-demotion / self-deactivation
  if (options?.actorUid && options?.targetUid && options.actorUid === options.targetUid) {
    return false;
  }
  return actor.role === UserRole.OWNER || actor.role === UserRole.ADMIN;
}

export function getAssignableRolesForActor(
  actorRole: UserRole | null | undefined
): UserRole[] {
  if (actorRole === UserRole.OWNER || actorRole === UserRole.ADMIN) {
    return [UserRole.ADMIN, UserRole.MANAGER, UserRole.KITCHEN, UserRole.STAFF];
  }
  return [];
}

/**
 * Maps Admin sidebar navigation IDs to their required permission.
 */
export const ADMIN_NAV_PERMISSIONS: Record<string, Permission> = {
  dashboard: 'view_dashboard',
  menu: 'view_menu',
  tables: 'manage_tables',
  orders: 'view_orders',
  kitchen: 'access_kitchen',
  staff: 'manage_staff',
  analytics: 'view_analytics',
  branding: 'manage_branding',
  settings: 'manage_settings',
};

export function canAccessAdminNavItem(
  subject: PermissionSubject | null | undefined,
  navItemId: string,
  options?: PermissionContextOptions
): boolean {
  const required = ADMIN_NAV_PERMISSIONS[navItemId];
  if (!required) return false;
  return hasPermission(subject, required, options);
}
