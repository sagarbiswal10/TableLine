import type { ReactNode } from 'react';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  tone?: 'light' | 'dark';
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  tone = 'light',
  className = '',
}: EmptyStateProps) {
  const isDark = tone === 'dark';

  return (
    <div
      className={[
        'flex flex-col items-center justify-center text-center rounded-xl border border-dashed px-6 py-12',
        isDark
          ? 'border-zinc-800 bg-zinc-900/40 text-zinc-200'
          : 'border-zinc-200 bg-zinc-50/70 text-zinc-900',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon && (
        <div
          className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl border ${
            isDark
              ? 'border-zinc-800 bg-zinc-900 text-zinc-400'
              : 'border-zinc-200 bg-white text-zinc-500'
          }`}
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <h3 className={`text-base font-semibold ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
        {title}
      </h3>
      <p
        className={`mt-1.5 max-w-md text-sm leading-relaxed ${
          isDark ? 'text-zinc-400' : 'text-zinc-600'
        }`}
      >
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
