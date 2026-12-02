import { useState } from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import type { PeakHoursAnalytics } from '../../../utils/analyticsEngine';
import { formatPrice } from '../../../utils/currency';

export interface PeakHoursProps {
  peakHours: PeakHoursAnalytics | null;
  currency: string;
  timeZone: string;
  loading?: boolean;
  compact?: boolean;
  showRevenue?: boolean;
}

export function PeakHours({
  peakHours,
  currency,
  timeZone,
  loading = false,
  compact = false,
  showRevenue = true,
}: PeakHoursProps) {
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
        <div className="h-4 w-40 rounded bg-zinc-100 animate-pulse" />
        <div className="mt-4 h-44 w-full rounded-lg bg-zinc-50 animate-pulse" />
      </div>
    );
  }

  const hourly = peakHours?.hourly ?? [];
  const maxOrders = Math.max(...hourly.map((h) => h.orders), 0);
  const hasData = maxOrders > 0;
  const activeHour = hoveredHour !== null ? hourly[hoveredHour] ?? null : null;

  const width = 620;
  const height = compact ? 165 : 200;
  const padTop = 14;
  const padRight = 10;
  const padBottom = 26;
  const padLeft = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const slotW = plotW / 24;
  const barW = Math.max(8, slotW * 0.68);
  const yMax = hasData ? Math.max(4, Math.ceil(maxOrders * 1.15)) : 4;

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">Peak Ordering Hours</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Order demand by hour of day in {timeZone} (excludes cancelled orders)
          </p>
        </div>

        <div className="text-left sm:text-right min-h-[32px]">
          {activeHour ? (
            <>
              <p className="text-xs font-medium text-zinc-600">{activeHour.label}</p>
              <p className="font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                {activeHour.orders} {activeHour.orders === 1 ? 'order' : 'orders'}
                {showRevenue ? ` · ${formatPrice(activeHour.revenue, currency)}` : ''}
              </p>
            </>
          ) : peakHours?.busiestHour ? (
            <>
              <p className="text-xs text-zinc-500">Peak Window</p>
              <p className="font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                {peakHours.busiestHour.label} ({peakHours.busiestHour.orders} orders)
              </p>
            </>
          ) : null}
        </div>
      </div>

      {/* Busiest Hour & Busiest Day Highlight Pair */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3">
          <Clock className="mt-0.5 h-4 w-4 text-zinc-500 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-zinc-500">Busiest Hour</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-zinc-900 truncate">
              {peakHours?.busiestHour ? peakHours.busiestHour.label : 'No orders yet'}
            </p>
            {peakHours?.busiestHour && (
              <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                {peakHours.busiestHour.orders}{' '}
                {peakHours.busiestHour.orders === 1 ? 'order' : 'orders'}
                {showRevenue
                  ? ` · ${formatPrice(peakHours.busiestHour.revenue, currency)}`
                  : ''}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3">
          <CalendarDays className="mt-0.5 h-4 w-4 text-zinc-500 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-zinc-500">Busiest Day</p>
            <p className="mt-0.5 text-sm font-semibold text-zinc-900 truncate">
              {peakHours?.busiestDay ? peakHours.busiestDay.dayName : 'No orders yet'}
            </p>
            {peakHours?.busiestDay && (
              <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                {peakHours.busiestDay.orders}{' '}
                {peakHours.busiestDay.orders === 1 ? 'order' : 'orders'}
                {showRevenue
                  ? ` · ${formatPrice(peakHours.busiestDay.revenue, currency)}`
                  : ''}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 24-Hour Bar Chart */}
      {!hasData ? (
        <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 px-4 text-center">
          <p className="text-xs text-zinc-500">No hourly ordering activity in this period.</p>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label="Peak ordering hours chart"
            className="w-full h-40 sm:h-48 select-none"
            onMouseLeave={() => setHoveredHour(null)}
          >
            {[0, 0.5, 1].map((ratio) => {
              const y = padTop + plotH - ratio * plotH;
              return (
                <g key={ratio}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#e4e4e7"
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-zinc-400 font-mono text-[10px]"
                  >
                    {Math.round(yMax * ratio)}
                  </text>
                </g>
              );
            })}

            {hourly.map((h) => {
              const centerX = padLeft + h.hour * slotW + slotW / 2;
              const x = centerX - barW / 2;
              const barH = (h.orders / yMax) * plotH;
              const y = padTop + plotH - barH;
              const isPeak = peakHours?.busiestHour?.hour === h.hour && h.orders > 0;
              const isHovered = hoveredHour === h.hour;

              return (
                <g key={h.hour}>
                  {barH > 0 && (
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={2.5}
                      fill={isPeak ? '#047857' : isHovered ? '#18181b' : '#52525b'}
                    />
                  )}
                  <rect
                    x={padLeft + h.hour * slotW}
                    y={padTop}
                    width={slotW}
                    height={plotH}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredHour(h.hour)}
                    onClick={() => setHoveredHour(h.hour)}
                  />
                  {h.hour % 3 === 0 && (
                    <text
                      x={centerX}
                      y={height - 6}
                      textAnchor="middle"
                      className="fill-zinc-500 text-[9.5px]"
                    >
                      {h.shortLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
