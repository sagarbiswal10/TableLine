import { useEffect, useState } from 'react';
import { XCircle } from 'lucide-react';
import type { Order } from '../../types/models';
import { REJECTION_REASONS } from '../../utils/orderLifecycle';
import { Button, Modal } from '../ui';

export interface RejectOrderDialogProps {
  open: boolean;
  order: Order | null;
  loading?: boolean;
  onClose: () => void;
  onConfirm: (options: { reason?: string; note?: string }) => Promise<void> | void;
}

export function RejectOrderDialog({
  open,
  order,
  loading = false,
  onClose,
  onConfirm,
}: RejectOrderDialogProps) {
  const [selectedReason, setSelectedReason] = useState<string>('');
  const [note, setNote] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setSelectedReason('');
    setNote('');
  }, [open, order?.id]);

  if (!order) return null;

  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      title={`Reject Order ${order.orderNumber}?`}
      description={`Are you sure you want to reject Order ${order.orderNumber} for ${order.customer.name}? This will cancel the order and notify the customer immediately.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Keep Order
          </Button>
          <Button
            variant="danger"
            loading={loading}
            leftIcon={<XCircle className="h-4 w-4" />}
            onClick={() =>
              void onConfirm({
                reason: selectedReason || undefined,
                note: note.trim() || undefined,
              })
            }
          >
            Reject Order
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
            Reason (optional — shown to customer)
          </p>
          <div className="grid grid-cols-2 gap-2">
            {REJECTION_REASONS.map((reason) => {
              const active = selectedReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setSelectedReason(active ? '' : reason)}
                  className={[
                    'min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold text-left transition-colors cursor-pointer',
                    active
                      ? 'border-red-600 bg-red-50 text-red-900'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
                  ].join(' ')}
                >
                  {reason}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reject-order-note"
            className="block text-xs font-semibold uppercase tracking-wider text-zinc-500"
          >
            Internal staff note (optional — not shown to customer)
          </label>
          <textarea
            id="reject-order-note"
            rows={2}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add an internal note for restaurant records…"
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none"
          />
        </div>
      </div>
    </Modal>
  );
}
