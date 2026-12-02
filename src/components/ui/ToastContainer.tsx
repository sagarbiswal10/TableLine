import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import type { ToastType } from '../../types/models';

const ICON_MAP: Record<ToastType, typeof Info> = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const TONE_MAP: Record<ToastType, string> = {
  success: 'border-emerald-200 bg-white text-zinc-900',
  error: 'border-red-200 bg-white text-zinc-900',
  warning: 'border-amber-200 bg-white text-zinc-900',
  info: 'border-zinc-200 bg-white text-zinc-900',
};

const ICON_COLOR_MAP: Record<ToastType, string> = {
  success: 'text-emerald-700',
  error: 'text-red-600',
  warning: 'text-amber-600',
  info: 'text-zinc-600',
};

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon = ICON_MAP[toast.type];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-lg ${TONE_MAP[toast.type]}`}
          >
            <Icon className={`h-5 w-5 mt-0.5 shrink-0 ${ICON_COLOR_MAP[toast.type]}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-zinc-900">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-zinc-600 leading-relaxed">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label={`Dismiss notification: ${toast.title}`}
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 transition-colors shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
