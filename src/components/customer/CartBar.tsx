import { useEffect } from 'react';
import { Edit3, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { ButtonStyle, CartItem } from '../../types/models';
import { formatPrice } from '../../utils/currency';
import { getButtonRadiusClass } from '../../utils/themeUtils';

export interface CartBarProps {
  items: CartItem[];
  totalItemCount: number;
  subtotal: number;
  currency: string;
  buttonStyle: ButtonStyle;
  drawerOpen: boolean;
  onOpenDrawer: () => void;
  onCloseDrawer: () => void;
  onUpdateQuantity: (cartItemId: string, quantity: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onEditItem?: (entry: CartItem) => void;
  onClearCart: () => void;
  onViewCartPage?: () => void;
  isPreview?: boolean;
}

export function CartBar({
  items,
  totalItemCount,
  subtotal,
  currency,
  buttonStyle,
  drawerOpen,
  onOpenDrawer,
  onCloseDrawer,
  onUpdateQuantity,
  onRemoveItem,
  onEditItem,
  onClearCart,
  onViewCartPage,
  isPreview = false,
}: CartBarProps) {
  const btnRadius = getButtonRadiusClass(buttonStyle);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, onCloseDrawer]);

  return (
    <>
      {/* Sticky Floating Cart Summary Bar */}
      {totalItemCount > 0 && !drawerOpen && (
        <div
          className={`${
            isPreview ? 'sticky bottom-3' : 'fixed inset-x-0 bottom-0'
          } z-30 px-4 pb-4 pt-2 pointer-events-none`}
        >
          <div className="mx-auto max-w-5xl pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                if (!isPreview && onViewCartPage) {
                  onViewCartPage();
                } else {
                  onOpenDrawer();
                }
              }}
              className={`flex min-h-[52px] w-full items-center justify-between gap-4 px-5 py-3 text-sm font-semibold shadow-lg transition-opacity hover:opacity-95 cursor-pointer ${btnRadius}`}
              style={{
                backgroundColor: 'var(--primary-color)',
                color: 'var(--primary-contrast-color)',
              }}
            >
              <span className="flex items-center gap-2.5 tabular-nums">
                <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {totalItemCount} {totalItemCount === 1 ? 'Item' : 'Items'}
                </span>
                <span aria-hidden="true" className="opacity-60">
                  ·
                </span>
                <span>{formatPrice(subtotal, currency)}</span>
              </span>
              <span className="text-xs uppercase tracking-wider">View Cart</span>
            </button>
          </div>
        </div>
      )}

      {/* Cart Slide-Over Drawer / Bottom Sheet */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-end bg-black/50 sm:items-stretch"
          role="dialog"
          aria-modal="true"
          aria-label="Your Cart"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseDrawer();
          }}
        >
          <div
            className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl border sm:max-h-none sm:h-full sm:max-w-md sm:rounded-none sm:border-l shadow-xl"
            style={{
              backgroundColor: 'var(--surface-color)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-color)',
              fontFamily: 'var(--menu-body-font)',
            }}
          >
            <div
              className="flex items-center justify-between gap-3 border-b px-5 py-4"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div>
                <h2
                  className="text-lg font-bold"
                  style={{ fontFamily: 'var(--menu-heading-font)' }}
                >
                  Your Selection
                </h2>
                <p
                  className="text-xs tabular-nums"
                  style={{ color: 'var(--muted-text-color)' }}
                >
                  {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'} selected
                </p>
              </div>
              <div className="flex items-center gap-2">
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearCart}
                    className="min-h-[36px] px-2.5 text-xs font-medium underline underline-offset-2 cursor-pointer"
                    style={{ color: 'var(--muted-text-color)' }}
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseDrawer}
                  aria-label="Close cart"
                  className="flex h-10 w-10 items-center justify-center rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {items.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <ShoppingBag
                    className="mx-auto h-7 w-7 opacity-40"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-semibold">Your cart is empty</p>
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: 'var(--muted-text-color)' }}
                  >
                    Browse the menu and tap Add on any dish to build your selection.
                  </p>
                </div>
              ) : (
                <ul className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {items.map((entry) => (
                    <li
                      key={entry.cartItemId}
                      className="space-y-2 py-3.5 first:pt-0"
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{entry.name}</p>
                          {entry.selectedVariants.length > 0 && (
                            <p
                              className="mt-0.5 text-xs"
                              style={{ color: 'var(--muted-text-color)' }}
                            >
                              {entry.selectedVariants
                                .map((v) => `${v.groupName}: ${v.optionName}`)
                                .join(' · ')}
                            </p>
                          )}
                          {entry.selectedAddOns.length > 0 && (
                            <p
                              className="mt-0.5 text-xs"
                              style={{ color: 'var(--muted-text-color)' }}
                            >
                              Add-ons: {entry.selectedAddOns.map((a) => a.name).join(', ')}
                            </p>
                          )}
                          {entry.specialInstructions && (
                            <p
                              className="mt-1 text-xs italic"
                              style={{ color: 'var(--muted-text-color)' }}
                            >
                              “{entry.specialInstructions}”
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-sm font-semibold tabular-nums">
                          {formatPrice(entry.lineTotal, currency)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div
                          className={`inline-flex items-center border ${btnRadius}`}
                          style={{ borderColor: 'var(--border-color)' }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuantity(entry.cartItemId, entry.quantity - 1)
                            }
                            aria-label={`Decrease quantity of ${entry.name}`}
                            className="flex h-9 w-9 items-center justify-center cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-[1.75rem] text-center text-xs font-semibold tabular-nums">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuantity(entry.cartItemId, entry.quantity + 1)
                            }
                            aria-label={`Increase quantity of ${entry.name}`}
                            className="flex h-9 w-9 items-center justify-center cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {onEditItem && (
                            <button
                              type="button"
                              onClick={() => {
                                onCloseDrawer();
                                onEditItem(entry);
                              }}
                              aria-label={`Edit ${entry.name}`}
                              className="inline-flex min-h-[36px] items-center gap-1 px-2 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer"
                              style={{ color: 'var(--primary-color)' }}
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveItem(entry.cartItemId)}
                            aria-label={`Remove ${entry.name} from cart`}
                            className="inline-flex min-h-[36px] items-center gap-1 px-2 text-xs transition-opacity hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--muted-text-color)' }}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {items.length > 0 && (
              <div
                className="space-y-3 border-t px-5 py-4"
                style={{
                  backgroundColor: 'var(--surface-muted-color)',
                  borderColor: 'var(--border-color)',
                }}
              >
                <div className="flex items-center justify-between text-sm">
                  <span style={{ color: 'var(--muted-text-color)' }}>Subtotal</span>
                  <span className="text-base font-bold tabular-nums">
                    {formatPrice(subtotal, currency)}
                  </span>
                </div>
                {!isPreview && onViewCartPage ? (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseDrawer();
                      onViewCartPage();
                    }}
                    className={`flex min-h-[46px] w-full items-center justify-center px-4 py-2.5 text-sm font-semibold cursor-pointer ${btnRadius}`}
                    style={{
                      backgroundColor: 'var(--primary-color)',
                      color: 'var(--primary-contrast-color)',
                    }}
                  >
                    Review Cart &amp; Checkout
                  </button>
                ) : (
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: 'var(--muted-text-color)' }}
                  >
                    Theme preview cart — live menus route directly to Cart &amp; Checkout.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
