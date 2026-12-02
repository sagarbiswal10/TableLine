import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, PauseCircle, PlayCircle, ShoppingBag } from 'lucide-react';
import { Badge, Button, Card, Input, Modal } from '../../ui';
import { useRestaurantSettings } from '../../../hooks/useRestaurantSettings';
import { useToast } from '../../../hooks/useToast';
import {
  normalizeOrderingSettings,
  ORDERING_PAUSE_PRESETS,
} from '../../../services/restaurantStatusService';
import type { OrderingSettings as OrderingSettingsModel, Restaurant } from '../../../types/models';

export interface OrderingSettingsProps {
  restaurant: Restaurant;
  onDirtyChange: (dirty: boolean) => void;
}

interface ToggleRowConfig {
  key: keyof Pick<
    OrderingSettingsModel,
    | 'enableDineInOrdering'
    | 'enableCounterOrdering'
    | 'allowOrderingWhenClosed'
    | 'requireTableForDineIn'
    | 'requireCustomerName'
    | 'requireCustomerPhone'
    | 'allowSpecialInstructions'
    | 'allowKitchenPauseOrdering'
  >;
  label: string;
  description: string;
}

const ORDERING_TOGGLES: readonly ToggleRowConfig[] = [
  {
    key: 'enableDineInOrdering',
    label: 'Enable Dine-In Ordering',
    description: 'Allow customers scanning table QR codes or opening the menu to place dine-in orders.',
  },
  {
    key: 'enableCounterOrdering',
    label: 'Enable Counter / Self-Pickup Ordering',
    description: 'Allow guests browsing without a scanned table to submit counter pickup orders.',
  },
  {
    key: 'requireTableForDineIn',
    label: 'Require Table Selection for Dine-In',
    description: 'Require a valid scanned table QR code before checkout can be completed.',
  },
  {
    key: 'allowOrderingWhenClosed',
    label: 'Allow Ordering When Closed',
    description: 'Accept incoming orders even outside your scheduled business hours.',
  },
  {
    key: 'requireCustomerName',
    label: 'Require Customer Name',
    description: 'Require customers to enter their name at checkout.',
  },
  {
    key: 'requireCustomerPhone',
    label: 'Require Customer Phone',
    description: 'Require a valid mobile number at checkout for order updates.',
  },
  {
    key: 'allowSpecialInstructions',
    label: 'Allow Special Instructions',
    description: 'Show kitchen note fields on menu items and checkout.',
  },
  {
    key: 'allowKitchenPauseOrdering',
    label: 'Allow Kitchen Staff to Pause Ordering',
    description: 'Give Kitchen Display staff permission to pause or resume ordering during peak rushes.',
  },
];

