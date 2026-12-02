import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  side?: 'left' | 'right' | 'bottom';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
  footer?: ReactNode;
}

const SIDE_CONTAINER_CLASSES = {
  left: 'inset-y-0 left-0 w-full border-r',
  right: 'inset-y-0 right-0 w-full border-l',
  bottom: 'inset-x-0 bottom-0 max-h-[85vh] rounded-t-2xl border-t',
};

const WIDTH_CLASSES = {
  sm: 'max-w-xs',
  md: 'max-w-md',
  lg: 'max-w-2xl',
};

export function Drawer({
  open,
  onClose,
  title,
  description,
  side = 'right',
  size,
  children,
  footer,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const resolvedWidth =
    side === 'bottom'
      ? ''
      : WIDTH_CLASSES[size ?? (side === 'left' ? 'sm' : 'md')];

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`fixed flex flex-col bg-white border-zinc-200 shadow-2xl ${SIDE_CONTAINER_CLASSES[side]} ${resolvedWidth}`}
      >
        {side === 'bottom' && (
          <div className="pt-3 pb-1 flex justify-center">
            <span className="h-1.5 w-10 rounded-full bg-zinc-300" aria-hidden="true" />
          </div>
        )}

        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-zinc-100">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-zinc-900">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-zinc-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="px-5 py-4 bg-zinc-50 border-t border-zinc-100">{footer}</div>
        )}
      </div>
    </div>
  );
}
