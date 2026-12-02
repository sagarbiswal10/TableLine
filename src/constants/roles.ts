export enum UserRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  KITCHEN = 'KITCHEN',
  STAFF = 'STAFF',
}

export const USER_ROLES = {
  OWNER: UserRole.OWNER,
  ADMIN: UserRole.ADMIN,
  MANAGER: UserRole.MANAGER,
  KITCHEN: UserRole.KITCHEN,
  STAFF: UserRole.STAFF,
} as const;

export enum MemberStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  PENDING = 'PENDING',
  // Legacy values preserved for backward compatibility with existing Firestore docs
  INVITED = 'INVITED',
  SUSPENDED = 'SUSPENDED',
}

export enum OrderStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  PREPARING = 'PREPARING',
  READY = 'READY',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum PaymentStatus {
  UNPAID = 'UNPAID',
  PAID = 'PAID',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export enum OrderType {
  DINE_IN = 'DINE_IN',
  COUNTER = 'COUNTER',
  TAKEAWAY = 'TAKEAWAY',
}

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.OWNER]: 'Owner',
  [UserRole.ADMIN]: 'Admin',
  [UserRole.MANAGER]: 'Manager',
  [UserRole.KITCHEN]: 'Kitchen',
  [UserRole.STAFF]: 'Staff',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  [UserRole.OWNER]: 'Full control over restaurant, billing readiness, staff, settings, and operations.',
  [UserRole.ADMIN]: 'Manage menu, tables, orders, branding, settings, and non-owner team members.',
  [UserRole.MANAGER]: 'Manage day-to-day operations: menu, tables, live orders, kitchen, and pause ordering.',
  [UserRole.KITCHEN]: 'Focused Kitchen Display access to prepare and update active orders.',
  [UserRole.STAFF]: 'Customizable staff role with permissions assigned by Owner or Admin.',
};

export const STATUS_LABELS: Record<MemberStatus, string> = {
  [MemberStatus.ACTIVE]: 'Active',
  [MemberStatus.INACTIVE]: 'Inactive',
  [MemberStatus.PENDING]: 'Pending',
  [MemberStatus.INVITED]: 'Pending',
  [MemberStatus.SUSPENDED]: 'Inactive',
};

export function isMemberDisabled(status: MemberStatus | string | null | undefined): boolean {
  return status === MemberStatus.INACTIVE || status === MemberStatus.SUSPENDED;
}

export function isMemberActive(status: MemberStatus | string | null | undefined): boolean {
  return status === MemberStatus.ACTIVE;
}

export const ADMIN_ACCESS_ROLES: readonly UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.STAFF,
];

export const KITCHEN_ACCESS_ROLES: readonly UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.KITCHEN,
  UserRole.STAFF,
];
