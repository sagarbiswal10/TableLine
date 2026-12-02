import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Edit3,
  MapPin,
  Minus,
  PauseCircle,
  Plus,
  ReceiptText,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  buildCustomerMenuPath,
  buildOrderConfirmationPath,
  ROUTES,
} from '../../constants/routes';
import { useCart } from '../../hooks/useCart';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useRestaurantStatus } from '../../hooks/useRestaurantStatus';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../hooks/useToast';
import type { CartItem, MenuItem, PublicRestaurant } from '../../types/models';
import {
  fetchPublicMenuItem,
  fetchPublicRestaurantBySlug,
} from '../../services/customerMenuService';
import { orderService } from '../../services/orderService';
import { normalizeOrderingSettings } from '../../services/restaurantStatusService';
import { formatPrice } from '../../utils/currency';
import { getButtonRadiusClass } from '../../utils/themeUtils';
import { MenuItemDetails } from '../../components/customer/MenuItemDetails';
import { OfflineBanner } from '../../components/customer/OfflineBanner';
import { ConfirmDialog } from '../../components/ui';

export function CartPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const {
    cart,
    items,
    itemCount,
    subtotal,
    updateQuantity,
    editItem,
    removeItem,
    clearCart,
  } = useCart();

  const [restaurant, setRestaurant] = useState<PublicRestaurant | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // State for editing an existing cart line via the shared MenuItemDetails modal
  const [editingCartItem, setEditingCartItem] = useState<CartItem | null>(null);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);

  const isOnline = useOnlineStatus();
  const { theme, style } = useTheme(restaurant?.theme);
  const btnRadius = getButtonRadiusClass(theme.buttonStyle);
  const operatingStatus = useRestaurantStatus(restaurant);
  const orderingSettings = normalizeOrderingSettings(restaurant?.orderingSettings);
  const orderingBlocked = Boolean(restaurant && !operatingStatus.canOrder) || !isOnline;
  const isPaused = operatingStatus.orderingStatus === 'PAUSED';
  const blockedCtaLabel = !isOnline
    ? 'Offline'
    : isPaused
      ? 'Ordering Paused'
      : 'Restaurant Closed';

  useEffect(() => {
    document.title = cart?.restaurantName
      ? `Your Cart — ${cart.restaurantName}`
      : 'Your Cart — Tableline';
    return () => {
      document.title = 'Tableline — Digital Restaurant Menu & Ordering Platform';
    };
  }, [cart?.restaurantName]);

  useEffect(() => {
    if (!cart?.restaurantSlug) {
      setRestaurant(null);
      return;
    }
    let cancelled = false;
    void fetchPublicRestaurantBySlug(cart.restaurantSlug).then((pub) => {
      if (!cancelled && pub) setRestaurant(pub);
    });
    return () => {
      cancelled = true;
    };
  }, [cart?.restaurantSlug]);

  const recentOrders = orderService.getSessionOrderRefs(cart?.restaurantId);
  const latestOrder = recentOrders[0] ?? null;

  const menuReturnPath = cart?.restaurantSlug
    ? buildCustomerMenuPath(cart.restaurantSlug, cart.qrToken || undefined)
    : latestOrder?.restaurantSlug
    ? buildCustomerMenuPath(latestOrder.restaurantSlug)
    : ROUTES.HOME;

  const currency = cart?.currency || restaurant?.currency || 'INR';

  const handleOpenEdit = async (entry: CartItem) => {
    if (!cart) return;
    setLoadingEditId(entry.cartItemId);
    try {
      const liveItem = await fetchPublicMenuItem(cart.restaurantId, entry.menuItemId);
      if (!liveItem || !liveItem.isPublished || !liveItem.isAvailable) {
        toast.error(
          `${entry.name} is currently unavailable.`,
          'You can remove it from your cart.'
        );
        return;
      }
      setEditingCartItem(entry);
      setEditingMenuItem(liveItem);
    } finally {
      setLoadingEditId(null);
    }
  };

  const handleSaveEditedLine = (updatedCartItem: CartItem) => {
    if (!editingCartItem) return;
    editItem(editingCartItem.cartItemId, updatedCartItem);
    setEditingCartItem(null);
    setEditingMenuItem(null);
  };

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
      {/* Top Bar */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'var(--surface-color)',
          borderColor: 'var(--border-color)',
        }}
      >
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to={menuReturnPath}
              aria-label="Back to menu"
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
                {cart?.restaurantName || 'Your Cart'}
              </h1>
              {cart?.tableNumber !== null && cart?.tableNumber !== undefined ? (
                <p
                  className="flex items-center gap-1 text-xs font-medium"
                  style={{ color: 'var(--muted-text-color)' }}
                >
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>
                    Table {cart.tableNumber}
                    {cart.tableName ? ` · ${cart.tableName}` : ''}
                  </span>
                </p>
              ) : cart ? (
                <p className="text-xs" style={{ color: 'var(--muted-text-color)' }}>
                  {itemCount} {itemCount === 1 ? 'item' : 'items'} in cart
                </p>
              ) : null}
            </div>
          </div>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="min-h-[36px] shrink-0 px-2.5 text-xs font-semibold underline underline-offset-4 transition-opacity hover:opacity-80 cursor-pointer"
              style={{ color: 'var(--muted-text-color)' }}
            >
              Clear Cart
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 pb-28 sm:pb-12">
        {items.length === 0 ? (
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
              Explore the menu and customize your favorite dishes to start an order.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <Link
                to={menuReturnPath}
                className={`inline-flex min-h-[44px] items-center justify-center px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-95 ${btnRadius}`}
                style={{
                  backgroundColor: 'var(--primary-color)',
                  color: 'var(--primary-contrast-color)',
                }}
              >
                Browse Menu
              </Link>
              {latestOrder && (
                <Link
                  to={buildOrderConfirmationPath(latestOrder.orderId, {
                    restaurantId: latestOrder.restaurantId,
                    accessToken: latestOrder.accessToken,
                  })}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 border px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 ${btnRadius}`}
                  style={{
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-color)',
                  }}
                >
                  <ReceiptText className="h-4 w-4" aria-hidden="true" />
                  View Order {latestOrder.orderNumber}
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {!isOnline && <OfflineBanner />}

            {Boolean(restaurant && !operatingStatus.canOrder) && (
              <div
                role="status"
                className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm ${
                  isPaused
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-zinc-300 bg-zinc-100 text-zinc-900'
                }`}
              >
                {isPaused ? (
                  <PauseCircle
                    className="h-5 w-5 shrink-0 mt-0.5 text-amber-700"
                    aria-hidden="true"
                  />
                ) : (
                  <Clock
                    className="h-5 w-5 shrink-0 mt-0.5 text-zinc-700"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <p className="font-semibold">
                    {isPaused ? 'Ordering is temporarily paused.' : 'Restaurant Closed'}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                    {operatingStatus.reason ||
                      (isPaused
                        ? 'Your cart is saved. You can review or edit items while ordering is paused.'
                        : 'Ordering is currently unavailable.')}
                    {operatingStatus.nextChangeLabel
                      ? ` · ${operatingStatus.nextChangeLabel}`
                      : ''}
                  </p>
                </div>
              </div>
            )}

            {/* Cart Items List */}
            <div
              className="overflow-hidden rounded-2xl border"
              style={{
                backgroundColor: 'var(--surface-color)',
                borderColor: 'var(--border-color)',
              }}
            >
              <ul className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                {items.map((entry) => (
                  <li
                    key={entry.cartItemId}
                    className="p-4 sm:p-5"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div className="flex gap-3.5 sm:gap-4">
                      {/* Item Thumbnail */}
                      {entry.imageUrl ? (
                        <img
                          src={entry.imageUrl}
                          alt={entry.name}
                          className="h-16 w-16 shrink-0 rounded-xl object-cover sm:h-20 sm:w-20"
                        />
                      ) : (
                        <div
                          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border sm:h-20 sm:w-20"
                          style={{
                            backgroundColor: 'var(--surface-muted-color)',
                            borderColor: 'var(--border-color)',
                          }}
                          aria-hidden="true"
                        >
                          <UtensilsCrossed
                            className="h-5 w-5 opacity-45"
                            style={{ color: 'var(--muted-text-color)' }}
                          />
                        </div>
                      )}

                      {/* Details */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-sm font-bold leading-snug sm:text-base">
                            {entry.name}
                          </h2>
                          <span className="shrink-0 text-sm font-bold tabular-nums sm:text-base">
                            {formatPrice(entry.itemTotal, currency)}
                          </span>
                        </div>

                        <p
                          className="mt-0.5 text-xs tabular-nums"
                          style={{ color: 'var(--muted-text-color)' }}
                        >
                          {formatPrice(entry.unitPrice, currency)} each
                        </p>

                        {entry.selectedVariants.length > 0 && (
                          <p
                            className="mt-1.5 text-xs"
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
                            className="mt-1.5 rounded-lg border px-2.5 py-1.5 text-xs italic"
                            style={{
                              backgroundColor: 'var(--surface-muted-color)',
                              borderColor: 'var(--border-color)',
                              color: 'var(--muted-text-color)',
                            }}
                          >
                            “{entry.specialInstructions}”
                          </p>
                        )}

                        {/* Controls Row */}
                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
                          <div
                            className={`inline-flex items-center border ${btnRadius}`}
                            style={{ borderColor: 'var(--border-color)' }}
                            role="group"
                            aria-label={`Quantity for ${entry.name}`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(entry.cartItemId, entry.quantity - 1)
                              }
                              aria-label={`Decrease quantity of ${entry.name}`}
                              className="flex h-10 w-10 items-center justify-center cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="min-w-[2rem] text-center text-sm font-semibold tabular-nums">
                              {entry.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(entry.cartItemId, entry.quantity + 1)
                              }
                              aria-label={`Increase quantity of ${entry.name}`}
                              className="flex h-10 w-10 items-center justify-center cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              disabled={loadingEditId === entry.cartItemId}
                              onClick={() => void handleOpenEdit(entry)}
                              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold transition-opacity hover:opacity-80 disabled:opacity-50 cursor-pointer"
                              style={{ color: 'var(--primary-color)' }}
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {loadingEditId === entry.cartItemId ? 'Loading…' : 'Edit'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => removeItem(entry.cartItemId)}
                              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium transition-opacity hover:opacity-80 cursor-pointer"
                              style={{ color: 'var(--muted-text-color)' }}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Add More Link + Summary Card */}
            <div
              className="rounded-2xl border p-5 space-y-4"
              style={{
                backgroundColor: 'var(--surface-color)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="flex items-center justify-between text-sm">
                <span style={{ color: 'var(--muted-text-color)' }}>
                  Subtotal ({itemCount} {itemCount === 1 ? 'item' : 'items'})
                </span>
                <span className="text-lg font-bold tabular-nums">
                  {formatPrice(subtotal, currency)}
                </span>
              </div>

              <p
                className="text-xs leading-relaxed"
                style={{ color: 'var(--muted-text-color)' }}
              >
                Final prices and item availability are re-verified automatically at checkout.
              </p>

              <div className="hidden sm:flex items-center justify-between gap-3 pt-1">
                <Link
                  to={menuReturnPath}
                  className={`inline-flex min-h-[46px] items-center justify-center border px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-85 ${btnRadius}`}
                  style={{
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-color)',
                  }}
                >
                  Add More Items
                </Link>
                <button
                  type="button"
                  disabled={orderingBlocked}
                  onClick={() => navigate(ROUTES.CHECKOUT)}
                  className={`inline-flex min-h-[46px] flex-1 max-w-xs items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${btnRadius}`}
                  style={{
                    backgroundColor: 'var(--primary-color)',
                    color: 'var(--primary-contrast-color)',
                  }}
                >
                  {orderingBlocked ? (
                    <span>{blockedCtaLabel}</span>
                  ) : (
                    <>
                      <span>Proceed to Checkout</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatPrice(subtotal, currency)}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Sticky Bottom Checkout CTA */}
      {items.length > 0 && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 border-t px-4 py-3 sm:hidden"
          style={{
            backgroundColor: 'var(--surface-color)',
            borderColor: 'var(--border-color)',
          }}
        >
          <button
            type="button"
            disabled={orderingBlocked}
            onClick={() => navigate(ROUTES.CHECKOUT)}
            className={`flex min-h-[50px] w-full items-center justify-between gap-3 px-5 py-3 text-sm font-semibold shadow-sm disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${btnRadius}`}
            style={{
              backgroundColor: 'var(--primary-color)',
              color: 'var(--primary-contrast-color)',
            }}
          >
            <span>{orderingBlocked ? blockedCtaLabel : 'Proceed to Checkout'}</span>
            <span className="tabular-nums">{formatPrice(subtotal, currency)}</span>
          </button>
        </div>
      )}

      {/* Reused Customization Modal for Editing Existing Cart Lines */}
      <MenuItemDetails
        item={editingMenuItem}
        editingCartItem={editingCartItem}
        currency={currency}
        buttonStyle={theme.buttonStyle}
        allowSpecialInstructions={orderingSettings.allowSpecialInstructions}
        onClose={() => {
          setEditingCartItem(null);
          setEditingMenuItem(null);
        }}
        onAddToCart={handleSaveEditedLine}
      />

      {/* Clear Cart Confirmation */}
      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear your cart?"
        description="Remove all items from your cart?"
        confirmLabel="Clear Cart"
        destructive
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          clearCart();
          setConfirmClearOpen(false);
        }}
      />
    </div>
  );
}