export function OrderingSettings({ restaurant, onDirtyChange }: OrderingSettingsProps) {
  const { saveOrdering, toggleOrderingPaused, saving } = useRestaurantSettings();
  const toast = useToast();

  const initialSettings = useMemo(
    () => normalizeOrderingSettings(restaurant.orderingSettings),
    [restaurant.orderingSettings]
  );

  const [form, setForm] = useState<OrderingSettingsModel>(initialSettings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState('');

  useEffect(() => {
    setForm(initialSettings);
  }, [restaurant.restaurantId]);

  // Keep pause status synced if toggled externally from Dashboard or KDS
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      orderingPaused: initialSettings.orderingPaused,
      orderingPauseReason: initialSettings.orderingPauseReason,
      orderingPausedAt: initialSettings.orderingPausedAt,
      orderingPausedBy: initialSettings.orderingPausedBy,
    }));
  }, [
    initialSettings.orderingPaused,
    initialSettings.orderingPauseReason,
    initialSettings.orderingPausedAt,
    initialSettings.orderingPausedBy,
  ]);

  const isDirty = useMemo(() => {
    return ORDERING_TOGGLES.some((t) => form[t.key] !== initialSettings[t.key]);
  }, [form, initialSettings]);

  useEffect(() => {
    onDirtyChange(isDirty);
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);

  const toggleField = (key: ToggleRowConfig['key']) => {
    setSavedNotice(false);
    setSubmitError(null);
    setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSavedNotice(false);

    try {
      await saveOrdering(form);
      setSavedNotice(true);
      onDirtyChange(false);
      toast.success('Saved successfully', 'Customer ordering settings have been updated.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save ordering settings.';
      setSubmitError(message);
      toast.error('Save failed', message);
    }
  };

  const handlePauseConfirm = async () => {
    try {
      await toggleOrderingPaused(true, pauseReason);
      setPauseModalOpen(false);
      setPauseReason('');
      toast.info('Ordering paused', 'New customer orders are temporarily paused.');
    } catch (err) {
      toast.error('Action failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleResume = async () => {
    try {
      await toggleOrderingPaused(false, '');
      toast.success('Ordering resumed', 'Customers can place orders again.');
    } catch (err) {
      toast.error('Action failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Ordering Controls</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Configure checkout requirements, table rules, and emergency ordering pauses.
          </p>
        </div>

        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {submitError}
          </div>
        )}

        {/* Instant Pause / Resume Banner */}
        <Card
          padding="md"
          className={
            form.orderingPaused
              ? 'border-amber-300 bg-amber-50/70'
              : 'border-zinc-200 bg-white'
          }
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-zinc-900">
                  Order Intake Status
                </span>
                <Badge tone={form.orderingPaused ? 'warning' : 'success'}>
                  {form.orderingPaused ? 'PAUSED' : 'ACCEPTING ORDERS'}
                </Badge>
              </div>
              <p className="text-xs text-zinc-600">
                {form.orderingPaused
                  ? form.orderingPauseReason
                    ? `Paused reason: ${form.orderingPauseReason}`
                    : 'Ordering is temporarily paused. Menu remains browsable.'
                  : 'Pause ordering anytime during kitchen rushes without taking your menu offline.'}
              </p>
            </div>

            {form.orderingPaused ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={saving}
                leftIcon={<PlayCircle className="h-4 w-4" />}
                onClick={() => void handleResume()}
              >
                Resume Ordering
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                leftIcon={<PauseCircle className="h-4 w-4 text-amber-600" />}
                onClick={() => setPauseModalOpen(true)}
              >
                Pause Ordering
              </Button>
            )}
          </div>
        </Card>

        {/* Ordering Configuration Switches */}
        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-100 flex items-center gap-2 text-sm font-semibold text-zinc-900">
            <ShoppingBag className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Checkout & Fulfillment Rules
          </div>

          <div className="divide-y divide-zinc-100">
            {ORDERING_TOGGLES.map((item) => {
              const checked = form[item.key];
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900">{item.label}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={item.label}
                    onClick={() => toggleField(item.key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      checked ? 'bg-emerald-700' : 'bg-zinc-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        checked ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Explicit Save Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-5 py-4">
          <div className="text-sm">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Saved successfully
              </span>
            ) : isDirty ? (
              <span className="text-amber-700 font-medium">You have unsaved changes.</span>
            ) : (
              <span className="text-zinc-500">All changes saved.</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isDirty && (
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => setForm(initialSettings)}
              >
                Discard
              </Button>
            )}
            <Button type="submit" variant="primary" loading={saving} disabled={!isDirty && !saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </form>

      <Modal
        open={pauseModalOpen}
        onClose={() => !saving && setPauseModalOpen(false)}
        title="Pause Customer Ordering"
        description="Optionally add a short reason shown to customers on your digital menu."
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
              onClick={() => void handlePauseConfirm()}
            >
              Pause Ordering
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {ORDERING_PAUSE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setPauseReason(pauseReason === preset ? '' : preset)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  pauseReason === preset
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <Input
            label="Reason (optional)"
            placeholder="e.g., Kitchen busy"
            value={pauseReason}
            onChange={(e) => setPauseReason(e.target.value)}
            maxLength={140}
          />
        </div>
      </Modal>
    </>
  );
}
