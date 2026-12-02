import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { PublicOrderView } from '../../types/models';
import { formatPrice } from '../../utils/currency';

export interface OrderSummaryProps {
  order: PublicOrderView;
  defaultExpanded?: boolean;
}

/**
 * Collapsible customer order summary displaying snapshot items, selected variants,
 * add-ons, special instructions, subtotal, tax, service charge, and total.
 */
export function OrderSummary({ order, defaultExpanded = true }: OrderSummaryProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const currency = order.currency || 'INR';
  const totalItemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <section
      className="overflow-hidden rounded-2xl border"
      style={{
        backgroundColor: 'var(--surface-color)',
        borderColor: 'var(--border-color)',
      }}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex min-h-[54px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-opacity hover:opacity-90 cursor-pointer"
      >
        <div className="min-w-0">
          <h2
            className="text-base font-bold"
            style={{ fontFamily: 'var(--menu-heading-font)' }}
          >
            Order Summary
          </h2>
          <p
            className="text-xs tabular-nums"
            style={{ color: 'var(--muted-text-color)' }}
          >
            {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'} ·{' '}
            {formatPrice(order.total, currency)}
          </p>
        </div>

        <span
          className="inline-flex items-center gap-1 text-xs font-semibold shrink-0"
          style={{ color: 'var(--primary-color)' }}
        >
          <span>{expanded ? 'Hide' : 'Details'}</span>
          {expanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {expanded && (
        <div className="space-y-4 px-5 pb-5">
          <ul
            className="divide-y border-t border-b"
            style={{ borderColor: 'var(--border-color)' }}
          >
            {order.items.map((item, idx) => (
              <li
                key={`${item.menuItemId}-${idx}`}
                className="flex items-start justify-between gap-3 py-3 text-sm"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    <span className="tabular-nums">{item.quantity}×</span> {item.name}
                  </p>
                  {item.variants && item.variants.length > 0 ? (
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: 'var(--muted-text-color)' }}
                    >
                      {item.variants
                        .map((v) => `${v.groupName}: ${v.optionName}`)
                        .join(' · ')}
                    </p>
                  ) : item.variant ? (
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: 'var(--muted-text-color)' }}
                    >
                      {item.variant.name}
                    </p>
                  ) : null}
                  {item.addOns && item.addOns.length > 0 && (
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: 'var(--muted-text-color)' }}
                    >
                      + {item.addOns.map((a) => a.name).join(', ')}
                    </p>
                  )}
                  {item.specialInstructions && (
                    <p
                      className="mt-0.5 text-xs italic"
                      style={{ color: 'var(--muted-text-color)' }}
                    >
                      “{item.specialInstructions}”
                    </p>
                  )}
                </div>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatPrice(item.itemTotal, currency)}
                </span>
              </li>
            ))}
          </ul>

          {order.notes && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                backgroundColor: 'var(--surface-muted-color)',
                borderColor: 'var(--border-color)',
              }}
            >
              <span className="font-semibold">Order notes: </span>
              <span style={{ color: 'var(--muted-text-color)' }}>{order.notes}</span>
            </div>
          )}

          <div className="space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--muted-text-color)' }}>Subtotal</span>
              <span className="tabular-nums">
                {formatPrice(order.subtotal, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--muted-text-color)' }}>Tax</span>
              <span className="tabular-nums">{formatPrice(order.tax, currency)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--muted-text-color)' }}>Service Charge</span>
              <span className="tabular-nums">
                {formatPrice(order.serviceCharge, currency)}
              </span>
            </div>
            <div
              className="flex items-center justify-between border-t pt-2.5 text-base font-bold"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <span>Total</span>
              <span className="tabular-nums">{formatPrice(order.total, currency)}</span>
            </div>
            <p className="pt-1 text-xs" style={{ color: 'var(--muted-text-color)' }}>
              Payment status: Pay at restaurant ({order.paymentStatus})
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
