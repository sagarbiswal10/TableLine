import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit as fbLimit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { VALIDATION_LIMITS } from '../constants/defaults';
import { MemberStatus, ROLE_LABELS, UserRole } from '../constants/roles';
import { db } from '../lib/firebase';
import { AppServiceError, handleFirestoreError, OperationType } from '../lib/firestoreError';
import type {
  AuditLogEntry,
  Permission,
  Restaurant,
  StaffInvite,
  StaffMember,
} from '../types/models';
import {
  canManageTargetStaff,
  DEFAULT_STAFF_PERMISSIONS,
  sanitizeCustomPermissions,
} from './permissionService';
import { buildAuditLogPayload, type SettingsActor } from './settingsService';
import { validateStaffFormInput } from '../utils/settingsValidators';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase().slice(0, VALIDATION_LIMITS.EMAIL_MAX);
}

/**
 * Deterministic alphanumeric key derived from normalized email for safe Firestore document IDs.
 */
export function buildEmailHash(email: string): string {
  const clean = normalizeEmail(email);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `em_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export function subscribeToStaff(
  restaurantId: string,
  onUpdate: (staff: StaffMember[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(
    collection(db, 'restaurants', restaurantId, 'staff'),
    where('restaurantId', '==', restaurantId),
    fbLimit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as StaffMember), uid: d.id }));
      list.sort((a, b) => {
        const rank: Record<UserRole, number> = {
          [UserRole.OWNER]: 0,
          [UserRole.ADMIN]: 1,
          [UserRole.MANAGER]: 2,
          [UserRole.KITCHEN]: 3,
          [UserRole.STAFF]: 4,
        };
        const diff = (rank[a.role] ?? 9) - (rank[b.role] ?? 9);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name);
      });
      onUpdate(list);
    },
    () => {
      onError('Unable to load staff members right now.');
    }
  );
}

export function subscribeToStaffInvites(
  restaurantId: string,
  onUpdate: (invites: StaffInvite[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = query(
    collection(db, 'restaurants', restaurantId, 'staffInvites'),
    where('restaurantId', '==', restaurantId),
    fbLimit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as StaffInvite), id: d.id }))
        .filter((inv) => inv.status === MemberStatus.PENDING);
      list.sort((a, b) => a.name.localeCompare(b.name));
      onUpdate(list);
    },
    () => {
      onError('Unable to load pending staff invitations.');
    }
  );
}

export function subscribeToAuditLogs(
  restaurantId: string,
  onUpdate: (logs: AuditLogEntry[]) => void,
  onError: (message: string) => void,
  maxItems: number = 30
): Unsubscribe {
  const col = collection(db, 'restaurants', restaurantId, 'auditLogs');
  let activeUnsub: Unsubscribe | null = null;
  let disposed = false;

  const primaryQuery = query(
    col,
    where('restaurantId', '==', restaurantId),
    orderBy('createdAt', 'desc'),
    fbLimit(maxItems)
  );

  const attachFallback = () => {
    if (disposed) return;
    const fallbackQuery = query(
      col,
      where('restaurantId', '==', restaurantId),
      fbLimit(maxItems)
    );
    activeUnsub = onSnapshot(
      fallbackQuery,
      (snap) => {
        if (disposed) return;
        const rows = snap.docs
          .map((d) => ({ ...(d.data() as AuditLogEntry), id: d.id }))
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        onUpdate(rows);
      },
      () => {
        if (!disposed) onError('Unable to load activity log.');
      }
    );
  };

  activeUnsub = onSnapshot(
    primaryQuery,
    (snap) => {
      if (disposed) return;
      onUpdate(snap.docs.map((d) => ({ ...(d.data() as AuditLogEntry), id: d.id })));
    },
    (err) => {
      if (disposed) return;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('index') || msg.includes('failed-precondition')) {
        attachFallback();
        return;
      }
      onError('Unable to load activity log.');
    }
  );

  return () => {
    disposed = true;
    if (activeUnsub) activeUnsub();
  };
}

export async function getStaffMemberDoc(
  restaurantId: string,
  uid: string
): Promise<StaffMember | null> {
  try {
    const snap = await getDoc(doc(db, 'restaurants', restaurantId, 'staff', uid));
    if (!snap.exists()) return null;
    return { ...(snap.data() as StaffMember), uid: snap.id };
  } catch {
    return null;
  }
}

export async function recordStaffLastLogin(
  restaurantId: string,
  uid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'restaurants', restaurantId, 'staff', uid), {
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical telemetry — ignore if offline or unverified
  }
}

export interface InviteStaffInput {
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  customPermissions?: Permission[];
}

/**
 * Creates a secure pending staff invitation without ever collecting or storing passwords.
 * When the invited user signs in via Firebase Auth with this verified email, AuthContext
 * automatically activates their membership with the assigned role.
 */
export async function inviteStaffMember(
  restaurant: Restaurant,
  actor: SettingsActor,
  input: InviteStaffInput,
  existingStaff: readonly StaffMember[],
  existingInvites: readonly StaffInvite[]
): Promise<void> {
  const errors = validateStaffFormInput(input);
  const firstErr = Object.values(errors)[0];
  if (firstErr) {
    throw new AppServiceError('validation-error', firstErr);
  }

  const email = normalizeEmail(input.email);
  const cleanName = input.name.trim().slice(0, VALIDATION_LIMITS.USER_NAME_MAX);
  const cleanPhone = input.phone.trim().slice(0, VALIDATION_LIMITS.PHONE_MAX);

  if (existingStaff.some((s) => normalizeEmail(s.email) === email)) {
    throw new AppServiceError(
      'duplicate-staff',
      `${email} is already a staff member of ${restaurant.name}.`
    );
  }

  if (existingInvites.some((inv) => normalizeEmail(inv.email) === email && inv.status === MemberStatus.PENDING)) {
    throw new AppServiceError(
      'duplicate-invite',
      `A pending invitation already exists for ${email}.`
    );
  }

  const emailHash = buildEmailHash(email);
  const inviteId = `${emailHash}`;
  const lookupId = `${restaurant.restaurantId}_${emailHash}`;
  const customPermissions =
    input.role === UserRole.STAFF
      ? sanitizeCustomPermissions(
          input.customPermissions && input.customPermissions.length > 0
            ? input.customPermissions
            : DEFAULT_STAFF_PERMISSIONS
        )
      : [];

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const inviteRef = doc(db, 'restaurants', restaurant.restaurantId, 'staffInvites', inviteId);
  batch.set(inviteRef, {
    id: inviteId,
    emailHash,
    restaurantId: restaurant.restaurantId,
    restaurantName: restaurant.name,
    restaurantSlug: restaurant.slug,
    name: cleanName,
    email,
    phone: cleanPhone,
    role: input.role,
    status: MemberStatus.PENDING,
    customPermissions,
    invitedBy: actor.uid,
    invitedByName: (actor.name || 'Admin').trim().slice(0, 120) || 'Admin',
    createdAt: now,
    updatedAt: now,
  });

  const lookupRef = doc(db, 'staffInviteLookup', lookupId);
  batch.set(lookupRef, {
    id: lookupId,
    email,
    restaurantId: restaurant.restaurantId,
    restaurantName: restaurant.name,
    restaurantSlug: restaurant.slug,
    inviteId,
    role: input.role,
    status: MemberStatus.PENDING,
    createdAt: now,
    updatedAt: now,
  });

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: 'STAFF_CREATED',
      targetId: inviteId,
      targetName: cleanName,
      summary: `Invited ${cleanName} (${email}) as ${ROLE_LABELS[input.role]}`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `restaurants/${restaurant.restaurantId}/staffInvites/${inviteId}`
    );
  }
}

/**
 * Discovers any pending staff invitations matching the signed-in user's verified email
 * and atomically claims them into restaurants/{restaurantId}/staff/{uid} and userMemberships.
 */
export async function claimPendingInvitesForUser(user: User): Promise<number> {
  if (!user.email || !user.emailVerified) return 0;
  const email = normalizeEmail(user.email);
  let claimedCount = 0;

  try {
    const lookupSnap = await getDocs(
      query(
        collection(db, 'staffInviteLookup'),
        where('email', '==', email),
        fbLimit(20)
      )
    );

    const pendingLookups = lookupSnap.docs
      .map((d) => d.data() as {
        id: string;
        restaurantId: string;
        restaurantName: string;
        restaurantSlug: string;
        inviteId: string;
        role: UserRole;
        status: MemberStatus;
      })
      .filter((entry) => entry.status === MemberStatus.PENDING);

    for (const lookup of pendingLookups) {
      try {
        const inviteRef = doc(
          db,
          'restaurants',
          lookup.restaurantId,
          'staffInvites',
          lookup.inviteId
        );
        const inviteSnap = await getDoc(inviteRef);
        if (!inviteSnap.exists()) continue;

        const invite = inviteSnap.data() as StaffInvite;
        if (invite.status !== MemberStatus.PENDING) continue;
        if (normalizeEmail(invite.email) !== email) continue;
        if (invite.role === UserRole.OWNER) continue;

        const staffRef = doc(db, 'restaurants', lookup.restaurantId, 'staff', user.uid);
        const existingStaffSnap = await getDoc(staffRef);
        if (existingStaffSnap.exists()) continue;

        const membershipRef = doc(
          db,
          'userMemberships',
          user.uid,
          'restaurants',
          lookup.restaurantId
        );
        const lookupRef = doc(db, 'staffInviteLookup', lookup.id);
        const cleanPerms = sanitizeCustomPermissions(invite.customPermissions);
        const now = serverTimestamp();

        const batch = writeBatch(db);
        batch.set(staffRef, {
          uid: user.uid,
          restaurantId: lookup.restaurantId,
          name: (invite.name || user.displayName || email.split('@')[0] || 'Staff').slice(
            0,
            VALIDATION_LIMITS.USER_NAME_MAX
          ),
          email,
          phone: invite.phone || '',
          role: invite.role,
          status: MemberStatus.ACTIVE,
          ...(cleanPerms.length > 0 ? { customPermissions: cleanPerms } : {}),
          invitedBy: invite.invitedBy,
          inviteId: invite.id,
          lastLoginAt: now,
          createdAt: now,
          updatedAt: now,
        });

        batch.set(membershipRef, {
          restaurantId: lookup.restaurantId,
          restaurantName: invite.restaurantName,
          restaurantSlug: invite.restaurantSlug,
          role: invite.role,
          status: MemberStatus.ACTIVE,
          ...(cleanPerms.length > 0 ? { customPermissions: cleanPerms } : {}),
          createdAt: now,
          updatedAt: now,
        });

        batch.update(inviteRef, {
          status: MemberStatus.ACTIVE,
          claimedByUid: user.uid,
          updatedAt: now,
        });

        batch.update(lookupRef, {
          status: MemberStatus.ACTIVE,
          updatedAt: now,
        });

        await batch.commit();
        claimedCount += 1;
      } catch {
        // Continue claiming remaining invites even if one fails
      }
    }
  } catch {
    // Non-blocking on login if user has no invites or offline
  }

  return claimedCount;
}

export async function updateStaffRole(
  restaurant: Restaurant,
  actor: SettingsActor,
  target: StaffMember,
  nextRole: UserRole,
  nextCustomPermissions?: Permission[]
): Promise<void> {
  if (
    !canManageTargetStaff(
      { role: actor.role, status: MemberStatus.ACTIVE },
      target.role,
      { actorUid: actor.uid, targetUid: target.uid }
    )
  ) {
    throw new AppServiceError(
      'forbidden',
      'You do not have permission to change this team member’s role.'
    );
  }
  if (nextRole === UserRole.OWNER) {
    throw new AppServiceError('forbidden', 'Cannot assign the Owner role to another user.');
  }

  const sanitizedPerms =
    nextRole === UserRole.STAFF
      ? sanitizeCustomPermissions(
          nextCustomPermissions && nextCustomPermissions.length > 0
            ? nextCustomPermissions
            : target.customPermissions && target.customPermissions.length > 0
            ? target.customPermissions
            : DEFAULT_STAFF_PERMISSIONS
        )
      : [];

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'restaurants', restaurant.restaurantId, 'staff', target.uid), {
    role: nextRole,
    customPermissions: sanitizedPerms,
    updatedAt: now,
  });

  batch.update(
    doc(db, 'userMemberships', target.uid, 'restaurants', restaurant.restaurantId),
    {
      role: nextRole,
      customPermissions: sanitizedPerms,
      updatedAt: now,
    }
  );

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: 'STAFF_ROLE_CHANGED',
      targetId: target.uid,
      targetName: target.name,
      summary: `Changed ${target.name}'s role from ${ROLE_LABELS[target.role]} to ${ROLE_LABELS[nextRole]}`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `restaurants/${restaurant.restaurantId}/staff/${target.uid}`
    );
  }
}

