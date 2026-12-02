import { useMemo } from 'react';
import { isMemberActive, isMemberDisabled, MemberStatus, type UserRole } from '../constants/roles';
import type { Permission, StaffMember, UserMembership } from '../types/models';
import { useAuth } from './useAuth';

export interface CurrentStaffContext {
  staff: StaffMember | null;
  membership: UserMembership | null;
  role: UserRole | null;
  status: MemberStatus | string | null;
  customPermissions: Permission[];
  isActive: boolean;
  isDisabled: boolean;
  loading: boolean;
}

export function useCurrentStaff(): CurrentStaffContext {
  const { activeStaff, activeMembership, membershipsLoading, staffLoading } = useAuth();

  return useMemo(() => {
    const role = activeStaff?.role ?? activeMembership?.role ?? null;
    const status = activeStaff?.status ?? activeMembership?.status ?? null;
    const customPermissions =
      activeStaff?.customPermissions ?? activeMembership?.customPermissions ?? [];

    return {
      staff: activeStaff,
      membership: activeMembership,
      role,
      status,
      customPermissions,
      isActive: status ? isMemberActive(status) : false,
      isDisabled: status ? isMemberDisabled(status) : false,
      loading: membershipsLoading || staffLoading,
    };
  }, [activeStaff, activeMembership, membershipsLoading, staffLoading]);
}
