import type { ReactNode } from 'react';

export interface KitchenColumnProps {
  title: string;
  subtitle: string;
  count: number;
  icon: ReactNode;
  accentBorderClass?: string;
  children: ReactNode;
  emptyMessage: string;
}

export function KitchenColumn({
  title,
  subtitle,
  count,
  icon,
  accentBorderClass = 'border-zinc-800',
  children,
  emptyMessage,
}: KitchenColumnProps) {
  return (
    <section
      aria-label={title}
      className={`flex flex-col rounded-2xl border ${accentBorderClass} bg-zinc-900/60 overflow-hidden min-h-[420px]`}
    >
      <header className="px-5 py-4 border-b border-zinc-800 bg-zinc-900 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon}
          <div className="min-w-0">
            <h2 className="text-base font-bold text-white truncate">{title}</h2>
            <p className="text-xs text-zinc-400 truncate">{subtitle}</p>
          </div>
        </div>
        <span className="inline-flex min-w-[32px] items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 font-mono text-sm font-extrabold text-white tabular-nums">
          {count}
        </span>
      </header>

      <div className="flex-1 p-4 space-y-4">
        {count === 0 ? (
          <div className="h-full min-h-[260px] rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 px-6 py-12 flex flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-zinc-300">No active tickets</p>
            <p className="mt-1 text-xs text-zinc-500 max-w-xs">{emptyMessage}</p>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}
