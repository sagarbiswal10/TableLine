import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Clock,
  Info,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { useActiveRestaurant } from '../../hooks/useActiveRestaurant';
import { useStaff } from '../../hooks/useStaff';
import { GeneralSettings } from '../../components/admin/settings/GeneralSettings';
import { BusinessHours } from '../../components/admin/settings/BusinessHours';
import { OrderingSettings } from '../../components/admin/settings/OrderingSettings';
import { NotificationSettings } from '../../components/admin/settings/NotificationSettings';
import { AdvancedSettings } from '../../components/admin/settings/AdvancedSettings';
import { ButtonLink, Card, ConfirmDialog, EmptyState, Loader } from '../../components/ui';

type SettingsSectionId =
  | 'general'
  | 'hours'
  | 'ordering'
  | 'staff'
  | 'notifications'
  | 'advanced';

interface SettingsNavItem {
  id: SettingsSectionId;
  label: string;
  description: string;
  icon: typeof Store;
}

const SETTINGS_SECTIONS: readonly SettingsNavItem[] = [
  {
    id: 'general',
    label: 'General',
    description: 'Profile, slug, contact & address',
    icon: Store,
  },
  {
    id: 'hours',
    label: 'Business Hours',
    description: 'Weekly shifts & manual overrides',
    icon: Clock,
  },
  {
    id: 'ordering',
    label: 'Ordering',
    description: 'Checkout rules & pause intake',
    icon: ShoppingBag,
  },
  {
    id: 'staff',
    label: 'Staff & Roles',
    description: 'Team access & permissions',
    icon: Users,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    description: 'Order sounds & browser alerts',
    icon: Bell,
  },
  {
    id: 'advanced',
    label: 'Advanced',
    description: 'Workspace ID & system status',
    icon: Info,
  },
];

export function AdminSettingsPage() {
  const { restaurantId, restaurant, loading } = useActiveRestaurant();
  const { staff, invites } = useStaff(restaurantId);

  const [activeSection, setActiveSection] = useState<SettingsSectionId>('general');
  const [sectionDirty, setSectionDirty] = useState(false);
  const [pendingSection, setPendingSection] = useState<SettingsSectionId | null>(null);

  const handleDirtyChange = useCallback((dirty: boolean) => {
    setSectionDirty(dirty);
  }, []);

  // Warn browser tab close/reload if unsaved changes exist
  useEffect(() => {
    if (!sectionDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [sectionDirty]);

  const handleSelectSection = (next: SettingsSectionId) => {
    if (next === activeSection) return;
    if (sectionDirty) {
      setPendingSection(next);
      return;
    }
    setActiveSection(next);
  };

  const confirmLeaveSection = () => {
    if (pendingSection) {
      setSectionDirty(false);
      setActiveSection(pendingSection);
      setPendingSection(null);
    }
  };

  if (loading) {
    return <Loader label="Loading restaurant settings…" />;
  }

  if (!restaurant) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <EmptyState
          icon={<Store className="h-5 w-5" />}
          title="No restaurant selected"
          description="Create or select a restaurant workspace to manage its operational settings."
          action={<ButtonLink to={ROUTES.ONBOARDING}>Create Restaurant</ButtonLink>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-zinc-900">
          Restaurant Settings
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Control how {restaurant.name} operates across your digital menu, ordering flow, and team workspace.
        </p>
      </div>

      {/* Mobile Section Tabs */}
      <div className="lg:hidden -mx-4 px-4 overflow-x-auto">
        <div className="inline-flex items-center gap-1.5 pb-1 min-w-full">
          {SETTINGS_SECTIONS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSection(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Split Layout: Left Navigation + Right Content Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <nav
          aria-label="Settings sections"
          className="hidden lg:block lg:col-span-3 sticky top-24"
        >
          <Card padding="none" className="overflow-hidden">
            <ul className="divide-y divide-zinc-100">
              {SETTINGS_SECTIONS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectSection(item.id)}
                      className={`w-full flex items-start gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-50/80 text-emerald-900 border-l-2 border-emerald-700'
                          : 'bg-white text-zinc-700 hover:bg-zinc-50 border-l-2 border-transparent'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 mt-0.5 shrink-0 ${
                          active ? 'text-emerald-700' : 'text-zinc-400'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold leading-tight">{item.label}</p>
                        <p className="mt-0.5 text-xs text-zinc-500 truncate">
                          {item.description}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </nav>

        <div className="lg:col-span-9 min-w-0">
          {activeSection === 'general' && (
            <GeneralSettings restaurant={restaurant} onDirtyChange={handleDirtyChange} />
          )}

          {activeSection === 'hours' && (
            <BusinessHours restaurant={restaurant} onDirtyChange={handleDirtyChange} />
          )}

          {activeSection === 'ordering' && (
            <OrderingSettings restaurant={restaurant} onDirtyChange={handleDirtyChange} />
          )}

          {activeSection === 'staff' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900">Staff & Roles</h2>
                <p className="mt-1 text-sm text-zinc-500">
                  Manage team members, assign roles, customize staff permissions, and review access logs.
                </p>
              </div>

              <Card padding="lg" className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
                    <p className="text-xs font-medium text-zinc-500">Team Members</p>
                    <p className="mt-1.5 font-mono text-2xl font-semibold text-zinc-900">
                      {staff.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
                    <p className="text-xs font-medium text-zinc-500">Pending Invites</p>
                    <p className="mt-1.5 font-mono text-2xl font-semibold text-zinc-900">
                      {invites.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
                    <p className="text-xs font-medium text-zinc-500">Role Tiers</p>
                    <p className="mt-1.5 text-sm font-semibold text-zinc-900">
                      Owner · Admin · Manager · Kitchen · Staff
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
                  <p className="text-xs text-zinc-500">
                    Open the dedicated Staff Management portal to invite team members, update roles, and inspect audit logs.
                  </p>
                  <ButtonLink
                    to={ROUTES.ADMIN_STAFF}
                    variant="primary"
                    size="sm"
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Open Staff Management
                  </ButtonLink>
                </div>
              </Card>
            </div>
          )}

          {activeSection === 'notifications' && (
            <NotificationSettings restaurant={restaurant} onDirtyChange={handleDirtyChange} />
          )}

          {activeSection === 'advanced' && <AdvancedSettings restaurant={restaurant} />}
        </div>
      </div>

      {/* Unsaved Changes Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingSection)}
        onClose={() => setPendingSection(null)}
        onConfirm={confirmLeaveSection}
        title="Unsaved changes"
        description="You have unsaved changes. If you leave this section now, your edits will be discarded."
        cancelLabel="Stay"
        confirmLabel="Leave"
        destructive
      />
    </div>
  );
}