export async function updateStaffCustomPermissions(
  restaurant: Restaurant,
  actor: SettingsActor,
  target: StaffMember,
  permissions: Permission[]
): Promise<void> {
  if (
    !canManageTargetStaff(
      { role: actor.role, status: MemberStatus.ACTIVE },
      target.role,
      { actorUid: actor.uid, targetUid: target.uid }
    )
  ) {
    throw new AppServiceError(
      'forbidden',
      'You do not have permission to edit permissions for this team member.'
    );
  }

  const sanitized = sanitizeCustomPermissions(permissions);
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'restaurants', restaurant.restaurantId, 'staff', target.uid), {
    customPermissions: sanitized,
    updatedAt: now,
  });

  batch.update(
    doc(db, 'userMemberships', target.uid, 'restaurants', restaurant.restaurantId),
    {
      customPermissions: sanitized,
      updatedAt: now,
    }
  );

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: 'STAFF_PERMISSIONS_CHANGED',
      targetId: target.uid,
      targetName: target.name,
      summary: `Updated custom permissions for ${target.name} (${sanitized.length} granted)`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `restaurants/${restaurant.restaurantId}/staff/${target.uid}`
    );
  }
}

export async function setStaffStatus(
  restaurant: Restaurant,
  actor: SettingsActor,
  target: StaffMember,
  nextStatus: MemberStatus.ACTIVE | MemberStatus.INACTIVE
): Promise<void> {
  if (
    !canManageTargetStaff(
      { role: actor.role, status: MemberStatus.ACTIVE },
      target.role,
      { actorUid: actor.uid, targetUid: target.uid }
    )
  ) {
    throw new AppServiceError(
      'forbidden',
      'You do not have permission to change this team member’s access status.'
    );
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'restaurants', restaurant.restaurantId, 'staff', target.uid), {
    status: nextStatus,
    updatedAt: now,
  });

  batch.update(
    doc(db, 'userMemberships', target.uid, 'restaurants', restaurant.restaurantId),
    {
      status: nextStatus,
      updatedAt: now,
    }
  );

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: nextStatus === MemberStatus.INACTIVE ? 'STAFF_DEACTIVATED' : 'STAFF_REACTIVATED',
      targetId: target.uid,
      targetName: target.name,
      summary:
        nextStatus === MemberStatus.INACTIVE
          ? `Deactivated access for ${target.name} (${ROLE_LABELS[target.role]})`
          : `Reactivated access for ${target.name} (${ROLE_LABELS[target.role]})`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `restaurants/${restaurant.restaurantId}/staff/${target.uid}`
    );
  }
}

