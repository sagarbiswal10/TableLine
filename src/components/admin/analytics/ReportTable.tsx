import type { ReactNode } from 'react';

export interface ReportTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T, index: number) => ReactNode;
  className?: string;
}

export interface ReportTableProps<T> {
  columns: readonly ReportTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  loading?: boolean;
  skeletonRows?: number;
}

export function ReportTable<T>({
  columns,
  rows,
  rowKey,
  emptyTitle = 'No data available for this period.',
  emptyDescription,
  loading = false,
  skeletonRows = 4,
}: ReportTableProps<T>) {
  if (loading) {
    return (
      <div className="divide-y divide-zinc-100 px-5 py-2" aria-busy="true">
        {Array.from({ length: skeletonRows }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 py-3.5">
            <div className="h-3.5 w-40 rounded bg-zinc-100 animate-pulse" />
            <div className="h-3.5 w-20 rounded bg-zinc-100 animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="px-5 py-10 text-center">
        <p className="text-sm font-medium text-zinc-800">{emptyTitle}</p>
        {emptyDescription && (
          <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">{emptyDescription}</p>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-zinc-200 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            {columns.map((col, idx) => (
              <th
                key={col.key}
                className={[
                  'py-2.5 whitespace-nowrap',
                  idx === 0 ? 'pl-5 pr-3' : idx === columns.length - 1 ? 'pl-3 pr-5' : 'px-3',
                  col.align === 'right' ? 'text-right' : 'text-left',
                  col.className ?? '',
                ].join(' ')}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 text-sm">
          {rows.map((row, rIdx) => (
            <tr key={rowKey(row, rIdx)} className="hover:bg-zinc-50/70 transition-colors">
              {columns.map((col, cIdx) => (
                <td
                  key={col.key}
                  className={[
                    'py-3 text-xs text-zinc-700',
                    cIdx === 0 ? 'pl-5 pr-3' : cIdx === columns.length - 1 ? 'pl-3 pr-5' : 'px-3',
                    col.align === 'right' ? 'text-right font-mono tabular-nums' : 'text-left',
                    col.className ?? '',
                  ].join(' ')}
                >
                  {col.render(row, rIdx)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
