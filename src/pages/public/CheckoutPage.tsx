import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MapPin,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import {
  buildCustomerMenuPath,
  buildOrderConfirmationPath,
  ROUTES,
} from '../../constants/routes';
import { useCart } from '../../hooks/useCart';
import { useCheckout } from '../../hooks/useCheckout';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../hooks/useToast';
import { formatPrice } from '../../utils/currency';
import { getButtonRadiusClass } from '../../utils/themeUtils';
import { OfflineBanner } from '../../components/customer/OfflineBanner';

export function CheckoutPage() {
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const toast = useToast();
  const { cart, items, itemCount, subtotal, replaceItems, clearCart } = useCart();

  const checkout = useCheckout({
    cart,
    onReplaceCartItems: replaceItems,
    onClearCart: clearCart,
  });

  const { theme, style } = useTheme(checkout.restaurant?.theme);
  const btnRadius = getButtonRadiusClass(theme.buttonStyle);
  const currency = cart?.currency || checkout.restaurant?.currency || 'INR';

  useEffect(() => {
    document.title = cart?.restaurantName
      ? `Checkout — ${cart.restaurantName}`
      : 'Checkout — Tableline';
    return () => {
      document.title = 'Tableline — Digital Restaurant Menu & Ordering Platform';
    };
  }, [cart?.restaurantName]);

  const menuReturnPath = cart?.restaurantSlug
    ? buildCustomerMenuPath(cart.restaurantSlug, cart.qrToken || undefined)
    : ROUTES.HOME;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isOnline) return;
    const created = await checkout.placeOrder();
    if (created) {
      toast.success(
        'Order Placed!',
        `Order ${created.orderNumber} has been sent to the kitchen.`
      );
      navigate(
        buildOrderConfirmationPath(created.orderId, {
          restaurantId: created.restaurantId,
          accessToken: created.accessToken,
        }),
        {
          replace: true,
          state: { initialOrder: created, justPlaced: true },
        }
      );
      clearCart();
      return;
    }

    // Bring the customer directly to the first invalid input or error banner
    window.setTimeout(() => {
      const firstInvalid = document.querySelector<HTMLElement>(
        'input[aria-invalid="true"], [role="alert"]'
      );
      if (firstInvalid) {
        firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (firstInvalid instanceof HTMLInputElement) {
          firstInvalid.focus();
        }
      }
    }, 30);
  };

  const isOrderBlocked =
    !isOnline ||
    checkout.validating ||
    checkout.submitting ||
    checkout.blockingStatus !== 'none' ||
    checkout.unavailableItems.length > 0 ||
    checkout.priceReviewRequired;

  return (
    <div
      style={{
        ...style,
        backgroundColor: 'var(--background-color)',
        color: 'var(--text-color)',
        fontFamily: 'var(--menu-body-font)',
      }}
      className="min-h-screen flex flex-col"
    >
      {/* Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'var(--surface-color)',
          borderColor: 'var(--border-color)',
        }}
      >
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to={ROUTES.CART}
              aria-label="Back to cart"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-opacity hover:opacity-80"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <h1
                className="truncate text-base font-bold sm:text-lg"
                style={{ fontFamily: 'var(--menu-heading-font)' }}
              >
                Checkout
              </h1>
              {cart?.restaurantName && (
                <p
                  className="truncate text-xs font-medium"
                  style={{ color: 'var(--muted-text-color)' }}
                >
                  {cart.restaurantName}
                  {cart.tableNumber !== null ? ` · Table ${cart.tableNumber}` : ''}
                </p>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 pb-28 lg:pb-12">
        {!cart || items.length === 0 ? (
          <div
            className="mx-auto my-8 max-w-md rounded-2xl border px-6 py-12 text-center"
            style={{
              backgroundColor: 'var(--surface-color)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: 'var(--surface-muted-color)',
                borderColor: 'var(--border-color)',
              }}
            >
              <ShoppingBag
                className="h-5 w-5"
                style={{ color: 'var(--primary-color)' }}
                aria-hidden="true"
              />
            </div>
            <h2
              className="mt-4 text-lg font-bold"
              style={{ fontFamily: 'var(--menu-heading-font)' }}
            >
              Your cart is empty.
            </h2>
            <p
              className="mt-1.5 text-sm leading-relaxed"
              style={{ color: 'var(--muted-text-color)' }}
            >
              Add dishes to your cart before proceeding to checkout.
            </p>
            <Link
              to={menuReturnPath}
              className={`mt-6 inline-flex min-h-[44px] items-center justify-center px-5 py-2.5 text-sm font-semibold ${btnRadius}`}
              style={{
                backgroundColor: 'var(--primary-color)',
                color: 'var(--primary-contrast-color)',
              }}
            >
              Browse Menu
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {!isOnline && <OfflineBanner />}

            {/* Live Validation Skeleton */}
            {checkout.validating && (
              <div
                aria-busy="true"
                aria-label="Verifying live menu prices and availability"
                className="space-y-3 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--surface-color)',
                  borderColor: 'var(--border-color)',
                }}
              >
                <div className="flex items-center gap-2.5 text-xs font-medium" style={{ color: 'var(--muted-text-color)' }}>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Verifying live menu prices and availability…</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="h-3 rounded bg-zinc-200/70 animate-pulse" />
                  <div className="h-3 rounded bg-zinc-200/70 animate-pulse" />
                </div>
              </div>
            )}

            {/* Price Changed Review Banner */}
            {checkout.priceReviewRequired && checkout.priceChangedNotice && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <div className="flex-1 space-y-2">
                    <p className="text-sm font-bold">{checkout.priceChangedNotice}</p>
                    <p className="text-xs leading-relaxed text-amber-900">
                      Your order summary has been updated with the restaurant&apos;s current
                      prices. Please review the new total of{' '}
                      <strong>{formatPrice(subtotal, currency)}</strong> before placing your
                      order.
                    </p>
                    <button
                      type="button"
                      onClick={checkout.acknowledgePriceChange}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer ${btnRadius}`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      I&apos;ve reviewed the updated total
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Unavailable Items Banner */}
            {checkout.unavailableItems.length > 0 && (
              <div
                role="alert"
                className="rounded-2xl border border-red-300 bg-red-50 p-4 text-red-900"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
                    aria-hidden="true"
                  />
                  <div className="flex-1 space-y-2">
                    <p className="text-sm font-bold">
                      {checkout.unavailableItems.length === 1
                        ? checkout.unavailableItems[0].reason
                        : 'One or more items in your cart are no longer available. Please review your cart.'}
                    </p>
                    {checkout.unavailableItems.length > 1 && (
                      <ul className="list-disc pl-4 text-xs space-y-0.5">
                        {checkout.unavailableItems.map((u) => (
                          <li key={u.menuItemId}>{u.reason}</li>
                        ))}
                      </ul>
                    )}
                    <button
                      type="button"
                      onClick={checkout.removeUnavailableFromCart}
                      className={`inline-flex min-h-[38px] items-center bg-red-700 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer ${btnRadius}`}
                    >
                      Remove unavailable{' '}
                      {checkout.unavailableItems.length === 1 ? 'item' : 'items'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* General Error / Paused / Closed / Table Error Banner */}
            {checkout.bannerError && checkout.unavailableItems.length === 0 && (
              <div
                role="alert"
                className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                  checkout.blockingStatus === 'ordering-paused'
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-red-300 bg-red-50 text-red-900'
                }`}
              >
                <AlertCircle
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    checkout.blockingStatus === 'ordering-paused'
                      ? 'text-amber-700'
                      : 'text-red-600'
                  }`}
                  aria-hidden="true"
                />
                <div className="flex-1">
                  {(checkout.blockingStatus === 'ordering-paused' ||
                    checkout.blockingStatus === 'restaurant-closed') && (
                    <p className="font-bold">Ordering is currently unavailable.</p>
                  )}
                  <p className="font-medium">{checkout.bannerError}</p>
                  {checkout.blockingStatus !== 'none' && (
                    <Link
                      to={menuReturnPath}
                      className="mt-2 inline-block text-xs font-semibold underline underline-offset-2"
                    >
                      Return to menu
                    </Link>
                  )}
                </div>
              </div>
            )}

            {/* Centered 2-Column Desktop / Stacked Mobile Checkout Layout */}
            <form
              id="checkout-form"
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="grid grid-cols-1 gap-6 lg:grid-cols-12"
            >
              {/* Left Column: Customer Info, Table Info, Order Notes */}
              <div className="space-y-5 lg:col-span-7">
                {/* Table Information */}
                <section
                  className="rounded-2xl border p-5"
                  style={{
                    backgroundColor: 'var(--surface-color)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                        style={{
                          backgroundColor: 'var(--surface-muted-color)',
                          borderColor: 'var(--border-color)',
                        }}
                      >
                        <MapPin
                          className="h-4 w-4"
                          style={{ color: 'var(--primary-color)' }}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="min-w-0">
                        <p
                          className="text-xs font-semibold uppercase tracking-wider"
                          style={{ color: 'var(--muted-text-color)' }}
                        >
                          Dining Details
                        </p>
                        <p className="mt-0.5 truncate text-sm font-bold">
                          {cart.tableNumber !== null
                            ? `Table ${cart.tableNumber}${
                                cart.tableName ? ` · ${cart.tableName}` : ''
                              }`
                            : 'Dine-In Order'}
                        </p>
                      </div>
                    </div>
                    <span
                      className="shrink-0 text-xs font-medium"
                      style={{ color: 'var(--muted-text-color)' }}
                    >
                      {cart.restaurantName}
                    </span>
                  </div>
                </section>

                {/* Customer Details */}
                <section
                  className="rounded-2xl border p-5 space-y-4"
                  style={{
                    backgroundColor: 'var(--surface-color)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <div>
                    <h2
                      className="text-base font-bold"
                      style={{ fontFamily: 'var(--menu-heading-font)' }}
                    >
                      Customer Information
                    </h2>
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: 'var(--muted-text-color)' }}
                    >
                      No account needed. Used only by the restaurant to serve your order.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-customer-name"
                      className="block text-sm font-semibold"
                    >
                      Customer Name{' '}
                      {checkout.orderingSettings.requireCustomerName ? (
                        <span className="text-red-600">*</span>
                      ) : (
                        <span
                          className="font-normal"
                          style={{ color: 'var(--muted-text-color)' }}
                        >
                          (optional)
                        </span>
                      )}
                    </label>
                    <input
                      id="checkout-customer-name"
                      type="text"
                      autoComplete="name"
                      required={checkout.orderingSettings.requireCustomerName}
                      maxLength={100}
                      value={checkout.customerName}
                      onChange={(e) => checkout.setCustomerName(e.target.value)}
                      placeholder="Enter your name"
                      aria-invalid={Boolean(checkout.fieldErrors.name)}
                      className="min-h-[48px] w-full rounded-xl border px-3.5 py-2.5 text-base focus:outline-none"
                      style={{
                        backgroundColor: 'var(--background-color)',
                        borderColor: checkout.fieldErrors.name
                          ? '#DC2626'
                          : 'var(--border-color)',
                        color: 'var(--text-color)',
                      }}
                    />
                    {checkout.fieldErrors.name && (
                      <p role="alert" className="text-xs font-medium text-red-600">
                        {checkout.fieldErrors.name}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-customer-phone"
                      className="block text-sm font-semibold"
                    >
                      Mobile Number{' '}
                      {checkout.orderingSettings.requireCustomerPhone ? (
                        <span className="text-red-600">*</span>
                      ) : (
                        <span
                          className="font-normal"
                          style={{ color: 'var(--muted-text-color)' }}
                        >
                          (optional)
                        </span>
                      )}
                    </label>
                    <input
                      id="checkout-customer-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required={checkout.orderingSettings.requireCustomerPhone}
                      maxLength={20}
                      value={checkout.customerPhone}
                      onChange={(e) => checkout.setCustomerPhone(e.target.value)}
                      placeholder="e.g., 98765 43210"
                      aria-invalid={Boolean(checkout.fieldErrors.phone)}
                      className="min-h-[48px] w-full rounded-xl border px-3.5 py-2.5 text-base focus:outline-none"
                      style={{
                        backgroundColor: 'var(--background-color)',
                        borderColor: checkout.fieldErrors.phone
                          ? '#DC2626'
                          : 'var(--border-color)',
                        color: 'var(--text-color)',
                      }}
                    />
                    {checkout.fieldErrors.phone && (
                      <p role="alert" className="text-xs font-medium text-red-600">
                        {checkout.fieldErrors.phone}
                      </p>
                    )}
                  </div>
                </section>

                {/* Optional Order Notes */}
                {checkout.orderingSettings.allowSpecialInstructions && (
                  <section
                    className="rounded-2xl border p-5 space-y-2"
                    style={{
                      backgroundColor: 'var(--surface-color)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    <label
                      htmlFor="checkout-order-notes"
                      className="block text-sm font-semibold"
                    >
                      Special Instructions{' '}
                      <span
                        className="font-normal"
                        style={{ color: 'var(--muted-text-color)' }}
                      >
                        (optional)
                      </span>
                    </label>
                    <textarea
                      id="checkout-order-notes"
                      rows={3}
                      maxLength={300}
                      value={checkout.notes}
                      onChange={(e) => checkout.setNotes(e.target.value)}
                      placeholder="e.g., Less spicy, please serve starters first…"
                      className="w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none"
                      style={{
                        backgroundColor: 'var(--background-color)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-color)',
                      }}
                    />
                  </section>
                )}
              </div>

              {/* Right Column: Order Summary & Price Breakdown */}
              <div className="lg:col-span-5">
                <section
                  className="rounded-2xl border p-5 space-y-4 lg:sticky lg:top-24"
                  style={{
                    backgroundColor: 'var(--surface-color)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      className="text-base font-bold"
                      style={{ fontFamily: 'var(--menu-heading-font)' }}
                    >
                      Order Summary
                    </h2>
                    <Link
                      to={ROUTES.CART}
                      className="text-xs font-semibold underline underline-offset-2"
                      style={{ color: 'var(--primary-color)' }}
                    >
                      Edit Cart
                    </Link>
                  </div>

                  <ul
                    className="divide-y border-t border-b"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    {items.map((entry) => (
                      <li
                        key={entry.cartItemId}
                        className="flex items-start justify-between gap-3 py-3 text-sm"
                        style={{ borderColor: 'var(--border-color)' }}
                      >
                        <div className="min-w-0">
                          <p className="font-medium leading-snug">
                            <span className="font-semibold tabular-nums">
                              {entry.quantity}×
                            </span>{' '}
                            {entry.name}
                          </p>
                          {entry.selectedVariants.length > 0 && (
                            <p
                              className="mt-0.5 text-xs"
                              style={{ color: 'var(--muted-text-color)' }}
                            >
                              {entry.selectedVariants
                                .map((v) => v.optionName)
                                .join(' · ')}
                            </p>
                          )}
                          {entry.selectedAddOns.length > 0 && (
                            <p
                              className="mt-0.5 text-xs"
                              style={{ color: 'var(--muted-text-color)' }}
                            >
                              + {entry.selectedAddOns.map((a) => a.name).join(', ')}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {formatPrice(entry.itemTotal, currency)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {/* Price Breakdown */}
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span style={{ color: 'var(--muted-text-color)' }}>
                        Subtotal ({itemCount} {itemCount === 1 ? 'item' : 'items'})
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatPrice(subtotal, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span style={{ color: 'var(--muted-text-color)' }}>Tax</span>
                      <span className="font-medium tabular-nums">
                        {formatPrice(0, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span style={{ color: 'var(--muted-text-color)' }}>
                        Service Charge
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatPrice(0, currency)}
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-between border-t pt-3 text-base font-bold"
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      <span>Total</span>
                      <span className="tabular-nums">
                        {formatPrice(subtotal, currency)}
                      </span>
                    </div>
                  </div>

                  <p
                    className="rounded-xl border px-3 py-2 text-xs leading-relaxed"
                    style={{
                      backgroundColor: 'var(--surface-muted-color)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--muted-text-color)',
                    }}
                  >
                    Pay directly at the restaurant. Your order goes straight to the kitchen
                    once placed.
                  </p>

                  {/* Inline error directly above Desktop Place Order CTA */}
                  {(checkout.fieldErrors.name ||
                    checkout.fieldErrors.phone ||
                    checkout.bannerError) && (
                    <p
                      role="alert"
                      className="hidden lg:flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                      <span>
                        {checkout.fieldErrors.name ||
                          checkout.fieldErrors.phone ||
                          checkout.bannerError}
                      </span>
                    </p>
                  )}

                  {/* Desktop Place Order CTA */}
                  <button
                    type="submit"
                    disabled={isOrderBlocked}
                    className={`hidden lg:flex min-h-[50px] w-full items-center justify-center gap-2 px-5 py-3 text-sm font-semibold transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${btnRadius}`}
                    style={{
                      backgroundColor: 'var(--primary-color)',
                      color: 'var(--primary-contrast-color)',
                    }}
                  >
                    {checkout.submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Placing Order...</span>
                      </>
                    ) : (
                      <>
                        <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                        <span>Place Order · {formatPrice(subtotal, currency)}</span>
                      </>
                    )}
                  </button>
                </section>
              </div>
            </form>
          </div>
        )}
      </main>

      {/* Mobile Sticky Bottom Place Order Button */}
      {cart && items.length > 0 && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 border-t px-4 py-3 lg:hidden space-y-2"
          style={{
            backgroundColor: 'var(--surface-color)',
            borderColor: 'var(--border-color)',
          }}
        >
          {(checkout.fieldErrors.name ||
            checkout.fieldErrors.phone ||
            checkout.bannerError) && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
              <span>
                {checkout.fieldErrors.name ||
                  checkout.fieldErrors.phone ||
                  checkout.bannerError}
              </span>
            </p>
          )}
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={isOrderBlocked}
            className={`flex min-h-[52px] w-full items-center justify-center gap-2 px-5 py-3 text-sm font-semibold shadow-sm transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${btnRadius}`}
            style={{
              backgroundColor: 'var(--primary-color)',
              color: 'var(--primary-contrast-color)',
            }}
          >
            {checkout.submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Placing Order...</span>
              </>
            ) : (
              <>
                <span>Place Order</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatPrice(subtotal, currency)}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
