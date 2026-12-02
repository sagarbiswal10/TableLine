import { ROLE_DESCRIPTIONS, ROLE_LABELS, UserRole } from '../../../constants/roles';

export interface RoleSelectorProps {
  value: UserRole;
  onChange: (role: UserRole) => void;
  availableRoles?: readonly UserRole[];
  disabled?: boolean;
}

const DEFAULT_ASSIGNABLE_ROLES: readonly UserRole[] = [
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.KITCHEN,
  UserRole.STAFF,
];

export function RoleSelector({
  value,
  onChange,
  availableRoles = DEFAULT_ASSIGNABLE_ROLES,
  disabled = false,
}: RoleSelectorProps) {
  return (
    <div className="space-y-2" role="radiogroup" aria-label="Staff role">
      {availableRoles.map((role) => {
        const selected = value === role;
        return (
          <button
            key={role}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(role)}
            className={`w-full text-left rounded-xl border px-4 py-3 transition-colors cursor-pointer disabled:opacity-60 ${
              selected
                ? 'border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700'
                : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-zinc-900">
                {ROLE_LABELS[role]}
              </span>
              <span
                className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                  selected ? 'border-emerald-700 bg-emerald-700' : 'border-zinc-300 bg-white'
                }`}
              >
                {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-500 leading-relaxed">
              {ROLE_DESCRIPTIONS[role]}
            </p>
          </button>
        );
      })}
    </div>
  );
}
