import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from './Button';

export interface ErrorStateProps {
  title: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  tone?: 'light' | 'dark';
}

export function ErrorState({
  title,
  message,
  onRetry,
  retryLabel = 'Try again',
  action,
  tone = 'light',
}: ErrorStateProps) {
  const isDark = tone === 'dark';

  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center text-center rounded-xl border px-6 py-12 ${
        isDark
          ? 'border-red-900/50 bg-red-950/20 text-zinc-100'
          : 'border-red-200 bg-red-50/40 text-zinc-900'
      }`}
    >
      <div
        className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl border ${
          isDark
            ? 'border-red-900 bg-red-950/60 text-red-400'
            : 'border-red-200 bg-white text-red-600'
        }`}
        aria-hidden="true"
      >
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className={`mt-1.5 max-w-md text-sm leading-relaxed ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>
        {message}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        {onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
        {action}
      </div>
    </div>
  );
}
