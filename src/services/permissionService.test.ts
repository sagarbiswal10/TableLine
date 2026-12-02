import assert from 'node:assert/strict';
import test from 'node:test';
import { MemberStatus, UserRole } from '../constants/roles';
import {
  canAccessAdminNavItem,
  canManageTargetStaff,
  getAssignableRolesForActor,
  hasPermission,
  sanitizeCustomPermissions,
} from './permissionService';

test('OWNER has all permissions including manage_owner and manage_staff', () => {
  const owner = { role: UserRole.OWNER, status: MemberStatus.ACTIVE };
  assert.equal(hasPermission(owner, 'manage_owner'), true);
  assert.equal(hasPermission(owner, 'manage_staff'), true);
  assert.equal(hasPermission(owner, 'manage_settings'), true);
  assert.equal(hasPermission(owner, 'pause_ordering'), true);
  assert.equal(canAccessAdminNavItem(owner, 'settings'), true);
});

test('ADMIN has operational and staff permissions but cannot manage_owner or delete_restaurant', () => {
  const admin = { role: UserRole.ADMIN, status: MemberStatus.ACTIVE };
  assert.equal(hasPermission(admin, 'manage_staff'), true);
  assert.equal(hasPermission(admin, 'manage_settings'), true);
  assert.equal(hasPermission(admin, 'manage_branding'), true);
  assert.equal(hasPermission(admin, 'manage_owner'), false);
  assert.equal(hasPermission(admin, 'delete_restaurant'), false);
  // Owner protection: ADMIN cannot modify OWNER
  assert.equal(canManageTargetStaff(admin, UserRole.OWNER), false);
  assert.equal(canManageTargetStaff(admin, UserRole.MANAGER), true);
  // Prevent self-modification
  assert.equal(
    canManageTargetStaff(admin, UserRole.ADMIN, { actorUid: 'u1', targetUid: 'u1' }),
    false
  );
  // Assignable roles never include OWNER
  assert.equal(getAssignableRolesForActor(UserRole.ADMIN).includes(UserRole.OWNER), false);
});

test('MANAGER can manage menu, tables, orders, kitchen, pause_ordering, but NOT staff or settings', () => {
  const manager = { role: UserRole.MANAGER, status: MemberStatus.ACTIVE };
  assert.equal(hasPermission(manager, 'manage_menu'), true);
  assert.equal(hasPermission(manager, 'manage_tables'), true);
  assert.equal(hasPermission(manager, 'manage_orders'), true);
  assert.equal(hasPermission(manager, 'access_kitchen'), true);
  assert.equal(hasPermission(manager, 'pause_ordering'), true);
  assert.equal(hasPermission(manager, 'manage_staff'), false);
  assert.equal(hasPermission(manager, 'manage_settings'), false);
  assert.equal(hasPermission(manager, 'manage_branding'), false);
  assert.equal(canAccessAdminNavItem(manager, 'staff'), false);
  assert.equal(canAccessAdminNavItem(manager, 'settings'), false);
});

test('KITCHEN only accesses kitchen & orders, and pause_ordering ONLY when setting enabled', () => {
  const kitchen = { role: UserRole.KITCHEN, status: MemberStatus.ACTIVE };
  assert.equal(hasPermission(kitchen, 'access_kitchen'), true);
  assert.equal(hasPermission(kitchen, 'manage_orders'), true);
  assert.equal(hasPermission(kitchen, 'manage_menu'), false);
  assert.equal(hasPermission(kitchen, 'manage_settings'), false);
  assert.equal(hasPermission(kitchen, 'manage_staff'), false);
  assert.equal(hasPermission(kitchen, 'pause_ordering'), false);
  assert.equal(
    hasPermission(kitchen, 'pause_ordering', {
      orderingSettings: { allowKitchenPauseOrdering: true },
    }),
    true
  );
});

