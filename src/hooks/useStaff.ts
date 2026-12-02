import { useCallback, useEffect, useState } from 'react';
import { MemberStatus, type UserRole } from '../constants/roles';
import { AppServiceError } from '../lib/firestoreError';
import type { SettingsActor } from '../services/settingsService';
import {
  inviteStaffMember,
  revokePendingInvite,
  setStaffStatus,
  subscribeToAuditLogs,
  subscribeToStaff,
  subscribeToStaffInvites,
  updatePendingInviteRole,
  updateStaffCustomPermissions,
  updateStaffRole,
  type InviteStaffInput,
} from '../services/staffService';
import type { AuditLogEntry, Permission, StaffInvite, StaffMember } from '../types/models';
import { mapFirebaseError } from '../utils/errorMapper';
import { useAuth } from './useAuth';
import { useCurrentStaff } from './useCurrentStaff';

function extractStaffError(error: unknown, fallback: string): string {
  if (error instanceof AppServiceError) {
    return error.userMessage;
  }
  return mapFirebaseError(error, fallback).message;
}

export function useStaff(restaurantId: string | null | undefined) {
  const { user, activeRestaurant } = useAuth();
  const { staff: currentStaffMember, role: currentRole } = useCurrentStaff();

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!restaurantId) {
      setStaff([]);
      setInvites([]);
      setAuditLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    let staffLoaded = false;
    let invitesLoaded = false;
    const markReady = () => {
      if (staffLoaded && invitesLoaded) setLoading(false);
    };

    const unsubStaff = subscribeToStaff(
      restaurantId,
      (rows) => {
        setStaff(rows);
        staffLoaded = true;
        markReady();
      },
      (msg) => {
        setError(msg);
        staffLoaded = true;
        markReady();
      }
    );

    const unsubInvites = subscribeToStaffInvites(
      restaurantId,
      (rows) => {
        setInvites(rows);
        invitesLoaded = true;
        markReady();
      },
      () => {
        invitesLoaded = true;
        markReady();
      }
    );

    const unsubLogs = subscribeToAuditLogs(
      restaurantId,
      (rows) => setAuditLogs(rows),
      () => {
        // Non-critical if audit log listener fails
      },
      30
    );

    return () => {
      unsubStaff();
      unsubInvites();
      unsubLogs();
    };
  }, [restaurantId]);

  const getActor = useCallback((): SettingsActor => {
    if (!user || !currentRole) {
      throw new AppServiceError('unauthenticated', 'You must be signed in to manage staff.');
    }
    return {
      uid: user.uid,
      name: currentStaffMember?.name || user.displayName || user.email?.split('@')[0] || 'Admin',
      role: currentRole,
    };
  }, [user, currentStaffMember?.name, currentRole]);

  const inviteStaff = useCallback(
    async (input: InviteStaffInput) => {
      if (!activeRestaurant) throw new Error('No active restaurant selected.');
      setSaving(true);
      try {
        await inviteStaffMember(activeRestaurant, getActor(), input, staff, invites);
      } catch (err) {
        throw new Error(extractStaffError(err, 'Unable to invite staff member.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor, staff, invites]
  );

  const changeRole = useCallback(
    async (target: StaffMember, nextRole: UserRole, nextCustomPermissions?: Permission[]) => {
      if (!activeRestaurant) throw new Error('No active restaurant selected.');
      setSaving(true);
      try {
        await updateStaffRole(activeRestaurant, getActor(), target, nextRole, nextCustomPermissions);
      } catch (err) {
        throw new Error(extractStaffError(err, 'Unable to update staff role.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  const changePermissions = useCallback(
    async (target: StaffMember, permissions: Permission[]) => {
      if (!activeRestaurant) throw new Error('No active restaurant selected.');
      setSaving(true);
      try {
        await updateStaffCustomPermissions(activeRestaurant, getActor(), target, permissions);
      } catch (err) {
        throw new Error(extractStaffError(err, 'Unable to update custom permissions.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  const deactivateMember = useCallback(
    async (target: StaffMember) => {
      if (!activeRestaurant) throw new Error('No active restaurant selected.');
      setSaving(true);
      try {
        await setStaffStatus(activeRestaurant, getActor(), target, MemberStatus.INACTIVE);
      } catch (err) {
        throw new Error(extractStaffError(err, 'Unable to deactivate team member.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  const reactivateMember = useCallback(
    async (target: StaffMember) => {
      if (!activeRestaurant) throw new Error('No active restaurant selected.');
      setSaving(true);
      try {
        await setStaffStatus(activeRestaurant, getActor(), target, MemberStatus.ACTIVE);
      } catch (err) {
        throw new Error(extractStaffError(err, 'Unable to reactivate team member.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  const updateInviteRole = useCallback(
    async (invite: StaffInvite, nextRole: UserRole, nextCustomPermissions?: Permission[]) => {
      if (!activeRestaurant) throw new Error('No active restaurant selected.');
      setSaving(true);
      try {
        await updatePendingInviteRole(
          activeRestaurant,
          getActor(),
          invite,
          nextRole,
          nextCustomPermissions
        );
      } catch (err) {
        throw new Error(extractStaffError(err, 'Unable to update pending invitation.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  const revokeInvite = useCallback(
    async (invite: StaffInvite) => {
      if (!activeRestaurant) throw new Error('No active restaurant selected.');
      setSaving(true);
      try {
        await revokePendingInvite(activeRestaurant, getActor(), invite);
      } catch (err) {
        throw new Error(extractStaffError(err, 'Unable to revoke invitation.'));
      } finally {
        setSaving(false);
      }
    },
    [activeRestaurant, getActor]
  );

  return {
    staff,
    invites,
    auditLogs,
    loading,
    error,
    saving,
    inviteStaff,
    changeRole,
    changePermissions,
    deactivateMember,
    reactivateMember,
    updateInviteRole,
    revokeInvite,
  };
}
