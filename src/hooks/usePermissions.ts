import { useCallback, useMemo } from 'react';
import type { UserRole } from '../constants/roles';
import {
  canAccessAdminNavItem,
  canManageTargetStaff,
  getAssignableRolesForActor,
  getEffectivePermissions,
  hasPermission,
  type PermissionSubject,
} from '../services/permissionService';
import type { Permission } from '../types/models';
import { useAuth } from './useAuth';
import { useCurrentStaff } from './useCurrentStaff';

export function usePermissions() {
  const { user, activeRestaurant } = useAuth();
  const currentStaff = useCurrentStaff();

  const subject = useMemo<PermissionSubject | null>(() => {
    if (!currentStaff.role || !currentStaff.status) return null;
    return {
      role: currentStaff.role,
      status: currentStaff.status,
      customPermissions: currentStaff.customPermissions,
    };
  }, [currentStaff.role, currentStaff.status, currentStaff.customPermissions]);

  const contextOptions = useMemo(
    () => ({ orderingSettings: activeRestaurant?.orderingSettings ?? null }),
    [activeRestaurant?.orderingSettings]
  );

  const can = useCallback(
    (permission: Permission) => hasPermission(subject, permission, contextOptions),
    [subject, contextOptions]
  );

  const permissions = useMemo(
    () => getEffectivePermissions(subject, contextOptions),
    [subject, contextOptions]
  );

  const canAccessNav = useCallback(
    (navId: string) => canAccessAdminNavItem(subject, navId, contextOptions),
    [subject, contextOptions]
  );

  const canManageStaffMember = useCallback(
    (targetRole: UserRole, targetUid?: string) =>
      canManageTargetStaff(subject, targetRole, {
        actorUid: user?.uid,
        targetUid,
      }),
    [subject, user?.uid]
  );

  const assignableRoles = useMemo(
    () => getAssignableRolesForActor(currentStaff.role),
    [currentStaff.role]
  );

  return {
    role: currentStaff.role,
    status: currentStaff.status,
    isDisabled: currentStaff.isDisabled,
    isActive: currentStaff.isActive,
    loading: currentStaff.loading,
    permissions,
    can,
    canAccessNav,
    canManageStaffMember,
    assignableRoles,
  };
}
