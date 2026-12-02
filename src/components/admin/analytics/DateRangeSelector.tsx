import { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import type { AnalyticsDatePreset, AnalyticsDateRangeSelection } from '../../../types/models';
import {
  ANALYTICS_PRESET_LABELS,
  getZonedDateParts,
  MAX_CUSTOM_RANGE_DAYS,
} from '../../../utils/analyticsEngine';

export interface DateRangeSelectorProps {
  value: AnalyticsDateRangeSelection;
  onChange: (next: AnalyticsDateRangeSelection) => void;
  timeZone: string;
  compact?: boolean;
}

const PRESETS: AnalyticsDatePreset[] = [
  'today',
  'yesterday',
  'last_7_days',
  'last_30_days',
  'this_month',
  'last_month',
  'custom',
];

export function DateRangeSelector({
  value,
  onChange,
  timeZone,
  compact = false,
}: DateRangeSelectorProps) {
  const todayKey = getZonedDateParts(new Date(), timeZone).dateKey;

  const [startInput, setStartInput] = useState<string>(value.customStartDate || todayKey);
  const [endInput, setEndInput] = useState<string>(value.customEndDate || todayKey);
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    if (value.customStartDate) setStartInput(value.customStartDate);
    if (value.customEndDate) setEndInput(value.customEndDate);
  }, [value.customStartDate, value.customEndDate]);

  const handlePresetClick = (preset: AnalyticsDatePreset) => {
    setCustomError(null);
    if (preset === 'custom') {
      onChange({
        preset: 'custom',
        customStartDate: startInput || todayKey,
        customEndDate: endInput || todayKey,
      });
      return;
    }
    onChange({
      preset,
      customStartDate: value.customStartDate,
      customEndDate: value.customEndDate,
    });
  };

  const handleApplyCustom = () => {
    if (!startInput || !endInput) {
      setCustomError('Select both start and end dates.');
      return;
    }
    if (startInput > endInput) {
      setCustomError('Start date must be on or before end date.');
      return;
    }
    const diffDays =
      Math.floor((Date.parse(endInput) - Date.parse(startInput)) / 86_400_000) + 1;
    if (diffDays > MAX_CUSTOM_RANGE_DAYS) {
      setCustomError(`Custom ranges are limited to ${MAX_CUSTOM_RANGE_DAYS} days.`);
      return;
    }
    setCustomError(null);
    onChange({
      preset: 'custom',
      customStartDate: startInput,
      customEndDate: endInput,
    });
  };

  return (
    <div className="no-print space-y-2.5">
      <div
        role="group"
        aria-label="Analytics date range"
        className="flex flex-wrap items-center gap-1.5"
      >
        {PRESETS.map((preset) => {
          const active = value.preset === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => handlePresetClick(preset)}
              aria-pressed={active}
              className={[
                'inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors cursor-pointer whitespace-nowrap',
                compact ? 'px-2.5 py-1.5 text-xs min-h-[34px]' : 'px-3 py-1.5 text-xs min-h-[36px]',
                active
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900',
              ].join(' ')}
            >
              {preset === 'custom' && <Calendar className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{ANALYTICS_PRESET_LABELS[preset]}</span>
            </button>
          );
        })}
      </div>

      {value.preset === 'custom' && (
        <div className="flex flex-wrap items-end gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="analytics-custom-start"
              className="text-[11px] font-medium text-zinc-600"
            >
              Start Date
            </label>
            <input
              id="analytics-custom-start"
              type="date"
              max={todayKey}
              value={startInput}
              onChange={(e) => setStartInput(e.target.value)}
              className="min-h-[36px] rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono text-zinc-900 focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="analytics-custom-end"
              className="text-[11px] font-medium text-zinc-600"
            >
              End Date
            </label>
            <input
              id="analytics-custom-end"
              type="date"
              max={todayKey}
              value={endInput}
              onChange={(e) => setEndInput(e.target.value)}
              className="min-h-[36px] rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono text-zinc-900 focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleApplyCustom}
            className="min-h-[36px] rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 transition-colors cursor-pointer"
          >
            Apply
          </button>

          {customError && (
            <p className="w-full text-xs text-rose-700" role="alert">
              {customError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
