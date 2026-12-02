import { Loader2 } from 'lucide-react';

export interface LoaderProps {
  label?: string;
  fullScreen?: boolean;
  tone?: 'light' | 'dark';
}

export function Loader({
  label = 'Loading…',
  fullScreen = false,
  tone = 'light',
}: LoaderProps) {
  const containerClass = fullScreen
    ? `min-h-screen flex flex-col items-center justify-center gap-3 px-6 ${
        tone === 'dark' ? 'bg-zinc-950 text-zinc-300' : 'bg-zinc-50 text-zinc-600'
      }`
    : `py-16 flex flex-col items-center justify-center gap-3 px-6 ${
        tone === 'dark' ? 'text-zinc-300' : 'text-zinc-600'
      }`;

  return (
    <div role="status" aria-live="polite" className={containerClass}>
      <Loader2 className="h-6 w-6 animate-spin text-emerald-700" aria-hidden="true" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