test('STAFF role enforces custom permissions and blocks privilege escalation', () => {
  const sanitized = sanitizeCustomPermissions([
    'view_orders',
    'manage_staff',
    'manage_owner',
    'delete_restaurant',
    'edit_menu',
  ]);
  assert.deepEqual(sanitized, ['view_orders', 'edit_menu']);

  const staff = {
    role: UserRole.STAFF,
    status: MemberStatus.ACTIVE,
    customPermissions: ['edit_menu' as const],
  };
  assert.equal(hasPermission(staff, 'edit_menu'), true);
  assert.equal(hasPermission(staff, 'view_menu'), true); // implied by edit_menu
  assert.equal(hasPermission(staff, 'view_orders'), false);
  assert.equal(hasPermission(staff, 'manage_staff'), false);
  assert.equal(hasPermission(staff, 'manage_settings'), false);
});

test('INACTIVE or SUSPENDED staff have zero permissions regardless of role', () => {
  const disabledAdmin = { role: UserRole.ADMIN, status: MemberStatus.INACTIVE };
  const suspendedManager = { role: UserRole.MANAGER, status: MemberStatus.SUSPENDED };
  const pendingStaff = { role: UserRole.ADMIN, status: MemberStatus.PENDING };

  assert.equal(hasPermission(disabledAdmin, 'view_dashboard'), false);
  assert.equal(hasPermission(disabledAdmin, 'manage_orders'), false);
  assert.equal(hasPermission(disabledAdmin, 'view_analytics'), false);
  assert.equal(hasPermission(suspendedManager, 'access_kitchen'), false);
  assert.equal(hasPermission(pendingStaff, 'manage_settings'), false);
});

test('Analytics permissions: OWNER/ADMIN/MANAGER get full analytics, KITCHEN gets kitchen-only (no sales/export), STAFF is custom-assigned', () => {
  const owner = { role: UserRole.OWNER, status: MemberStatus.ACTIVE };
  const admin = { role: UserRole.ADMIN, status: MemberStatus.ACTIVE };
  const manager = { role: UserRole.MANAGER, status: MemberStatus.ACTIVE };
  const kitchen = { role: UserRole.KITCHEN, status: MemberStatus.ACTIVE };

  for (const actor of [owner, admin, manager]) {
    assert.equal(hasPermission(actor, 'view_analytics'), true);
    assert.equal(hasPermission(actor, 'view_sales'), true);
    assert.equal(hasPermission(actor, 'view_menu_performance'), true);
    assert.equal(hasPermission(actor, 'view_customer_analytics'), true);
    assert.equal(hasPermission(actor, 'view_kitchen_analytics'), true);
    assert.equal(hasPermission(actor, 'export_reports'), true);
    assert.equal(canAccessAdminNavItem(actor, 'analytics'), true);
  }

  // Kitchen staff MUST ONLY access kitchen analytics — never sales, customer analytics, or CSV exports
  assert.equal(hasPermission(kitchen, 'view_analytics'), true);
  assert.equal(hasPermission(kitchen, 'view_kitchen_analytics'), true);
  assert.equal(hasPermission(kitchen, 'view_sales'), false);
  assert.equal(hasPermission(kitchen, 'view_menu_performance'), false);
  assert.equal(hasPermission(kitchen, 'view_customer_analytics'), false);
  assert.equal(hasPermission(kitchen, 'export_reports'), false);
  assert.equal(canAccessAdminNavItem(kitchen, 'analytics'), true);

  // Staff with custom view_menu_performance gets implied view_analytics, still blocked from sales/export
  const staffMenuAnalytics = {
    role: UserRole.STAFF,
    status: MemberStatus.ACTIVE,
    customPermissions: sanitizeCustomPermissions(['view_menu_performance']),
  };
  assert.equal(hasPermission(staffMenuAnalytics, 'view_menu_performance'), true);
  assert.equal(hasPermission(staffMenuAnalytics, 'view_analytics'), true);
  assert.equal(hasPermission(staffMenuAnalytics, 'view_sales'), false);
  assert.equal(hasPermission(staffMenuAnalytics, 'export_reports'), false);
  assert.equal(canAccessAdminNavItem(staffMenuAnalytics, 'analytics'), true);

  // Staff without any analytics permissions cannot see analytics nav
  const staffOrdersOnly = {
    role: UserRole.STAFF,
    status: MemberStatus.ACTIVE,
    customPermissions: sanitizeCustomPermissions(['view_orders']),
  };
  assert.equal(hasPermission(staffOrdersOnly, 'view_analytics'), false);
  assert.equal(canAccessAdminNavItem(staffOrdersOnly, 'analytics'), false);
});

