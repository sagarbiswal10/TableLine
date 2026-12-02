import { useState } from 'react';
import type { ChartGranularity, TimeSeriesBucket } from '../../../utils/analyticsEngine';
import { formatPrice, getCurrencySymbol } from '../../../utils/currency';

export interface SalesChartProps {
  buckets: readonly TimeSeriesBucket[];
  currency: string;
  granularity: ChartGranularity;
  title?: string;
  subtitle?: string;
  loading?: boolean;
}

function formatCompactMoney(value: number, currency: string): string {
  const sym = getCurrencySymbol(currency);
  if (value >= 100_000) return `${sym}${(value / 1000).toFixed(0)}k`;
  if (value >= 10_000) return `${sym}${(value / 1000).toFixed(1)}k`;
  if (value >= 1_000) return `${sym}${(value / 1000).toFixed(1)}k`;
  return `${sym}${Math.round(value)}`;
}

export function SalesChart({
  buckets,
  currency,
  granularity,
  title = 'Revenue Over Time',
  subtitle,
  loading = false,
}: SalesChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const granularityLabel =
    granularity === 'hour' ? 'Hourly' : granularity === 'day' ? 'Daily' : 'Weekly';

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
        <div className="h-4 w-36 rounded bg-zinc-100 animate-pulse" />
        <div className="mt-1.5 h-3 w-48 rounded bg-zinc-100 animate-pulse" />
        <div className="mt-5 h-56 w-full rounded-lg bg-zinc-50 animate-pulse" />
      </div>
    );
  }

  const totalRevenue = buckets.reduce((sum, b) => sum + b.completedRevenue, 0);
  const maxVal = Math.max(...buckets.map((b) => b.completedRevenue), 0);
  const hasData = maxVal > 0;

  // Responsive SVG geometry
  const width = 640;
  const height = 220;
  const padTop = 18;
  const padRight = 14;
  const padBottom = 30;
  const padLeft = 56;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yMax = hasData ? Math.ceil(maxVal * 1.15) : 100;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    value: yMax * ratio,
    y: padTop + plotH - ratio * plotH,
  }));

  const count = Math.max(buckets.length, 1);
  const stepX = count > 1 ? plotW / (count - 1) : plotW;

  const points = buckets.map((b, i) => {
    const x = count > 1 ? padLeft + i * stepX : padLeft + plotW / 2;
    const y = padTop + plotH - (yMax > 0 ? (b.completedRevenue / yMax) * plotH : 0);
    return { x, y, bucket: b };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const labelStep = count <= 8 ? 1 : count <= 16 ? 2 : Math.ceil(count / 7);
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            {subtitle ?? `${granularityLabel} completed revenue (excludes cancelled orders)`}
          </p>
        </div>

        <div className="text-left sm:text-right min-h-[34px]">
          {activePoint ? (
            <>
              <p className="text-xs font-medium text-zinc-600">{activePoint.bucket.tooltipLabel}</p>
              <p className="font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                {formatPrice(activePoint.bucket.completedRevenue, currency)} ·{' '}
                {activePoint.bucket.orders} {activePoint.bucket.orders === 1 ? 'order' : 'orders'}
              </p>
            </>
          ) : (
            <>
              <p className="text-xs text-zinc-500">Period Completed Revenue</p>
              <p className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                {formatPrice(totalRevenue, currency)}
              </p>
            </>
          )}
        </div>
      </div>

      {!hasData ? (
        <div className="mt-5 flex h-48 items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 px-4 text-center">
          <p className="text-xs text-zinc-500">
            No completed revenue recorded in this period yet.
          </p>
        </div>
      ) : (
        <div className="mt-4 w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`${title} chart`}
            className="w-full h-52 sm:h-56 select-none"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id="tablelineSalesArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#047857" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#047857" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal gridlines & Y-axis labels */}
            {yTicks.map((tick) => (
              <g key={tick.ratio}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={width - padRight}
                  y2={tick.y}
                  stroke="#e4e4e7"
                  strokeDasharray={tick.ratio === 0 ? undefined : '3 3'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 3.5}
                  textAnchor="end"
                  className="fill-zinc-400 font-mono text-[10px]"
                >
                  {formatCompactMoney(tick.value, currency)}
                </text>
              </g>
            ))}

            {/* Area & Line */}
            {areaPath && <path d={areaPath} fill="url(#tablelineSalesArea)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#047857"
                strokeWidth="2.25"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Hover vertical guide */}
            {activePoint && (
              <line
                x1={activePoint.x}
                y1={padTop}
                x2={activePoint.x}
                y2={padTop + plotH}
                stroke="#047857"
                strokeDasharray="3 3"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
            )}

            {/* Interactive data points & hit zones */}
            {points.map((p, i) => {
              const isHovered = hoveredIdx === i;
              const hitW = count > 1 ? plotW / count : plotW;
              const hitX = Math.max(padLeft, p.x - hitW / 2);
              return (
                <g key={p.bucket.key}>
                  {(isHovered || count <= 14 || p.bucket.completedRevenue > 0) && (
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isHovered ? 4.5 : 2.75}
                      fill={isHovered ? '#047857' : '#ffffff'}
                      stroke="#047857"
                      strokeWidth={isHovered ? 2 : 1.75}
                    />
                  )}
                  <rect
                    x={hitX}
                    y={padTop}
                    width={hitW}
                    height={plotH}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onClick={() => setHoveredIdx(i)}
                  />
                </g>
              );
            })}

            {/* X-axis labels */}
            {points.map((p, i) => {
              const show = i % labelStep === 0 || i === points.length - 1;
              if (!show) return null;
              return (
                <text
                  key={`x-${p.bucket.key}`}
                  x={p.x}
                  y={height - 8}
                  textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
                  className="fill-zinc-500 text-[10px]"
                >
                  {p.bucket.shortLabel}
                </text>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
