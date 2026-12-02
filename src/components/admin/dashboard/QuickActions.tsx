import { Link } from 'react-router-dom';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
} from 'lucide-react';
import { ROUTES } from '../../../constants/routes';
import { usePermissions } from '../../../hooks/usePermissions';
import { useRestaurantSettings } from '../../../hooks/useRestaurantSettings';
import { useRestaurantStatus } from '../../../hooks/useRestaurantStatus';
import { useToast } from '../../../hooks/useToast';
import type { Restaurant } from '../../../types/models';

export interface QuickActionsProps {
  restaurant: Restaurant;
}

export function QuickActions({ restaurant }: QuickActionsProps) {
  const { can } = usePermissions();
  const status = useRestaurantStatus(restaurant);
  const { toggleOrderingPaused, saving } = useRestaurantSettings();
  const toast = useToast();

  const isPaused = status.orderingStatus === 'PAUSED';

  const handleToggleOrdering = async () => {
    try {
      const nextPaused = !isPaused;
      await toggleOrderingPaused(nextPaused, nextPaused ? 'Temporarily paused by staff' : '');
      if (nextPaused) {
        toast.info('Ordering paused', 'Customers can browse the menu, while checkout is paused.');
      } else {
        toast.success('Ordering resumed', 'Customer ordering is active again.');
      }
    } catch (err) {
      toast.error(
        'Could not update ordering status',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const links: {
    id: string;
    label: string;
    to: string;
    icon: typeof Plus;
    visible: boolean;
  }[] = [
    {
      id: 'add-menu-item',
      label: 'Add Menu Item',
      to: ROUTES.ADMIN_MENU,
      icon: Plus,
      visible: can('manage_menu') || can('edit_menu'),
    },
    {
      id: 'view-orders',
      label: 'View Orders',
      to: ROUTES.ADMIN_ORDERS,
      icon: ClipboardList,
      visible: can('view_orders'),
    },
    {
      id: 'open-kitchen',
      label: 'Open Kitchen',
      to: ROUTES.ADMIN_KITCHEN,
      icon: ChefHat,
      visible: can('access_kitchen'),
    },
    {
      id: 'manage-tables',
      label: 'Manage Tables',
      to: ROUTES.ADMIN_TABLES,
      icon: QrCode,
      visible: can('manage_tables'),
    },
    {
      id: 'view-analytics',
      label: 'View Analytics',
      to: ROUTES.ADMIN_ANALYTICS,
      icon: BarChart3,
      visible: can('view_analytics'),
    },
  ].filter((item) => item.visible);

  const canPause = can('pause_ordering');

  if (links.length === 0 && !canPause) return null;

  return (
    <section aria-label="Quick actions" className="no-print">
      <div className="flex flex-wrap items-center gap-2">
        {links.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.id}
              to={action.to}
              className="inline-flex items-center gap-2 min-h-[38px] rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900 transition-colors whitespace-nowrap"
            >
              <Icon className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
              <span>{action.label}</span>
            </Link>
          );
        })}

        {canPause && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleToggleOrdering()}
            className={`inline-flex items-center gap-2 min-h-[38px] rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
              isPaused
                ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            {isPaused ? (
              <>
                <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Resume Ordering</span>
              </>
            ) : (
              <>
                <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause Ordering</span>
              </>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
