import { Volume2, VolumeX } from 'lucide-react';
import { playNewOrderChime, type OrderSortOrder } from '../../utils/orderLifecycle';
import { Button, Modal } from '../ui';

export interface KitchenSettingsProps {
  open: boolean;
  onClose: () => void;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  sortOrder: OrderSortOrder;
  onChangeSortOrder: (order: OrderSortOrder) => void;
}

export function KitchenSettings({
  open,
  onClose,
  soundEnabled,
  onToggleSound,
  sortOrder,
  onChangeSortOrder,
}: KitchenSettingsProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Kitchen Display Settings"
      description="Configure live order sound alerts and ticket queue priority."
      size="sm"
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="space-y-5">
        {/* New Order Sound Toggle */}
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {soundEnabled ? (
                <Volume2 className="h-5 w-5 text-emerald-700 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="h-5 w-5 text-zinc-400 shrink-0" aria-hidden="true" />
              )}
              <div>
                <p className="text-sm font-semibold text-zinc-900">New Order Sound</p>
                <p className="text-xs text-zinc-500">
                  Play a single chime when a new pending order arrives.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              aria-label="Toggle new order sound"
              onClick={() => onToggleSound(!soundEnabled)}
              className={[
                'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer',
                soundEnabled ? 'bg-emerald-700' : 'bg-zinc-300',
              ].join(' ')}
            >
              <span
                className={[
                  'inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform',
                  soundEnabled ? 'translate-x-6' : 'translate-x-1',
                ].join(' ')}
              />
            </button>
          </div>

          <div className="flex justify-end">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => playNewOrderChime()}
            >
              Test Sound
            </Button>
          </div>
        </div>

        {/* Queue Sort Preference */}
        <div className="space-y-2">
          <p className="text-sm font-semibold text-zinc-900">Queue Sort Order</p>
          <p className="text-xs text-zinc-500">
            Preparing tickets automatically prioritize the least remaining time first.
          </p>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {(
              [
                { id: 'oldest', label: 'Oldest First' },
                { id: 'newest', label: 'Newest First' },
              ] as Array<{ id: OrderSortOrder; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeSortOrder(opt.id)}
                className={[
                  'min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer',
                  sortOrder === opt.id
                    ? 'border-zinc-900 bg-zinc-900 text-white'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
