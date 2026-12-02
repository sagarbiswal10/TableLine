import type { Order } from '../../types/models';
import { formatPrice } from '../../utils/currency';
import { formatOrderDateTime } from '../../utils/orderLifecycle';

export interface PrintableOrderTicketProps {
  order: Order | null;
  restaurantName: string;
  mode: 'order' | 'kitchen';
}

/**
 * Printer-friendly ticket rendered exclusively inside @media print via `.print-only`.
 * Supports both customer/admin order receipts and high-visibility kitchen prep tickets.
 */
export function PrintableOrderTicket({
  order,
  restaurantName,
  mode,
}: PrintableOrderTicketProps) {
  if (!order) return null;

  const isKitchen = mode === 'kitchen';
  const currency = order.currency || 'INR';

  return (
    <div className="print-only text-black bg-white max-w-[80mm] mx-auto font-sans text-sm leading-snug">
      <div className="border-b-2 border-black pb-2 mb-3 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest">
          {isKitchen ? 'KITCHEN TICKET' : restaurantName}
        </p>
        {isKitchen && <p className="text-xs text-zinc-700 mt-0.5">{restaurantName}</p>}
        <p className="mt-1 font-mono text-2xl font-extrabold tracking-tight">
          {order.orderNumber}
        </p>
        <p className="mt-1 text-base font-bold uppercase">
          {order.tableNumber !== null ? `TABLE ${order.tableNumber}` : 'DINE-IN'}
        </p>
        <p className="mt-0.5 text-xs text-zinc-700">{formatOrderDateTime(order.createdAt)}</p>
      </div>

      <div className="border-b border-dashed border-black pb-2 mb-3 text-xs space-y-0.5">
        <p>
          <span className="font-semibold">Customer:</span> {order.customer.name}
        </p>
        {!isKitchen && order.customer.phone && (
          <p>
            <span className="font-semibold">Phone:</span> {order.customer.phone}
          </p>
        )}
        {order.preparationTimeMinutes !== null && (
          <p>
            <span className="font-semibold">Prep Time:</span> {order.preparationTimeMinutes} min
          </p>
        )}
      </div>

      <div className="border-b-2 border-black pb-2 mb-3 space-y-2.5">
        {order.items.map((item, idx) => (
          <div key={`${item.menuItemId}-${idx}`} className="print-card-avoid-break">
            <div className="flex items-start justify-between gap-2">
              <p className={isKitchen ? 'text-base font-extrabold' : 'text-sm font-bold'}>
                {item.quantity} × {item.name}
              </p>
              {!isKitchen && (
                <span className="font-mono text-xs font-semibold shrink-0">
                  {formatPrice(item.itemTotal, currency)}
                </span>
              )}
            </div>
            {item.variants && item.variants.length > 0 ? (
              <p className="pl-4 text-xs font-medium">
                {item.variants.map((v) => `${v.groupName}: ${v.optionName}`).join(' · ')}
              </p>
            ) : item.variant ? (
              <p className="pl-4 text-xs font-medium">{item.variant.name}</p>
            ) : null}
            {item.addOns && item.addOns.length > 0 && (
              <p className="pl-4 text-xs">
                + {item.addOns.map((a) => a.name).join(', ')}
              </p>
            )}
            {item.specialInstructions && (
              <p className="pl-4 mt-0.5 text-xs font-bold uppercase">
                NOTE: {item.specialInstructions}
              </p>
            )}
          </div>
        ))}
      </div>

      {order.notes && (
        <div className="border border-black p-2 mb-3 text-xs">
          <p className="font-bold uppercase">Order Notes:</p>
          <p className="mt-0.5">{order.notes}</p>
        </div>
      )}

      {!isKitchen && (
        <div className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="font-mono">{formatPrice(order.subtotal, currency)}</span>
          </div>
          {order.tax > 0 && (
            <div className="flex justify-between">
              <span>Tax</span>
              <span className="font-mono">{formatPrice(order.tax, currency)}</span>
            </div>
          )}
          {order.serviceCharge > 0 && (
            <div className="flex justify-between">
              <span>Service Charge</span>
              <span className="font-mono">{formatPrice(order.serviceCharge, currency)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-black pt-1.5 text-sm font-extrabold">
            <span>TOTAL</span>
            <span className="font-mono">{formatPrice(order.total, currency)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
