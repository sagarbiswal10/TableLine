import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { RestaurantTable } from '../../types/models';
import { MAX_BULK_TABLES_PER_BATCH, planBulkTableRange } from '../../utils/tableUtils';
import { Button, Input, Modal } from '../ui';

export interface BulkCreateTablesModalProps {
  open: boolean;
  existingTables: RestaurantTable[];
  onClose: () => void;
  onSubmit: (
    startNumber: number,
    endNumber: number
  ) => Promise<{ createdCount: number; conflictMessage: string | null }>;
}

export function BulkCreateTablesModal({
  open,
  existingTables,
  onClose,
  onSubmit,
}: BulkCreateTablesModalProps) {
  const [startStr, setStartStr] = useState('1');
  const [endStr, setEndStr] = useState('10');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const maxExisting = existingTables.reduce((max, t) => Math.max(max, t.tableNumber), 0);
    const nextStart = maxExisting + 1;
    setStartStr(String(nextStart));
    setEndStr(String(nextStart + 9));
    setSubmitError(null);
  }, [open, existingTables]);

  const existingNumbers = useMemo(
    () => existingTables.map((t) => t.tableNumber),
    [existingTables]
  );

  const plan = useMemo(
    () => planBulkTableRange(startStr, endStr, existingNumbers, MAX_BULK_TABLES_PER_BATCH),
    [startStr, endStr, existingNumbers]
  );

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan.valid || plan.toCreate.length === 0) return;

    setSubmitError(null);
    setSubmitting(true);
    try {
      await onSubmit(Number(startStr), Number(endStr));
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to create tables. Please check your connection.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Bulk Create Tables"
      description={`Generate a range of tables with unique QR codes in one step (up to ${MAX_BULK_TABLES_PER_BATCH} at a time).`}
      size="sm"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="bulk-tables-form"
            variant="primary"
            loading={submitting}
            disabled={!plan.valid || plan.toCreate.length === 0}
          >
            {plan.valid && plan.toCreate.length > 0
              ? `Create ${plan.toCreate.length} ${plan.toCreate.length === 1 ? 'Table' : 'Tables'}`
              : 'Create Tables'}
          </Button>
        </>
      }
    >
      <form id="bulk-tables-form" onSubmit={(e) => void handleConfirm(e)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start Table Number"
            type="number"
            min={1}
            max={9999}
            step={1}
            required
            value={startStr}
            onChange={(e) => {
              setStartStr(e.target.value);
              setSubmitError(null);
            }}
          />
          <Input
            label="End Table Number"
            type="number"
            min={1}
            max={9999}
            step={1}
            required
            value={endStr}
            onChange={(e) => {
              setEndStr(e.target.value);
              setSubmitError(null);
            }}
          />
        </div>

        {!plan.valid && plan.error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {plan.error}
          </p>
        )}

        {plan.valid && (
          <div className="space-y-2.5">
            {plan.conflictMessage && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <div>
                  <p className="font-semibold">{plan.conflictMessage}</p>
                  {plan.toCreate.length > 0 ? (
                    <p className="mt-0.5 text-amber-800">
                      Existing tables will be skipped automatically and only the remaining{' '}
                      {plan.toCreate.length}{' '}
                      {plan.toCreate.length === 1 ? 'table' : 'tables'} will be created.
                    </p>
                  ) : (
                    <p className="mt-0.5 text-amber-800">
                      Every table in this range already exists. Choose a different range.
                    </p>
                  )}
                </div>
              </div>
            )}

            {plan.toCreate.length > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <p>
                  Ready to create{' '}
                  <span className="font-semibold">
                    {plan.toCreate.length}{' '}
                    {plan.toCreate.length === 1 ? 'new table' : 'new tables'}
                  </span>{' '}
                  (Table {plan.toCreate[0]}
                  {plan.toCreate.length > 1
                    ? ` to Table ${plan.toCreate[plan.toCreate.length - 1]}`
                    : ''}
                  ), each with an active unique QR code.
                </p>
              </div>
            )}
          </div>
        )}

        {submitError && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {submitError}
          </p>
        )}
      </form>
    </Modal>
  );
}
