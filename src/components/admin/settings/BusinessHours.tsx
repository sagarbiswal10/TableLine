import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Copy, Moon, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Input } from '../../ui';
import { useRestaurantSettings } from '../../../hooks/useRestaurantSettings';
import { useToast } from '../../../hooks/useToast';
import {
  DAY_LABELS,
  DAYS_OF_WEEK,
  formatWindowLabel,
  getRestaurantOperatingStatus,
  isOvernightWindow,
  normalizeBusinessHours,
  validateWeeklyBusinessHours,
} from '../../../services/restaurantStatusService';
import type {
  DayOfWeek,
  ManualStatusOverride,
  Restaurant,
  WeeklyBusinessHours,
} from '../../../types/models';

export interface BusinessHoursProps {
  restaurant: Restaurant;
  onDirtyChange: (dirty: boolean) => void;
}

const OVERRIDE_OPTIONS: {
  value: ManualStatusOverride;
  label: string;
  description: string;
}[] = [
  {
    value: 'AUTOMATIC',
    label: 'Automatic schedule',
    description: 'Open and close automatically using your weekly hours and restaurant timezone.',
  },
  {
    value: 'FORCE_OPEN',
    label: 'Force Open',
    description: 'Keep the restaurant open even outside scheduled hours.',
  },
  {
    value: 'FORCE_CLOSED',
    label: 'Force Closed',
    description: 'Close the restaurant immediately until you switch back.',
  },
];

