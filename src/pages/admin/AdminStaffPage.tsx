import { useMemo, useState } from 'react';
import { History, Plus, Shield, Users } from 'lucide-react';
import { isMemberActive, isMemberDisabled, ROLE_LABELS } from '../../constants/roles';
import { ROUTES } from '../../constants/routes';
import { useActiveRestaurant } from '../../hooks/useActiveRestaurant';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { useStaff } from '../../hooks/useStaff';
import { useToast } from '../../hooks/useToast';
import type { InviteStaffInput } from '../../services/staffService';
import type { Permission, StaffInvite, StaffMember } from '../../types/models';
import { UserRole } from '../../constants/roles';
import { PermissionMatrix } from '../../components/admin/staff/PermissionMatrix';
import { StaffForm } from '../../components/admin/staff/StaffForm';
import { StaffList } from '../../components/admin/staff/StaffList';
import { Badge, Button, ButtonLink, Card, EmptyState, ErrorState, Loader } from '../../components/ui';

type StaffTab = 'team' | 'permissions' | 'activity';

function formatLogTime(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(ts.toDate());
  } catch {
    return 'Just now';
  }
}

export function AdminStaffPage() {
  const { user } = useAuth();
  const { restaurantId, restaurant, loading: restaurantLoading } = useActiveRestaurant();
  const { assignableRoles, canManageStaffMember } = usePermissions();
  const toast = useToast();

  const {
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
  } = useStaff(restaurantId);

  const [activeTab, setActiveTab] = useState<StaffTab>('team');
  const [addModalOpen, setAddModalOpen] = useState(false);

  const stats = useMemo(() => {
    const active = staff.filter((m) => isMemberActive(m.status)).length;
    const inactive = staff.filter((m) => isMemberDisabled(m.status)).length;
    return {
      total: staff.length,
      active,
      pending: invites.length,
      inactive,
    };
  }, [staff, invites]);

  const handleInviteSubmit = async (input: InviteStaffInput) => {
    await inviteStaff(input);
    toast.success(
      'Invitation created',
      `${input.name} (${input.email}) can now sign in to activate their ${ROLE_LABELS[input.role]} access.`
    );
  };

  const handleChangeRole = async (
    target: StaffMember,
    nextRole: UserRole,
    customPermissions?: Permission[]
  ) => {
    try {
      await changeRole(target, nextRole, customPermissions);
      toast.success(
        'Role updated',
        `${target.name}'s role is now ${ROLE_LABELS[nextRole]}.`
      );
    } catch (err) {
      toast.error(
        'Role update failed',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const handleChangePermissions = async (target: StaffMember, perms: Permission[]) => {
    try {
      await changePermissions(target, perms);
      toast.success(
        'Permissions updated',
        `Saved ${perms.length} custom permissions for ${target.name}.`
      );
    } catch (err) {
      toast.error(
        'Permission update failed',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const handleDeactivate = async (target: StaffMember) => {
    try {
      await deactivateMember(target);
      toast.info(
        'Access deactivated',
        `${target.name} can no longer access this restaurant.`
      );
    } catch (err) {
      toast.error(
        'Deactivation failed',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const handleReactivate = async (target: StaffMember) => {
    try {
      await reactivateMember(target);
      toast.success(
        'Access restored',
        `${target.name} is active again as ${ROLE_LABELS[target.role]}.`
      );
    } catch (err) {
      toast.error(
        'Reactivation failed',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const handleUpdateInviteRole = async (
    invite: StaffInvite,
    nextRole: UserRole,
    customPermissions?: Permission[]
  ) => {
    try {
      await updateInviteRole(invite, nextRole, customPermissions);
      toast.success(
        'Invitation updated',
        `${invite.name}'s pending role is now ${ROLE_LABELS[nextRole]}.`
      );
    } catch (err) {
      toast.error(
        'Update failed',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const handleRevokeInvite = async (invite: StaffInvite) => {
    try {
      await revokeInvite(invite);
      toast.info('Invitation revoked', `Removed pending invitation for ${invite.email}.`);
    } catch (err) {
      toast.error(
        'Could not revoke invitation',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  if (restaurantLoading || loading) {
    return <Loader label="Loading staff directory…" />;
  }

  if (!restaurant) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No restaurant selected"
          description="Create or select a restaurant workspace to invite and manage staff."
          action={<ButtonLink to={ROUTES.ONBOARDING}>Create Restaurant</ButtonLink>}
        />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Could not load staff" message={error} />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-zinc-900">
            Staff & Role Management
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Invite team members, control role-based permissions, and audit governance changes for{' '}
            {restaurant.name}.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setAddModalOpen(true)}
        >
          Add Staff
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card padding="md">
          <p className="text-xs font-medium text-zinc-500">Total Staff</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-zinc-900 tabular-nums">
            {stats.total}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-medium text-zinc-500">Active</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {stats.active}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-medium text-zinc-500">Pending Invites</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {stats.pending}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs font-medium text-zinc-500">Inactive</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-zinc-600 tabular-nums">
            {stats.inactive}
          </p>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-zinc-200 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('team')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'team'
              ? 'border-emerald-700 text-emerald-800'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          Team Members ({stats.total + stats.pending})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('permissions')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'permissions'
              ? 'border-emerald-700 text-emerald-800'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <Shield className="h-4 w-4" aria-hidden="true" />
          Roles & Permissions
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'activity'
              ? 'border-emerald-700 text-emerald-800'
              : 'border-transparent text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <History className="h-4 w-4" aria-hidden="true" />
          Audit Log ({auditLogs.length})
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'team' && (
        <StaffList
          staff={staff}
          invites={invites}
          currentUserUid={user?.uid || ''}
          assignableRoles={assignableRoles}
          canManageMember={canManageStaffMember}
          onChangeRole={handleChangeRole}
          onChangePermissions={handleChangePermissions}
          onDeactivate={handleDeactivate}
          onReactivate={handleReactivate}
          onUpdateInviteRole={handleUpdateInviteRole}
          onRevokeInvite={handleRevokeInvite}
          onOpenAddStaff={() => setAddModalOpen(true)}
          saving={saving}
        />
      )}

      {activeTab === 'permissions' && <PermissionMatrix />}

      {activeTab === 'activity' && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-100">
            <h3 className="text-sm font-semibold text-zinc-900">
              Governance & Settings Audit Log
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Append-only record of staff invitations, role changes, access deactivations, and operational overrides.
            </p>
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              No governance activity recorded yet.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {auditLogs.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900">{entry.summary}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      By <span className="font-medium text-zinc-700">{entry.actorName}</span>{' '}
                      ({ROLE_LABELS[entry.actorRole] || entry.actorRole})
                      {entry.details ? ` · ${entry.details}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone="neutral">{entry.action.replace(/_/g, ' ')}</Badge>
                    <span className="text-xs text-zinc-400 whitespace-nowrap">
                      {formatLogTime(entry.createdAt)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {/* Invite Staff Modal */}
      <StaffForm
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleInviteSubmit}
        assignableRoles={assignableRoles}
        saving={saving}
      />
    </div>
  );
}
