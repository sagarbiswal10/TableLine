import { useState } from 'react';
import {
  Clock,
  Crown,
  Mail,
  Phone,
  Shield,
  Sliders,
  Trash2,
  UserCheck,
  UserCog,
  UserX,
} from 'lucide-react';
import {
  isMemberDisabled,
  MemberStatus,
  ROLE_LABELS,
  STATUS_LABELS,
  UserRole,
} from '../../../constants/roles';
import { DEFAULT_STAFF_PERMISSIONS, PERMISSION_METADATA } from '../../../services/permissionService';
import type { Permission, StaffInvite, StaffMember } from '../../../types/models';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Modal } from '../../ui';
import { CustomPermissionsEditor } from './PermissionMatrix';
import { RoleSelector } from './RoleSelector';

export interface StaffListProps {
  staff: StaffMember[];
  invites: StaffInvite[];
  currentUserUid: string;
  assignableRoles: readonly UserRole[];
  canManageMember: (targetRole: UserRole, targetUid?: string) => boolean;
  onChangeRole: (
    target: StaffMember,
    nextRole: UserRole,
    customPermissions?: Permission[]
  ) => Promise<void>;
  onChangePermissions: (target: StaffMember, permissions: Permission[]) => Promise<void>;
  onDeactivate: (target: StaffMember) => Promise<void>;
  onReactivate: (target: StaffMember) => Promise<void>;
  onUpdateInviteRole: (
    invite: StaffInvite,
    nextRole: UserRole,
    customPermissions?: Permission[]
  ) => Promise<void>;
  onRevokeInvite: (invite: StaffInvite) => Promise<void>;
  onOpenAddStaff: () => void;
  saving?: boolean;
}

function formatTimestamp(ts: StaffMember['lastLoginAt']): string {
  if (!ts) return 'Never';
  try {
    const d = typeof ts.toDate === 'function' ? ts.toDate() : null;
    if (!d) return 'Never';
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return 'Never';
  }
}

function getRoleBadgeTone(role: UserRole): 'info' | 'success' | 'warning' | 'neutral' {
  switch (role) {
    case UserRole.OWNER:
      return 'success';
    case UserRole.ADMIN:
      return 'info';
    case UserRole.MANAGER:
      return 'warning';
    default:
      return 'neutral';
  }
}

function getStatusBadgeTone(status: MemberStatus): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === MemberStatus.ACTIVE) return 'success';
  if (status === MemberStatus.PENDING || status === MemberStatus.INVITED) return 'warning';
  if (isMemberDisabled(status)) return 'danger';
  return 'neutral';
}

