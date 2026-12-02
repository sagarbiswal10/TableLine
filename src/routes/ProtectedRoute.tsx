import type { ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ChefHat, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { ROUTES } from '../constants/routes';
import { ROLE_LABELS, UserRole } from '../constants/roles';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import type { Permission } from '../types/models';
import { Button, ButtonLink, Loader } from '../components/ui';

export interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: readonly UserRole[];
  requiredPermission?: Permission;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requiredPermission,
}: ProtectedRouteProps) {
  const { user, authLoading, memberships, activeRestaurantId, selectRestaurant, logout } =
    useAuth();
  const { role, isDisabled, loading: permissionsLoading, can } = usePermissions();
  const location = useLocation();
  const navigate = useNavigate();

  if (authLoading) {
    return <Loader fullScreen label="Checking your session…" />;
  }

  if (!user) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location }} replace />;
  }

  if (permissionsLoading && activeRestaurantId) {
    return <Loader fullScreen label="Verifying workspace access…" />;
  }

  // Disabled / deactivated staff lockout — zero restaurant data exposed
  if (isDisabled) {
    const otherActiveMemberships = memberships.filter(
      (m) => m.restaurantId !== activeRestaurantId && m.status === 'ACTIVE'
    );

    const handleSignOut = async () => {
      await logout();
      navigate(ROUTES.LOGIN, { replace: true });
    };

    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold text-zinc-900">Access Disabled</h1>
          <p className="mt-2 text-sm text-zinc-600 leading-relaxed">
            Your access to this restaurant has been disabled.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Contact your restaurant Owner or Admin if you believe this is a mistake.
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            {otherActiveMemberships.length > 0 && (
              <Button
                variant="primary"
                onClick={() => selectRestaurant(otherActiveMemberships[0].restaurantId)}
              >
                Switch to {otherActiveMemberships[0].restaurantName}
              </Button>
            )}
            <Button
              variant="secondary"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={() => void handleSignOut()}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Enforce centralized RBAC permission or allowedRoles when user belongs to a restaurant
  const roleBlocked = Boolean(
    allowedRoles && allowedRoles.length > 0 && role && !allowedRoles.includes(role)
  );
  const permissionBlocked = Boolean(requiredPermission && role && !can(requiredPermission));

  if (roleBlocked || permissionBlocked) {
    const isKitchenStaff = role === UserRole.KITCHEN;
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold text-zinc-900">Access restricted</h1>
          <p className="mt-2 text-sm text-zinc-600 leading-relaxed">
            Your current role ({role ? ROLE_LABELS[role] : 'Staff'}) does not have permission to
            open this section.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {isKitchenStaff ? (
              <ButtonLink
                to={ROUTES.ADMIN_KITCHEN}
                variant="dark"
                leftIcon={<ChefHat className="h-4 w-4" />}
              >
                Open Kitchen Display
              </ButtonLink>
            ) : (
              <ButtonLink to={ROUTES.ADMIN} variant="primary">
                Back to Dashboard
              </ButtonLink>
            )}
            <Button variant="secondary" onClick={() => window.history.back()}>
              Go back
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
