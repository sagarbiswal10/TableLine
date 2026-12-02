import { useState } from 'react';
import type { ChartGranularity, TimeSeriesBucket } from '../../../utils/analyticsEngine';

export interface OrdersChartProps {
  buckets: readonly TimeSeriesBucket[];
  granularity: ChartGranularity;
  title?: string;
  subtitle?: string;
  loading?: boolean;
}

export function OrdersChart({
  buckets,
  granularity,
  title = 'Orders Over Time',
  subtitle,
  loading = false,
}: OrdersChartProps) {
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

  const totalOrders = buckets.reduce((sum, b) => sum + b.orders, 0);
  const maxVal = Math.max(...buckets.map((b) => b.orders), 0);
  const hasData = maxVal > 0;

  const width = 640;
  const height = 220;
  const padTop = 18;
  const padRight = 14;
  const padBottom = 30;
  const padLeft = 40;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yMax = hasData ? Math.max(4, Math.ceil(maxVal * 1.2)) : 4;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    value: Math.round(yMax * ratio),
    y: padTop + plotH - ratio * plotH,
  }));

  const count = Math.max(buckets.length, 1);
  const slotW = plotW / count;
  const barW = Math.max(6, Math.min(28, slotW * 0.62));
  const labelStep = count <= 8 ? 1 : count <= 16 ? 2 : Math.ceil(count / 7);

  const activeBucket = hoveredIdx !== null ? buckets[hoveredIdx] ?? null : null;

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 print-card-avoid-break">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            {subtitle ?? `${granularityLabel} order volume (completed, in-progress, and cancelled)`}
          </p>
        </div>

        <div className="text-left sm:text-right min-h-[34px]">
          {activeBucket ? (
            <>
              <p className="text-xs font-medium text-zinc-600">{activeBucket.tooltipLabel}</p>
              <p className="font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                {activeBucket.orders} total · {activeBucket.completedOrders} completed ·{' '}
                {activeBucket.cancelledOrders} cancelled
              </p>
            </>
          ) : (
            <>
              <p className="text-xs text-zinc-500">Period Order Volume</p>
              <p className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                {totalOrders} {totalOrders === 1 ? 'order' : 'orders'}
              </p>
            </>
          )}
        </div>
      </div>

      {!hasData ? (
        <div className="mt-5 flex h-48 items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 px-4 text-center">
          <p className="text-xs text-zinc-500">No orders placed in this period yet.</p>
        </div>
      ) : (
        <>
          <div className="mt-4 w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`${title} bar chart`}
              className="w-full h-52 sm:h-56 select-none"
              onMouseLeave={() => setHoveredIdx(null)}
            >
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
                    {tick.value}
                  </text>
                </g>
              ))}

              {buckets.map((b, i) => {
                const centerX = padLeft + i * slotW + slotW / 2;
                const x = centerX - barW / 2;
                const isHovered = hoveredIdx === i;

                const totalH = yMax > 0 ? (b.orders / yMax) * plotH : 0;
                const completedH = yMax > 0 ? (b.completedOrders / yMax) * plotH : 0;
                const cancelledH = yMax > 0 ? (b.cancelledOrders / yMax) * plotH : 0;
                const activeH = Math.max(0, totalH - completedH - cancelledH);

                const baseY = padTop + plotH;
                const completedY = baseY - completedH;
                const activeY = completedY - activeH;
                const cancelledY = activeY - cancelledH;

                return (
                  <g key={b.key}>
                    {isHovered && (
                      <rect
                        x={padLeft + i * slotW}
                        y={padTop}
                        width={slotW}
                        height={plotH}
                        fill="#f4f4f5"
                      />
                    )}
                    {completedH > 0 && (
                      <rect
                        x={x}
                        y={completedY}
                        width={barW}
                        height={completedH}
                        rx={activeH === 0 && cancelledH === 0 ? 3 : 0}
                        fill="#18181b"
                      />
                    )}
                    {activeH > 0 && (
                      <rect
                        x={x}
                        y={activeY}
                        width={barW}
                        height={activeH}
                        rx={cancelledH === 0 ? 3 : 0}
                        fill="#71717a"
                      />
                    )}
                    {cancelledH > 0 && (
                      <rect
                        x={x}
                        y={cancelledY}
                        width={barW}
                        height={cancelledH}
                        rx={3}
                        fill="#e11d48"
                      />
                    )}

                    {/* Hit zone */}
                    <rect
                      x={padLeft + i * slotW}
                      y={padTop}
                      width={slotW}
                      height={plotH}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onClick={() => setHoveredIdx(i)}
                    />
                  </g>
                );
              })}

              {buckets.map((b, i) => {
                const show = i % labelStep === 0 || i === buckets.length - 1;
                if (!show) return null;
                const centerX = padLeft + i * slotW + slotW / 2;
                return (
                  <text
                    key={`x-${b.key}`}
                    x={centerX}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-zinc-500 text-[10px]"
                  >
                    {b.shortLabel}
                  </text>
                );
              })}
            </svg>
          </div>

          {/* Minimal legend */}
          <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-zinc-900" aria-hidden="true" />
              Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-zinc-500" aria-hidden="true" />
              In Progress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-rose-600" aria-hidden="true" />
              Cancelled
            </span>
          </div>
        </>
      )}
    </div>
  );
}