export function BusinessHours({ restaurant, onDirtyChange }: BusinessHoursProps) {
  const { saveHours, saving } = useRestaurantSettings();
  const toast = useToast();

  const initialHours = useMemo(
    () => normalizeBusinessHours(restaurant.businessHours),
    [restaurant.businessHours]
  );
  const initialOverride: ManualStatusOverride =
    restaurant.manualStatusOverride === 'FORCE_OPEN' ||
    restaurant.manualStatusOverride === 'FORCE_CLOSED'
      ? restaurant.manualStatusOverride
      : 'AUTOMATIC';
  const initialReason = restaurant.manualOverrideReason || '';

  const [hours, setHours] = useState<WeeklyBusinessHours>(initialHours);
  const [override, setOverride] = useState<ManualStatusOverride>(initialOverride);
  const [overrideReason, setOverrideReason] = useState<string>(initialReason);
  const [dayErrors, setDayErrors] = useState<Partial<Record<DayOfWeek, string>>>({});
  const [savedNotice, setSavedNotice] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setHours(initialHours);
    setOverride(initialOverride);
    setOverrideReason(initialReason);
    setDayErrors({});
  }, [restaurant.restaurantId]);

  const isDirty = useMemo(() => {
    const effectiveReason = override === 'FORCE_CLOSED' ? overrideReason.trim() : '';
    const effectiveInitialReason = initialOverride === 'FORCE_CLOSED' ? initialReason.trim() : '';
    return (
      JSON.stringify(hours) !== JSON.stringify(initialHours) ||
      override !== initialOverride ||
      effectiveReason !== effectiveInitialReason
    );
  }, [hours, initialHours, override, initialOverride, overrideReason, initialReason]);

  useEffect(() => {
    onDirtyChange(isDirty);
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);

  const livePreview = useMemo(
    () =>
      getRestaurantOperatingStatus({
        ...restaurant,
        businessHours: hours,
        manualStatusOverride: override,
        manualOverrideReason: overrideReason,
      }),
    [restaurant, hours, override, overrideReason]
  );

  const toggleDay = (day: DayOfWeek) => {
    setSavedNotice(false);
    setDayErrors((prev) => ({ ...prev, [day]: undefined }));
    setHours((prev) => {
      const current = prev[day];
      const nextEnabled = !current.enabled;
      return {
        ...prev,
        [day]: {
          enabled: nextEnabled,
          windows:
            nextEnabled && current.windows.length === 0
              ? [{ open: '09:00', close: '22:00' }]
              : current.windows,
        },
      };
    });
  };

  const updateWindow = (
    day: DayOfWeek,
    idx: number,
    field: 'open' | 'close',
    value: string
  ) => {
    setSavedNotice(false);
    setDayErrors((prev) => ({ ...prev, [day]: undefined }));
    setHours((prev) => ({
      ...prev,
      [day]: {
        ...prev[day],
        windows: prev[day].windows.map((w, i) => (i === idx ? { ...w, [field]: value } : w)),
      },
    }));
  };

  const addWindow = (day: DayOfWeek) => {
    setSavedNotice(false);
    setHours((prev) => {
      const current = prev[day];
      if (current.windows.length >= 6) return prev;
      const defaultNext =
        current.windows.length === 0
          ? { open: '09:00', close: '22:00' }
          : { open: '18:00', close: '23:00' };
      return {
        ...prev,
        [day]: {
          enabled: true,
          windows: [...current.windows, defaultNext],
        },
      };
    });
  };

  const removeWindow = (day: DayOfWeek, idx: number) => {
    setSavedNotice(false);
    setHours((prev) => {
      const nextWindows = prev[day].windows.filter((_, i) => i !== idx);
      return {
        ...prev,
        [day]: {
          enabled: nextWindows.length > 0 ? prev[day].enabled : false,
          windows: nextWindows,
        },
      };
    });
  };

  const copyMondayToAll = () => {
    setSavedNotice(false);
    setDayErrors({});
    setHours((prev) => {
      const template = prev.monday;
      const next = { ...prev };
      for (const day of DAYS_OF_WEEK) {
        next[day] = {
          enabled: template.enabled,
          windows: template.windows.map((w) => ({ ...w })),
        };
      }
      return next;
    });
    toast.info(
      'Monday schedule copied',
      'Review your hours and click Save Changes to apply.'
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSavedNotice(false);

    const errs = validateWeeklyBusinessHours(hours);
    if (Object.keys(errs).length > 0) {
      setDayErrors(errs);
      return;
    }

    try {
      await saveHours(hours, override, overrideReason);
      setSavedNotice(true);
      onDirtyChange(false);
      toast.success(
        'Saved successfully',
        'Business hours and operating status have been updated.'
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save business hours.';
      setSubmitError(message);
      toast.error('Save failed', message);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Business Hours & Schedule</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Configure daily shifts (including split shifts and overnight service) in{' '}
            <span className="font-medium text-zinc-700">
              {restaurant.timezone || 'Asia/Kolkata'}
            </span>
            .
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          leftIcon={<Copy className="h-3.5 w-3.5" />}
          onClick={copyMondayToAll}
        >
          Copy Monday to all days
        </Button>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {submitError}
        </div>
      )}

      {/* Calculated Live Preview */}
      <Card padding="md" className="bg-zinc-50/70 border-zinc-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 text-zinc-600" aria-hidden="true" />
            <span className="text-sm font-medium text-zinc-800">
              Evaluated Status Right Now:
            </span>
            <Badge
              tone={
                livePreview.orderingStatus === 'PAUSED'
                  ? 'warning'
                  : livePreview.restaurantStatus === 'OPEN'
                  ? 'success'
                  : 'danger'
              }
            >
              {livePreview.orderingStatus === 'PAUSED'
                ? 'PAUSED'
                : livePreview.restaurantStatus}
            </Badge>
          </div>
          <span className="text-xs text-zinc-500">
            {livePreview.activeWindowLabel
              ? `Current window: ${livePreview.activeWindowLabel}`
              : livePreview.nextChangeLabel || (livePreview.isManualOverride ? 'Manual override active' : 'Outside scheduled hours')}
          </span>
        </div>
      </Card>

      {/* Weekly Schedule */}
      <Card padding="none" className="overflow-hidden">
        <div className="divide-y divide-zinc-100">
          {DAYS_OF_WEEK.map((day) => {
            const config = hours[day];
            const err = dayErrors[day];

            return (
              <div key={day} className="px-5 py-4 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-center gap-3 min-w-[160px] pt-1">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.enabled}
                      aria-label={`Toggle ${DAY_LABELS[day]}`}
                      onClick={() => toggleDay(day)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        config.enabled ? 'bg-emerald-700' : 'bg-zinc-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          config.enabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">{DAY_LABELS[day]}</p>
                      <p className="text-xs text-zinc-500">
                        {config.enabled ? 'Open' : 'Closed'}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 space-y-2.5">
                    {!config.enabled ? (
                      <p className="text-sm text-zinc-400 italic py-1.5">Closed all day</p>
                    ) : (
                      <>
                        {config.windows.map((w, idx) => {
                          const overnight = isOvernightWindow(w);
                          return (
                            <div
                              key={`${day}-${idx}`}
                              className="flex flex-wrap items-center gap-2"
                            >
                              <input
                                type="time"
                                aria-label={`${DAY_LABELS[day]} shift ${idx + 1} open time`}
                                value={w.open}
                                onChange={(e) => updateWindow(day, idx, 'open', e.target.value)}
                                className="min-h-[40px] rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                              />
                              <span className="text-xs font-medium text-zinc-400">to</span>
                              <input
                                type="time"
                                aria-label={`${DAY_LABELS[day]} shift ${idx + 1} close time`}
                                value={w.close}
                                onChange={(e) => updateWindow(day, idx, 'close', e.target.value)}
                                className="min-h-[40px] rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                              />

                              <span className="text-xs text-zinc-500 hidden md:inline">
                                {formatWindowLabel(w)}
                              </span>

                              {overnight && (
                                <Badge tone="info">
                                  <Moon className="h-3 w-3" aria-hidden="true" />
                                  Ends next day
                                </Badge>
                              )}

                              {config.windows.length > 1 && (
                                <button
                                  type="button"
                                  aria-label={`Remove shift ${idx + 1} on ${DAY_LABELS[day]}`}
                                  onClick={() => removeWindow(day, idx)}
                                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          );
                        })}

                        {config.windows.length < 6 && (
                          <button
                            type="button"
                            onClick={() => addWindow(day)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer pt-0.5"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            Add hours (split shift)
                          </button>
                        )}
                      </>
                    )}

                    {err && (
                      <p role="alert" className="text-xs font-medium text-red-600">
                        {err}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Manual Override */}
      <Card padding="lg" className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">Manual Status Override</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Temporarily override your weekly schedule for holidays, private events, or extended nights.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {OVERRIDE_OPTIONS.map((opt) => {
            const active = override === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setOverride(opt.value);
                  setSavedNotice(false);
                }}
                className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-700 bg-emerald-50/60 ring-1 ring-emerald-700'
                    : 'border-zinc-200 bg-white hover:border-zinc-300'
                }`}
              >
                <p className="text-sm font-semibold text-zinc-900">{opt.label}</p>
                <p className="mt-1 text-xs text-zinc-500 leading-relaxed">{opt.description}</p>
              </button>
            );
          })}
        </div>

        {override === 'FORCE_CLOSED' && (
          <Input
            label="Closure notice shown to customers (optional)"
            placeholder="e.g., Closed for a holiday — reopening tomorrow at 11 AM"
            value={overrideReason}
            onChange={(e) => {
              setOverrideReason(e.target.value);
              setSavedNotice(false);
            }}
            maxLength={160}
          />
        )}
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
              onClick={() => {
                setHours(initialHours);
                setOverride(initialOverride);
                setOverrideReason(initialReason);
                setDayErrors({});
              }}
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
  );
}
