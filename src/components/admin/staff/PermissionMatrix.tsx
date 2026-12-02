import { Check, Minus, Sliders } from 'lucide-react';
import { ROLE_LABELS, UserRole } from '../../../constants/roles';
import {
  ALL_PERMISSIONS,
  PERMISSION_METADATA,
  ROLE_PERMISSION_MATRIX,
  STAFF_ASSIGNABLE_PERMISSIONS,
} from '../../../services/permissionService';
import type { Permission } from '../../../types/models';
import { Card } from '../../ui';

const MATRIX_ROLES: readonly UserRole[] = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.KITCHEN,
  UserRole.STAFF,
];

const GROUPS: readonly (
  | 'Operations'
  | 'Analytics'
  | 'Menu & Storefront'
  | 'Administration'
)[] = ['Operations', 'Analytics', 'Menu & Storefront', 'Administration'];

export interface CustomPermissionsEditorProps {
  value: Permission[];
  onChange: (next: Permission[]) => void;
  disabled?: boolean;
}

export function CustomPermissionsEditor({
  value,
  onChange,
  disabled = false,
}: CustomPermissionsEditorProps) {
  const togglePermission = (perm: Permission) => {
    const exists = value.includes(perm);
    if (exists) {
      onChange(value.filter((p) => p !== perm));
    } else {
      onChange([...value, perm]);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
        <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
        Custom Staff Permissions
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {STAFF_ASSIGNABLE_PERMISSIONS.map((perm) => {
          const meta = PERMISSION_METADATA[perm];
          const checked = value.includes(perm);
          return (
            <label
              key={perm}
              className={`flex items-start gap-2.5 rounded-lg border p-3 transition-colors cursor-pointer ${
                checked
                  ? 'border-emerald-600/60 bg-emerald-50/50'
                  : 'border-zinc-200 bg-white hover:bg-zinc-50'
              } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={() => togglePermission(perm)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-700"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900">{meta.label}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500 leading-snug">
                  {meta.description}
                </p>
              </div>
            </label>
          );
        })}
      </div>
      <p className="text-[11px] text-zinc-500">
        Staff members cannot be granted Staff Management, Restaurant Settings, or Owner permissions.
      </p>
    </div>
  );
}

export function PermissionMatrix() {
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-5 py-4 border-b border-zinc-100">
        <h3 className="text-sm font-semibold text-zinc-900">Role Permission Matrix</h3>
        <p className="mt-0.5 text-xs text-zinc-500">
          Permissions enforced across routes, workspace actions, and Firestore security rules.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left border-collapse">
          <thead>
            <tr className="border-b border-zinc-100 bg-zinc-50/80 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <th className="py-3 pl-5 pr-4">Capability</th>
              {MATRIX_ROLES.map((role) => (
                <th key={role} className="px-3 py-3 text-center">
                  {ROLE_LABELS[role]}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-zinc-100 text-sm">
            {GROUPS.map((group) => {
              const perms = ALL_PERMISSIONS.filter(
                (p) => PERMISSION_METADATA[p].group === group && p !== 'delete_restaurant'
              );
              return (
                <FragmentGroup key={group} group={group} perms={perms} />
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function FragmentGroup({
  group,
  perms,
}: {
  group: string;
  perms: readonly Permission[];
}) {
  return (
    <>
      <tr className="bg-zinc-50/40">
        <td
          colSpan={MATRIX_ROLES.length + 1}
          className="px-5 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500"
        >
          {group}
        </td>
      </tr>
      {perms.map((perm) => {
        const meta = PERMISSION_METADATA[perm];
        const isStaffAssignable = STAFF_ASSIGNABLE_PERMISSIONS.includes(perm);
        return (
          <tr key={perm} className="hover:bg-zinc-50/60">
            <td className="py-3 pl-5 pr-4">
              <p className="text-sm font-medium text-zinc-900">{meta.label}</p>
              <p className="text-xs text-zinc-500">{meta.description}</p>
            </td>
            {MATRIX_ROLES.map((role) => {
              const allowed = ROLE_PERMISSION_MATRIX[role].includes(perm);
              const isKitchenConditional =
                role === UserRole.KITCHEN && perm === 'pause_ordering';
              const isStaffCustom = role === UserRole.STAFF && isStaffAssignable;

              return (
                <td key={`${perm}-${role}`} className="px-3 py-3 text-center">
                  {allowed ? (
                    <span
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"
                      title="Included"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  ) : isKitchenConditional ? (
                    <span className="text-[11px] font-medium text-amber-700">Optional</span>
                  ) : isStaffCustom ? (
                    <span className="text-[11px] font-medium text-sky-700">Custom</span>
                  ) : (
                    <span
                      className="inline-flex h-6 w-6 items-center justify-center text-zinc-300"
                      title="Not granted"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                </td>
              );
            })}
          </tr>
        );
      })}
    </>
  );
}
