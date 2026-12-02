import { createContext, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { ToastItem, ToastType } from '../types/models';

export interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (toast: Omit<ToastItem, 'id'>) => string;
  dismissToast: (id: string) => void;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastItem, 'id'>): string => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const duration = toast.duration ?? 4500;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);

      if (duration > 0) {
        window.setTimeout(() => {
          dismissToast(id);
        }, duration);
      }

      return id;
    },
    [dismissToast]
  );

  const createTypedToast = useCallback(
    (type: ToastType) => (title: string, description?: string) =>
      showToast({ type, title, description }),
    [showToast]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      toasts,
      showToast,
      dismissToast,
      success: createTypedToast('success'),
      error: createTypedToast('error'),
      warning: createTypedToast('warning'),
      info: createTypedToast('info'),
    }),
    [toasts, showToast, dismissToast, createTypedToast]
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}
