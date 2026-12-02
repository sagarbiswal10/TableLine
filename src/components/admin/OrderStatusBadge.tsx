import {
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  Flame,
  XCircle,
} from 'lucide-react';
import { OrderStatus } from '../../constants/roles';

export interface OrderStatusBadgeProps {
  status: OrderStatus;
  tone?: 'light' | 'dark';
  className?: string;
}

const STATUS_META: Record<
  OrderStatus,
  {
    label: string;
    icon: typeof Clock;
    lightClass: string;
    darkClass: string;
  }
> = {
  [OrderStatus.PENDING]: {
    label: 'Pending',
    icon: BellRing,
    lightClass: 'bg-amber-50 text-amber-800 border-amber-200',
    darkClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  },
  [OrderStatus.CONFIRMED]: {
    label: 'Confirmed',
    icon: CheckCircle2,
    lightClass: 'bg-sky-50 text-sky-800 border-sky-200',
    darkClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  },
  [OrderStatus.PREPARING]: {
    label: 'Preparing',
    icon: Flame,
    lightClass: 'bg-orange-50 text-orange-800 border-orange-200',
    darkClass: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  },
  [OrderStatus.READY]: {
    label: 'Ready',
    icon: CheckCheck,
    lightClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    darkClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  },
  [OrderStatus.COMPLETED]: {
    label: 'Completed',
    icon: CheckCheck,
    lightClass: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    darkClass: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  },
  [OrderStatus.CANCELLED]: {
    label: 'Cancelled',
    icon: XCircle,
    lightClass: 'bg-red-50 text-red-700 border-red-200',
    darkClass: 'bg-red-500/15 text-red-300 border-red-500/40',
  },
};

export function OrderStatusBadge({
  status,
  tone = 'light',
  className = '',
}: OrderStatusBadgeProps) {
  const meta = STATUS_META[status] ?? STATUS_META[OrderStatus.PENDING];
  const Icon = meta.icon;

  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0',
        tone === 'dark' ? meta.darkClass : meta.lightClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
