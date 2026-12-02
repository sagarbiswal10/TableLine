import { useEffect, useState, type FormEvent } from 'react';
import { MailCheck } from 'lucide-react';
import { UserRole } from '../../../constants/roles';
import { DEFAULT_STAFF_PERMISSIONS } from '../../../services/permissionService';
import type { InviteStaffInput } from '../../../services/staffService';
import type { Permission } from '../../../types/models';
import {
  validateStaffFormInput,
  type StaffFormErrors,
} from '../../../utils/settingsValidators';
import { Button, Input, Modal } from '../../ui';
import { CustomPermissionsEditor } from './PermissionMatrix';
import { RoleSelector } from './RoleSelector';

export interface StaffFormProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: InviteStaffInput) => Promise<void>;
  assignableRoles: readonly UserRole[];
  saving?: boolean;
}

export function StaffForm({
  open,
  onClose,
  onSubmit,
  assignableRoles,
  saving = false,
}: StaffFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>(UserRole.MANAGER);
  const [customPermissions, setCustomPermissions] = useState<Permission[]>([
    ...DEFAULT_STAFF_PERMISSIONS,
  ]);
  const [errors, setErrors] = useState<StaffFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setEmail('');
      setPhone('');
      setRole(assignableRoles.includes(UserRole.MANAGER) ? UserRole.MANAGER : assignableRoles[0] || UserRole.STAFF);
      setCustomPermissions([...DEFAULT_STAFF_PERMISSIONS]);
      setErrors({});
      setSubmitError(null);
    }
  }, [open, assignableRoles]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateStaffFormInput({ name, email, phone, role });
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    try {
      await onSubmit({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        role,
        customPermissions: role === UserRole.STAFF ? customPermissions : [],
      });
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to send staff invitation.'
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title="Invite Staff Member"
      description="Assign a role and add a team member without creating or sharing passwords."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="invite-staff-form"
            variant="primary"
            loading={saving}
          >
            {saving ? 'Adding Staff...' : 'Send Invite'}
          </Button>
        </>
      }
    >
      <form id="invite-staff-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {submitError}
          </div>
        )}

        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
          <MailCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong>Passwordless activation:</strong> Share the sign-in link with this team member.
            Once they sign in or register using this verified email address, their assigned role activates automatically.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Full Name"
            required
            placeholder="e.g., Rahul Sharma"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            error={errors.name}
          />
          <Input
            label="Email Address"
            type="email"
            required
            placeholder="rahul@yourrestaurant.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            error={errors.email}
          />
        </div>

        <Input
          label="Phone Number (optional)"
          type="tel"
          placeholder="+91 98765 43210"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
          }}
          error={errors.phone}
        />

        <div className="space-y-2">
          <label className="block text-sm font-medium text-zinc-800">
            Assigned Role <span className="text-red-600">*</span>
          </label>
          <RoleSelector
            value={role}
            onChange={setRole}
            availableRoles={assignableRoles}
            disabled={saving}
          />
          {errors.role && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {errors.role}
            </p>
          )}
        </div>

        {role === UserRole.STAFF && (
          <CustomPermissionsEditor
            value={customPermissions}
            onChange={setCustomPermissions}
            disabled={saving}
          />
        )}
      </form>
    </Modal>
  );
}
