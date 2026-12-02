import { useEffect, useState } from 'react';
import { AlertTriangle, Clock, Flame, Plus } from 'lucide-react';
import type { Order } from '../../types/models';
import {
  PREP_TIME_MAX_MINUTES,
  PREP_TIME_MIN_MINUTES,
  PREP_TIME_PRESETS,
  validatePreparationTimeMinutes,
} from '../../utils/orderLifecycle';
import { Button, Modal } from '../ui';

export interface PreparationTimeDialogProps {
  open: boolean;
  mode: 'start' | 'adjust';
  order: Order | null;
  loading?: boolean;
  onClose: () => void;
  onConfirmStart?: (minutes: number) => Promise<void> | void;
  onConfirmAdjust?: (adjustment: { mode: 'EXTEND' | 'SET'; minutes: number }) => Promise<void> | void;
}

const EXTEND_PRESETS = [5, 10, 15, 20] as const;

export function PreparationTimeDialog({
  open,
  mode,
  order,
  loading = false,
  onClose,
  onConfirmStart,
  onConfirmAdjust,
}: PreparationTimeDialogProps) {
  const [selectedPreset, setSelectedPreset] = useState<number | null>(15);
  const [customMinutes, setCustomMinutes] = useState<string>('15');
  const [adjustTab, setAdjustTab] = useState<'EXTEND' | 'SET'>('EXTEND');
  const [confirmSignificant, setConfirmSignificant] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (mode === 'start') {
      setSelectedPreset(15);
      setCustomMinutes('15');
    } else {
      setAdjustTab('EXTEND');
      setSelectedPreset(5);
      setCustomMinutes('5');
    }
    setConfirmSignificant(false);
    setError(null);
  }, [open, mode, order?.id]);

  if (!order) return null;

  const handleSelectPreset = (minutes: number) => {
    setSelectedPreset(minutes);
    setCustomMinutes(String(minutes));
    setConfirmSignificant(false);
    setError(null);
  };

  const handleCustomChange = (val: string) => {
    setCustomMinutes(val);
    const parsed = Number(val);
    const presets = mode === 'start' || adjustTab === 'SET' ? PREP_TIME_PRESETS : EXTEND_PRESETS;
    setSelectedPreset(presets.includes(parsed as never) ? parsed : null);
    setConfirmSignificant(false);
    setError(null);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const check = validatePreparationTimeMinutes(customMinutes);
    if (!check.valid || check.minutes === null) {
      setError(check.error || 'Please enter a valid number of minutes (1–180).');
      return;
    }

    if (mode === 'start') {
      await onConfirmStart?.(check.minutes);
      return;
    }

    // Require confirmation for significant timer adjustments (resetting remaining time or >= 15 min extension)
    const isSignificant = adjustTab === 'SET' || check.minutes >= 15;
    if (isSignificant && !confirmSignificant) {
      setConfirmSignificant(true);
      return;
    }

    await onConfirmAdjust?.({ mode: adjustTab, minutes: check.minutes });
  };

  const title =
    mode === 'start'
      ? `Start Preparing Order ${order.orderNumber}`
      : `Adjust Preparation Time · ${order.orderNumber}`;

  const description =
    mode === 'start'
      ? `Set the estimated preparation time for ${order.customer.name}${
          order.tableNumber !== null ? ` (Table ${order.tableNumber})` : ''
        }. The live customer countdown will begin immediately.`
      : 'Extend the current countdown or set a new remaining preparation duration. The customer countdown updates immediately.';

  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      title={title}
      description={description}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={loading}
            onClick={() => void handleSubmit()}
            leftIcon={
              mode === 'start' ? (
                <Flame className="h-4 w-4" />
              ) : (
                <Clock className="h-4 w-4" />
              )
            }
          >
            {mode === 'start'
              ? 'Start Preparing'
              : confirmSignificant
              ? 'Confirm Time Update'
              : adjustTab === 'EXTEND'
              ? 'Add Time'
              : 'Set New Time'}
          </Button>
        </>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        {mode === 'adjust' && (
          <div
            role="tablist"
            aria-label="Preparation time adjustment mode"
            className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={adjustTab === 'EXTEND'}
              onClick={() => {
                setAdjustTab('EXTEND');
                setSelectedPreset(5);
                setCustomMinutes('5');
                setConfirmSignificant(false);
                setError(null);
              }}
              className={[
                'min-h-[40px] rounded-lg px-3 py-2 text-sm font-semibold transition-colors cursor-pointer',
                adjustTab === 'EXTEND'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900',
              ].join(' ')}
            >
              Extend Time (+ min)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={adjustTab === 'SET'}
              onClick={() => {
                setAdjustTab('SET');
                setSelectedPreset(15);
                setCustomMinutes('15');
                setConfirmSignificant(false);
                setError(null);
              }}
              className={[
                'min-h-[40px] rounded-lg px-3 py-2 text-sm font-semibold transition-colors cursor-pointer',
                adjustTab === 'SET'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900',
              ].join(' ')}
            >
              Set New Time
            </button>
          </div>
        )}

        <div>
          <p className="text-sm font-semibold text-zinc-900 mb-2.5">
            {mode === 'start'
              ? 'Estimated preparation time'
              : adjustTab === 'EXTEND'
              ? 'Add extra minutes to current countdown'
              : 'Set new remaining preparation duration'}
          </p>

          <div className="grid grid-cols-4 gap-2">
            {(mode === 'start' || adjustTab === 'SET' ? PREP_TIME_PRESETS : EXTEND_PRESETS).map(
              (preset) => {
                const isSelected = selectedPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={[
                      'min-h-[46px] rounded-xl border px-3 py-2 text-sm font-semibold tabular-nums transition-colors cursor-pointer',
                      isSelected
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50',
                    ].join(' ')}
                  >
                    {mode === 'adjust' && adjustTab === 'EXTEND' ? (
                      <span className="inline-flex items-center gap-0.5">
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        {preset} min
                      </span>
                    ) : (
                      `${preset} min`
                    )}
                  </button>
                );
              }
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="prep-time-custom-input"
            className="block text-sm font-semibold text-zinc-900"
          >
            Custom time ({PREP_TIME_MIN_MINUTES}–{PREP_TIME_MAX_MINUTES} minutes)
          </label>
          <div className="flex items-center gap-2.5">
            <input
              id="prep-time-custom-input"
              type="number"
              inputMode="numeric"
              min={PREP_TIME_MIN_MINUTES}
              max={PREP_TIME_MAX_MINUTES}
              step={1}
              value={customMinutes}
              onChange={(e) => handleCustomChange(e.target.value)}
              placeholder="e.g., 18"
              aria-invalid={Boolean(error)}
              className={[
                'min-h-[46px] w-32 rounded-xl border px-3.5 py-2 text-base font-semibold tabular-nums text-zinc-900 focus:outline-none',
                error
                  ? 'border-red-500 bg-red-50/40'
                  : 'border-zinc-300 bg-white focus:border-emerald-700',
              ].join(' ')}
            />
            <span className="text-sm font-medium text-zinc-600">minutes</span>
          </div>
          {error && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {error}
            </p>
          )}
        </div>

        {confirmSignificant && mode === 'adjust' && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">Confirm significant preparation time change</p>
              <p className="mt-0.5 text-amber-900">
                {adjustTab === 'SET'
                  ? `This will reset the remaining countdown to ${customMinutes} minutes from now and notify the customer immediately.`
                  : `This will add ${customMinutes} minutes to the customer's live countdown.`}
              </p>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