export async function updatePendingInviteRole(
  restaurant: Restaurant,
  actor: SettingsActor,
  invite: StaffInvite,
  nextRole: UserRole,
  nextCustomPermissions?: Permission[]
): Promise<void> {
  if (nextRole === UserRole.OWNER) {
    throw new AppServiceError('forbidden', 'Cannot assign the Owner role.');
  }
  const cleanPerms =
    nextRole === UserRole.STAFF
      ? sanitizeCustomPermissions(
          nextCustomPermissions && nextCustomPermissions.length > 0
            ? nextCustomPermissions
            : DEFAULT_STAFF_PERMISSIONS
        )
      : [];

  const lookupId = `${restaurant.restaurantId}_${invite.emailHash}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(
    doc(db, 'restaurants', restaurant.restaurantId, 'staffInvites', invite.id),
    {
      role: nextRole,
      customPermissions: cleanPerms,
      updatedAt: now,
    }
  );

  batch.update(doc(db, 'staffInviteLookup', lookupId), {
    role: nextRole,
    updatedAt: now,
  });

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: 'STAFF_ROLE_CHANGED',
      targetId: invite.id,
      targetName: invite.name,
      summary: `Updated pending invitation for ${invite.name} from ${ROLE_LABELS[invite.role]} to ${ROLE_LABELS[nextRole]}`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `restaurants/${restaurant.restaurantId}/staffInvites/${invite.id}`
    );
  }
}

export async function revokePendingInvite(
  restaurant: Restaurant,
  actor: SettingsActor,
  invite: StaffInvite
): Promise<void> {
  const lookupId = `${restaurant.restaurantId}_${invite.emailHash}`;
  const batch = writeBatch(db);

  batch.delete(
    doc(db, 'restaurants', restaurant.restaurantId, 'staffInvites', invite.id)
  );
  batch.delete(doc(db, 'staffInviteLookup', lookupId));

  const logRef = doc(collection(db, 'restaurants', restaurant.restaurantId, 'auditLogs'));
  batch.set(
    logRef,
    buildAuditLogPayload(restaurant.restaurantId, logRef.id, actor, {
      action: 'STAFF_DEACTIVATED',
      targetId: invite.id,
      targetName: invite.name,
      summary: `Revoked pending invitation for ${invite.name} (${invite.email})`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `restaurants/${restaurant.restaurantId}/staffInvites/${invite.id}`
    );
  }
}
