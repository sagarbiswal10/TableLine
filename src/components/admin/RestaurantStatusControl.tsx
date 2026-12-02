import { useState } from 'react';
import {
  Clock,
  PauseCircle,
  PlayCircle,
  Power,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { Badge, Button, Card, Input, Modal } from '../ui';
import { usePermissions } from '../../hooks/usePermissions';
import { useRestaurantSettings } from '../../hooks/useRestaurantSettings';
import { useRestaurantStatus } from '../../hooks/useRestaurantStatus';
import { useToast } from '../../hooks/useToast';
import { ORDERING_PAUSE_PRESETS } from '../../services/restaurantStatusService';
import type { ManualStatusOverride, Restaurant } from '../../types/models';

export interface RestaurantStatusControlProps {
  restaurant: Restaurant;
}

export function RestaurantStatusControl({ restaurant }: RestaurantStatusControlProps) {
  const status = useRestaurantStatus(restaurant);
  const { can } = usePermissions();
  const { toggleOrderingPaused, setStatusOverride, saving } = useRestaurantSettings();
  const toast = useToast();

  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState('');

  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeReason, setCloseReason] = useState('');

  const canPause = can('pause_ordering');
  const canOverrideHours = can('manage_business_hours');

  const isPaused = status.orderingStatus === 'PAUSED';
  const isClosed = status.restaurantStatus === 'CLOSED';

  const statusTone = isPaused ? 'warning' : isClosed ? 'danger' : 'success';
  const dotClass = isPaused
    ? 'bg-amber-500'
    : isClosed
    ? 'bg-red-500'
    : 'bg-emerald-500';
  const statusLabel = isPaused
    ? 'ORDERING PAUSED'
    : isClosed
    ? 'CLOSED'
    : 'OPEN';

  const handleConfirmPause = async () => {
    try {
      await toggleOrderingPaused(true, pauseReason);
      setPauseModalOpen(false);
      setPauseReason('');
      toast.info(
        'Ordering paused',
        'Customers can still browse your menu, but checkout is paused.'
      );
    } catch (err) {
      toast.error(
        'Could not pause ordering',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const handleResumeOrdering = async () => {
    try {
      await toggleOrderingPaused(false, '');
      toast.success('Ordering resumed', 'Incoming customer orders are enabled again.');
    } catch (err) {
      toast.error(
        'Could not resume ordering',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const handleApplyOverride = async (override: ManualStatusOverride, reason: string = '') => {
    try {
      await setStatusOverride(override, reason);
      setCloseModalOpen(false);
      setCloseReason('');
      const msg =
        override === 'FORCE_CLOSED'
          ? 'Restaurant manually closed for customers.'
          : override === 'FORCE_OPEN'
          ? 'Restaurant forced open regardless of schedule.'
          : 'Returned to your weekly automatic schedule.';
      if (override === 'FORCE_CLOSED') {
        toast.info('Status updated', msg);
      } else {
        toast.success('Status updated', msg);
      }
    } catch (err) {
      toast.error(
        'Status update failed',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  return (
    <>
      <Card padding="md" className="border-zinc-200 bg-white">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                isPaused
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : isClosed
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
            >
              {isPaused ? (
                <PauseCircle className="h-5 w-5" aria-hidden="true" />
              ) : isClosed ? (
                <Power className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Clock className="h-5 w-5" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-zinc-900">
                  Live Storefront Status
                </span>
                <Badge tone={statusTone}>
                  <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
                  {statusLabel}
                </Badge>
                {status.isManualOverride && (
                  <Badge tone="info">
                    {status.manualStatusOverride === 'FORCE_OPEN'
                      ? 'Manual: Force Open'
                      : 'Manual: Force Closed'}
                  </Badge>
                )}
              </div>

              <p className="mt-1 text-sm text-zinc-600">
                {isPaused ? (
                  <>
                    {status.reason}
                  </>
                ) : isClosed ? (
                  <>
                    {status.reason}
                    {status.nextChangeLabel ? ` · ${status.nextChangeLabel}` : ''}
                  </>
                ) : (
                  <>
                    Accepting customer orders
                    {status.activeWindowLabel ? ` · Active shift: ${status.activeWindowLabel}` : ''}
                    {!status.activeWindowLabel && status.nextChangeLabel
                      ? ` · ${status.nextChangeLabel}`
                      : ''}
                  </>
                )}
              </p>
            </div>
          </div>

          {(canPause || canOverrideHours) && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canPause &&
                (isPaused ? (
                  <Button
                    variant="primary"
                    size="sm"
                    loading={saving}
                    leftIcon={<PlayCircle className="h-4 w-4" />}
                    onClick={() => void handleResumeOrdering()}
                  >
                    Resume Ordering
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    leftIcon={<PauseCircle className="h-4 w-4 text-amber-600" />}
                    onClick={() => setPauseModalOpen(true)}
                  >
                    Pause Ordering
                  </Button>
                ))}

              {canOverrideHours && status.isManualOverride && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                  onClick={() => void handleApplyOverride('AUTOMATIC')}
                >
                  Use Schedule
                </Button>
              )}

              {canOverrideHours && status.manualStatusOverride !== 'FORCE_CLOSED' && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  leftIcon={<Power className="h-4 w-4 text-red-600" />}
                  onClick={() => setCloseModalOpen(true)}
                >
                  Close Now
                </Button>
              )}

              {canOverrideHours &&
                isClosed &&
                status.manualStatusOverride !== 'FORCE_OPEN' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleApplyOverride('FORCE_OPEN')}
                  >
                    Force Open
                  </Button>
                )}
            </div>
          )}
        </div>
      </Card>

      {/* Pause Ordering Modal */}
      <Modal
        open={pauseModalOpen}
        onClose={() => !saving && setPauseModalOpen(false)}
        title="Pause Customer Ordering"
        description="Customers can still browse your menu, but adding to cart and placing orders will be paused immediately."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setPauseModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saving}
              onClick={() => void handleConfirmPause()}
            >
              Pause Ordering
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 mb-2">
              Quick reason (optional)
            </p>
            <div className="flex flex-wrap gap-2">
              {ORDERING_PAUSE_PRESETS.map((preset) => {
                const selected = pauseReason === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPauseReason(selected ? '' : preset)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <Input
            label="Custom notice for customers (optional)"
            placeholder="e.g., High dine-in rush, back in 15 minutes"
            value={pauseReason}
            onChange={(e) => setPauseReason(e.target.value)}
            maxLength={140}
          />
        </div>
      </Modal>

      {/* Manual Close Modal */}
      <Modal
        open={closeModalOpen}
        onClose={() => !saving && setCloseModalOpen(false)}
        title="Close Restaurant Manually"
        description="This overrides your weekly schedule until you return to Automatic Schedule or Force Open."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setCloseModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={saving}
              onClick={() => void handleApplyOverride('FORCE_CLOSED', closeReason)}
            >
              Close Restaurant
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <span>
              Existing active orders remain visible in Kitchen Display and Orders, while new orders are blocked.
            </span>
          </div>
          <Input
            label="Closure message (optional)"
            placeholder="e.g., Closed today for a private event"
            value={closeReason}
            onChange={(e) => setCloseReason(e.target.value)}
            maxLength={160}
          />
        </div>
      </Modal>
    </>
  );
}