export function StaffList({
  staff,
  invites,
  currentUserUid,
  assignableRoles,
  canManageMember,
  onChangeRole,
  onChangePermissions,
  onDeactivate,
  onReactivate,
  onUpdateInviteRole,
  onRevokeInvite,
  onOpenAddStaff,
  saving = false,
}: StaffListProps) {
  // Edit Role Modal state (works for active staff)
  const [roleTarget, setRoleTarget] = useState<StaffMember | null>(null);
  const [selectedRole, setSelectedRole] = useState<UserRole>(UserRole.MANAGER);
  const [selectedCustomPerms, setSelectedCustomPerms] = useState<Permission[]>([]);
  const [roleConfirmOpen, setRoleConfirmOpen] = useState(false);

  // Edit Custom Permissions Modal (for STAFF)
  const [permsTarget, setPermsTarget] = useState<StaffMember | null>(null);
  const [editingPerms, setEditingPerms] = useState<Permission[]>([]);

  // Deactivate / Reactivate ConfirmDialog
  const [statusTarget, setStatusTarget] = useState<{
    member: StaffMember;
    action: 'deactivate' | 'reactivate';
  } | null>(null);

  // Edit / Revoke Pending Invite
  const [inviteRoleTarget, setInviteRoleTarget] = useState<StaffInvite | null>(null);
  const [inviteNextRole, setInviteNextRole] = useState<UserRole>(UserRole.MANAGER);
  const [inviteNextPerms, setInviteNextPerms] = useState<Permission[]>([]);
  const [revokeTarget, setRevokeTarget] = useState<StaffInvite | null>(null);

  const openRoleEditor = (member: StaffMember) => {
    setRoleTarget(member);
    setSelectedRole(member.role);
    setSelectedCustomPerms(
      member.customPermissions && member.customPermissions.length > 0
        ? [...member.customPermissions]
        : [...DEFAULT_STAFF_PERMISSIONS]
    );
  };

  const openPermissionsEditor = (member: StaffMember) => {
    setPermsTarget(member);
    setEditingPerms(
      member.customPermissions && member.customPermissions.length > 0
        ? [...member.customPermissions]
        : []
    );
  };

  const handleConfirmRoleChange = async () => {
    if (!roleTarget) return;
    await onChangeRole(
      roleTarget,
      selectedRole,
      selectedRole === UserRole.STAFF ? selectedCustomPerms : []
    );
    setRoleConfirmOpen(false);
    setRoleTarget(null);
  };

  const handleSaveCustomPermissions = async () => {
    if (!permsTarget) return;
    await onChangePermissions(permsTarget, editingPerms);
    setPermsTarget(null);
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget) return;
    if (statusTarget.action === 'deactivate') {
      await onDeactivate(statusTarget.member);
    } else {
      await onReactivate(statusTarget.member);
    }
    setStatusTarget(null);
  };

  const handleSaveInviteRole = async () => {
    if (!inviteRoleTarget) return;
    await onUpdateInviteRole(
      inviteRoleTarget,
      inviteNextRole,
      inviteNextRole === UserRole.STAFF ? inviteNextPerms : []
    );
    setInviteRoleTarget(null);
  };

  const handleConfirmRevokeInvite = async () => {
    if (!revokeTarget) return;
    await onRevokeInvite(revokeTarget);
    setRevokeTarget(null);
  };

  if (staff.length === 0 && invites.length === 0) {
    return (
      <Card padding="lg">
        <EmptyState
          title="No team members yet"
          description="Invite managers, kitchen staff, or floor staff to collaborate securely."
          action={
            <Button variant="primary" onClick={onOpenAddStaff}>
              Add Staff Member
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Active & Inactive Staff */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">Team Members</h3>
            <p className="text-xs text-zinc-500">
              {staff.length} {staff.length === 1 ? 'member' : 'members'} in this restaurant
            </p>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-100 bg-zinc-50/70 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-3 pl-5 pr-4">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Login</th>
                <th className="py-3 pl-4 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-sm">
              {staff.map((member) => {
                const isSelf = member.uid === currentUserUid;
                const isOwner = member.role === UserRole.OWNER;
                const disabled = isMemberDisabled(member.status);
                const manageable = canManageMember(member.role, member.uid);

                return (
                  <tr
                    key={member.uid}
                    className={disabled ? 'bg-zinc-50/70 opacity-75' : 'hover:bg-zinc-50/50'}
                  >
                    <td className="py-4 pl-5 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-zinc-900">{member.name}</span>
                        {isSelf && (
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-600">
                            You
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3 w-3" aria-hidden="true" />
                          {member.email}
                        </span>
                        {member.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" aria-hidden="true" />
                            {member.phone}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={getRoleBadgeTone(member.role)}>
                          {isOwner && <Crown className="h-3 w-3" aria-hidden="true" />}
                          {ROLE_LABELS[member.role]}
                        </Badge>
                        {member.role === UserRole.STAFF &&
                          member.customPermissions &&
                          member.customPermissions.length > 0 && (
                            <span className="text-[11px] text-zinc-500">
                              {member.customPermissions.length} custom{' '}
                              {member.customPermissions.length === 1
                                ? 'permission'
                                : 'permissions'}
                            </span>
                          )}
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <Badge tone={getStatusBadgeTone(member.status)}>
                        {STATUS_LABELS[member.status] || member.status}
                      </Badge>
                    </td>

                    <td className="px-4 py-4 text-xs text-zinc-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatTimestamp(member.lastLoginAt)}
                      </span>
                    </td>

                    <td className="py-4 pl-4 pr-5 text-right">
                      {isOwner ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400">
                          <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                          Protected Owner
                        </span>
                      ) : manageable ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<UserCog className="h-3.5 w-3.5" />}
                            onClick={() => openRoleEditor(member)}
                          >
                            Edit Role
                          </Button>
                          {member.role === UserRole.STAFF && (
                            <Button
                              variant="ghost"
                              size="sm"
                              leftIcon={<Sliders className="h-3.5 w-3.5" />}
                              onClick={() => openPermissionsEditor(member)}
                            >
                              Permissions
                            </Button>
                          )}
                          {disabled ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={<UserCheck className="h-3.5 w-3.5 text-emerald-700" />}
                              onClick={() =>
                                setStatusTarget({ member, action: 'reactivate' })
                              }
                            >
                              Reactivate
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              leftIcon={<UserX className="h-3.5 w-3.5 text-red-600" />}
                              onClick={() =>
                                setStatusTarget({ member, action: 'deactivate' })
                              }
                            >
                              Deactivate
                            </Button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="lg:hidden divide-y divide-zinc-100">
          {staff.map((member) => {
            const isSelf = member.uid === currentUserUid;
            const isOwner = member.role === UserRole.OWNER;
            const disabled = isMemberDisabled(member.status);
            const manageable = canManageMember(member.role, member.uid);

            return (
              <div
                key={member.uid}
                className={`p-4 space-y-3 ${disabled ? 'bg-zinc-50/70 opacity-80' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-zinc-900 truncate">{member.name}</p>
                      {isSelf && (
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-600">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 truncate">{member.email}</p>
                    {member.phone && (
                      <p className="text-xs text-zinc-500">{member.phone}</p>
                    )}
                  </div>
                  <Badge tone={getStatusBadgeTone(member.status)}>
                    {STATUS_LABELS[member.status] || member.status}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                  <Badge tone={getRoleBadgeTone(member.role)}>
                    {isOwner && <Crown className="h-3 w-3" aria-hidden="true" />}
                    {ROLE_LABELS[member.role]}
                  </Badge>
                  <span>Last login: {formatTimestamp(member.lastLoginAt)}</span>
                </div>

                {member.role === UserRole.STAFF &&
                  member.customPermissions &&
                  member.customPermissions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {member.customPermissions.map((p) => (
                        <span
                          key={p}
                          className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-700"
                        >
                          {PERMISSION_METADATA[p]?.label || p}
                        </span>
                      ))}
                    </div>
                  )}

                {manageable && !isOwner && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<UserCog className="h-3.5 w-3.5" />}
                      onClick={() => openRoleEditor(member)}
                    >
                      Edit Role
                    </Button>
                    {member.role === UserRole.STAFF && (
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Sliders className="h-3.5 w-3.5" />}
                        onClick={() => openPermissionsEditor(member)}
                      >
                        Permissions
                      </Button>
                    )}
                    {disabled ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setStatusTarget({ member, action: 'reactivate' })}
                      >
                        Reactivate
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setStatusTarget({ member, action: 'deactivate' })}
                      >
                        Deactivate
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Pending Invitations */}
      {invites.length > 0 && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-100">
            <h3 className="text-sm font-semibold text-zinc-900">Pending Invitations</h3>
            <p className="text-xs text-zinc-500">
              Automatically activated when the invited person signs in with their verified email.
            </p>
          </div>

          <div className="divide-y divide-zinc-100">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-zinc-900">{inv.name}</span>
                    <Badge tone={getRoleBadgeTone(inv.role)}>{ROLE_LABELS[inv.role]}</Badge>
                    <Badge tone="warning">Pending Sign-In</Badge>
                  </div>
                  <p className="text-xs text-zinc-500">
                    {inv.email}
                    {inv.phone ? ` · ${inv.phone}` : ''}
                    {inv.invitedByName ? ` · Invited by ${inv.invitedByName}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setInviteRoleTarget(inv);
                      setInviteNextRole(inv.role);
                      setInviteNextPerms(
                        inv.customPermissions && inv.customPermissions.length > 0
                          ? [...inv.customPermissions]
                          : [...DEFAULT_STAFF_PERMISSIONS]
                      );
                    }}
                  >
                    Edit Role
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                    onClick={() => setRevokeTarget(inv)}
                  >
                    Revoke
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Edit Staff Role Modal */}
      <Modal
        open={Boolean(roleTarget) && !roleConfirmOpen}
        onClose={() => !saving && setRoleTarget(null)}
        title={roleTarget ? `Edit Role — ${roleTarget.name}` : 'Edit Role'}
        description="Select the new role for this team member."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRoleTarget(null)} disabled={saving}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={
                !roleTarget ||
                (selectedRole === roleTarget.role && selectedRole !== UserRole.STAFF)
              }
              onClick={() => setRoleConfirmOpen(true)}
            >
              Continue
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <RoleSelector
            value={selectedRole}
            onChange={setSelectedRole}
            availableRoles={assignableRoles}
            disabled={saving}
          />
          {selectedRole === UserRole.STAFF && (
            <CustomPermissionsEditor
              value={selectedCustomPerms}
              onChange={setSelectedCustomPerms}
              disabled={saving}
            />
          )}
        </div>
      </Modal>

      {/* Confirm Role Change Dialog */}
      <ConfirmDialog
        open={roleConfirmOpen && Boolean(roleTarget)}
        onClose={() => !saving && setRoleConfirmOpen(false)}
        onConfirm={() => void handleConfirmRoleChange()}
        title="Confirm Role Change"
        description={
          roleTarget
            ? `Change ${roleTarget.name}'s role from ${ROLE_LABELS[roleTarget.role]} to ${ROLE_LABELS[selectedRole]}? Their workspace permissions will update immediately.`
            : ''
        }
        confirmLabel="Change Role"
        loading={saving}
      />

      {/* Edit Custom Permissions Modal (for STAFF) */}
      <Modal
        open={Boolean(permsTarget)}
        onClose={() => !saving && setPermsTarget(null)}
        title={permsTarget ? `Custom Permissions — ${permsTarget.name}` : 'Custom Permissions'}
        description="Choose exactly which operational areas this Staff member can access."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPermsTarget(null)} disabled={saving}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saving}
              onClick={() => void handleSaveCustomPermissions()}
            >
              Save Permissions
            </Button>
          </>
        }
      >
        <CustomPermissionsEditor
          value={editingPerms}
          onChange={setEditingPerms}
          disabled={saving}
        />
      </Modal>

      {/* Deactivate / Reactivate Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => !saving && setStatusTarget(null)}
        onConfirm={() => void handleConfirmStatusToggle()}
        title={
          statusTarget?.action === 'deactivate'
            ? `Deactivate ${statusTarget.member.name}?`
            : `Reactivate ${statusTarget?.member.name}?`
        }
        description={
          statusTarget?.action === 'deactivate'
            ? `Deactivating ${statusTarget.member.name} immediately blocks their access to this restaurant while preserving all historical order attribution.`
            : `Reactivating ${statusTarget?.member.name} restores their ${
                statusTarget ? ROLE_LABELS[statusTarget.member.role] : ''
              } access immediately.`
        }
        confirmLabel={statusTarget?.action === 'deactivate' ? 'Deactivate Access' : 'Reactivate'}
        destructive={statusTarget?.action === 'deactivate'}
        loading={saving}
      />

      {/* Edit Pending Invite Role Modal */}
      <Modal
        open={Boolean(inviteRoleTarget)}
        onClose={() => !saving && setInviteRoleTarget(null)}
        title={
          inviteRoleTarget
            ? `Update Invitation — ${inviteRoleTarget.name}`
            : 'Update Invitation'
        }
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setInviteRoleTarget(null)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saving}
              onClick={() => void handleSaveInviteRole()}
            >
              Update Invite
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <RoleSelector
            value={inviteNextRole}
            onChange={setInviteNextRole}
            availableRoles={assignableRoles}
            disabled={saving}
          />
          {inviteNextRole === UserRole.STAFF && (
            <CustomPermissionsEditor
              value={inviteNextPerms}
              onChange={setInviteNextPerms}
              disabled={saving}
            />
          )}
        </div>
      </Modal>

      {/* Revoke Pending Invite Dialog */}
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => !saving && setRevokeTarget(null)}
        onConfirm={() => void handleConfirmRevokeInvite()}
        title="Revoke Pending Invitation?"
        description={
          revokeTarget
            ? `Remove the pending invitation for ${revokeTarget.name} (${revokeTarget.email})? They will no longer automatically join when signing in.`
            : ''
        }
        confirmLabel="Revoke Invitation"
        destructive
        loading={saving}
      />
    </div>
  );
}
