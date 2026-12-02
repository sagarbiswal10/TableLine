import { useEffect, useState } from 'react';
import type { RestaurantTable, RestaurantTableInput } from '../../types/models';
import { hasDuplicateTableNumber, validateTableNumber } from '../../utils/tableUtils';
import { Button, Input, Modal } from '../ui';

export interface TableFormModalProps {
  open: boolean;
  editingTable: RestaurantTable | null;
  existingTables: RestaurantTable[];
  onClose: () => void;
  onSubmit: (input: RestaurantTableInput) => Promise<void>;
}

export function TableFormModal({
  open,
  editingTable,
  existingTables,
  onClose,
  onSubmit,
}: TableFormModalProps) {
  const [tableNumberStr, setTableNumberStr] = useState('');
  const [tableName, setTableName] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTable) {
      setTableNumberStr(String(editingTable.tableNumber));
      setTableName(editingTable.tableName || '');
      setIsActive(editingTable.isActive);
    } else {
      const nextSuggested =
        existingTables.reduce((max, t) => Math.max(max, t.tableNumber), 0) + 1;
      setTableNumberStr(String(nextSuggested));
      setTableName('');
      setIsActive(true);
    }
    setError(null);
  }, [open, editingTable, existingTables]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numCheck = validateTableNumber(tableNumberStr);
    if (!numCheck.valid || numCheck.value === undefined) {
      setError(numCheck.error || 'Please enter a valid table number.');
      return;
    }

    if (hasDuplicateTableNumber(existingTables, numCheck.value, editingTable?.id)) {
      setError(`Table ${numCheck.value} already exists.`);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        tableNumber: numCheck.value,
        tableName: tableName.trim().slice(0, 60),
        isActive,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save table. Please try again.'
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
      title={editingTable ? `Edit Table ${editingTable.tableNumber}` : 'Create Table'}
      description={
        editingTable
          ? 'Update table details. Your existing QR code will remain valid.'
          : 'Add a dining table and generate a unique opaque QR code automatically.'
      }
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
            form="table-form"
            variant="primary"
            loading={submitting}
          >
            {editingTable ? 'Save Changes' : 'Create Table'}
          </Button>
        </>
      }
    >
      <form id="table-form" onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4">
        <Input
          label="Table Number"
          type="number"
          min={1}
          max={9999}
          step={1}
          required
          value={tableNumberStr}
          onChange={(e) => {
            setTableNumberStr(e.target.value);
            setError(null);
          }}
          placeholder="e.g., 7"
          helperText="Numeric identifier shown to staff and guests."
        />

        <Input
          label="Table Name (optional)"
          type="text"
          maxLength={60}
          value={tableName}
          onChange={(e) => setTableName(e.target.value)}
          placeholder="e.g., Window Table, VIP Booth, Patio"
          helperText="Optional seating area or label."
        />

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-emerald-700"
          />
          <span>
            <span className="block text-sm font-medium text-zinc-900">Active</span>
            <span className="mt-0.5 block text-xs text-zinc-500">
              Active tables accept QR scans and establish a valid dining table context.
            </span>
          </span>
        </label>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
