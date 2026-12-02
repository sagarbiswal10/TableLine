import { WifiOff } from 'lucide-react';

export interface OfflineBannerProps {
  message?: string;
}

/**
 * Calm, non-intrusive offline indicator shown across customer menu, cart,
 * checkout, and live order tracking whenever browser connectivity drops.
 */
export function OfflineBanner({
  message = 'You appear to be offline.',
}: OfflineBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
