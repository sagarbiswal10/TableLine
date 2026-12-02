import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  History,
  MapPin,
  PauseCircle,
  ReceiptText,
  Search,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type {
  CartItem,
  CustomerTableContextState,
  MenuCategory,
  MenuItem,
  OperatingStatusResult,
  RestaurantTheme,
  SocialLinks,
} from '../../types/models';
import { useFavorites } from '../../hooks/useFavorites';
import { useMenuSearch } from '../../hooks/useMenuSearch';
import { useTheme } from '../../hooks/useTheme';
import { buildCartItem, computeCartTotals } from '../../utils/cartPricing';
import { formatPrice } from '../../utils/currency';
import { FAVORITES_CATEGORY_ID } from '../../utils/customerMenuUtils';
import { getButtonRadiusClass } from '../../utils/themeUtils';
import { RestaurantHeader } from './RestaurantHeader';
import { RestaurantHero } from './RestaurantHero';
import { MenuSearch } from './MenuSearch';
import { CategoryNavigation } from './CategoryNavigation';
import { MenuSection } from './MenuSection';
import { MenuItemDetails } from './MenuItemDetails';
import { CartBar } from './CartBar';
import { CustomerMenuFooter } from './CustomerMenuFooter';
import { OfflineBanner } from './OfflineBanner';

export interface CustomerMenuStorefrontInfo {
  name: string;
  tagline?: string;
  description?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  socialLinks?: SocialLinks;
  city?: string;
  state?: string;
  country?: string;
  currency: string;
  isOpen: boolean;
}

export interface CustomerMenuViewProps {
  restaurantId?: string | null;
  storefront: CustomerMenuStorefrontInfo;
  theme?: Partial<RestaurantTheme> | null;
  categories: MenuCategory[];
  items: MenuItem[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  cartItems: CartItem[];
  onAddToCart: (item: CartItem) => void;
  onEditCartItem?: (previousCartItemId: string, updatedItem: CartItem) => void;
  onUpdateCartQuantity: (cartItemId: string, quantity: number) => void;
  onRemoveFromCart: (cartItemId: string) => void;
  onClearCart: () => void;
  tableContext?: CustomerTableContextState;
  onNavigateToCart?: () => void;
  recentOrderLink?: { orderNumber: string; path: string } | null;
  onNavigateToRecentOrder?: (path: string) => void;
  unavailableNotice?: string | null;
  onDismissUnavailableNotice?: () => void;
  operatingStatus?: OperatingStatusResult;
  allowSpecialInstructions?: boolean;
  isOnline?: boolean;
  isPreview?: boolean;
  previewViewport?: 'desktop' | 'mobile';
}

export function CustomerMenuView({
  restaurantId = null,
  storefront,
  theme: rawTheme,
  categories,
  items,
  searchQuery,
  onSearchChange,
  selectedCategoryId,
  onSelectCategory,
  cartItems,
  onAddToCart,
  onEditCartItem,
  onUpdateCartQuantity,
  onRemoveFromCart,
  onClearCart,
  tableContext,
  onNavigateToCart,
  recentOrderLink,
  onNavigateToRecentOrder,
  unavailableNotice,
  onDismissUnavailableNotice,
  operatingStatus,
  allowSpecialInstructions = true,
  isOnline = true,
  isPreview = false,
  previewViewport = 'desktop',
}: CustomerMenuViewProps) {
  const { theme, style } = useTheme(rawTheme);
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);
  const [editingCartItem, setEditingCartItem] = useState<CartItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);

  const favorites = useFavorites(isPreview ? null : restaurantId);

  const visibleCategories = useMemo(
    () =>
      categories
        .filter((c) => c.isActive && c.isPublished)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const categoriesById = useMemo(
    () => new Map(visibleCategories.map((c) => [c.id, c])),
    [visibleCategories]
  );

  const publishedItems = useMemo(
    () => items.filter((item) => item.isPublished && categoriesById.has(item.categoryId)),
    [items, categoriesById]
  );

  const publishedItemsById = useMemo(
    () => new Map(publishedItems.map((item) => [item.id, item])),
    [publishedItems]
  );

  const activeFavoriteCount = useMemo(() => {
    let count = 0;
    for (const item of publishedItems) {
      if (favorites.favoriteIds.has(item.id)) count += 1;
    }
    return count;
  }, [publishedItems, favorites.favoriteIds]);

  // If user unfavorites the last item while on the Favorites tab, smoothly return to All
  useEffect(() => {
    if (selectedCategoryId === FAVORITES_CATEGORY_ID && activeFavoriteCount === 0) {
      onSelectCategory('all');
    }
  }, [selectedCategoryId, activeFavoriteCount, onSelectCategory]);

  const { sortBy, setSortBy, filteredItems, groupedSections, showSortControl } =
    useMenuSearch({
      publishedItems,
      visibleCategories,
      searchQuery,
      selectedCategoryId,
      favoriteIds: favorites.favoriteIds,
    });

  const recentlyViewedItems = useMemo(() => {
    if (isPreview) return [];
    const list: MenuItem[] = [];
    for (const id of favorites.recentlyViewedIds) {
      const found = publishedItemsById.get(id);
      if (found) list.push(found);
    }
    return list;
  }, [isPreview, favorites.recentlyViewedIds, publishedItemsById]);

  const cartTotals = useMemo(() => computeCartTotals(cartItems), [cartItems]);
  const btnRadius = getButtonRadiusClass(theme.buttonStyle);
  const currency = storefront.currency || 'INR';
  const forceSingleColumn = isPreview && previewViewport === 'mobile';
  const orderingDisabled = !isPreview && Boolean(operatingStatus && !operatingStatus.canOrder);
  const isPaused = operatingStatus?.orderingStatus === 'PAUSED';
  const orderingDisabledLabel = isPaused ? 'Ordering Paused' : 'Restaurant Closed';

  const handleOpenItemDetails = (item: MenuItem) => {
    setEditingCartItem(null);
    setActiveItem(item);
    if (!isPreview) {
      favorites.recordViewed(item.id);
    }
  };

  const handleQuickAdd = (item: MenuItem) => {
    if (!item.isAvailable || orderingDisabled) return;
    if (!isPreview) {
      favorites.recordViewed(item.id);
    }
    const entry = buildCartItem(item, [], [], 1, '');
    onAddToCart(entry);
  };

  const handleEditFromDrawer = (entry: CartItem) => {
    const liveItem = publishedItemsById.get(entry.menuItemId);
    if (!liveItem) return;
    setEditingCartItem(entry);
    setActiveItem(liveItem);
  };

  const handleModalSubmit = (entry: CartItem) => {
    if (editingCartItem && onEditCartItem) {
      onEditCartItem(editingCartItem.cartItemId, entry);
      setEditingCartItem(null);
      return;
    }
    onAddToCart(entry);
  };

  return (
    <div
      style={{
        ...style,
        backgroundColor: 'var(--background-color)',
        color: 'var(--text-color)',
        fontFamily: 'var(--menu-body-font)',
      }}
      className={`${isPreview ? 'min-h-full' : 'min-h-screen'} flex flex-col`}
    >
      <RestaurantHeader
        restaurantName={storefront.name}
        logoUrl={storefront.logoUrl}
        isOpen={storefront.isOpen}
        operatingStatus={operatingStatus}
        cartItemCount={cartTotals.totalItemCount}
        buttonStyle={theme.buttonStyle}
        onOpenCart={() => {
          if (!isPreview && onNavigateToCart) {
            onNavigateToCart();
          } else {
            setCartOpen(true);
          }
        }}
        isPreview={isPreview}
      />

      <RestaurantHero
        name={storefront.name}
        tagline={storefront.tagline}
        description={storefront.description}
        logoUrl={storefront.logoUrl}
        coverImageUrl={storefront.coverImageUrl}
        isOpen={storefront.isOpen}
        operatingStatus={operatingStatus}
        city={storefront.city}
        state={storefront.state}
        country={storefront.country}
      />

      <main
        className={`mx-auto w-full max-w-5xl flex-1 px-4 pt-5 sm:px-6 ${
          cartTotals.totalItemCount > 0 ? 'pb-24' : 'pb-10'
        }`}
      >
        {/* Offline Banner */}
        {!isPreview && !isOnline && (
          <div className="mb-4">
            <OfflineBanner />
          </div>
        )}

        {/* Live Operating Status Banner when Paused or Closed */}
        {orderingDisabled && operatingStatus && (
          <div
            role="status"
            className={`mb-4 flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm ${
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
                {isPaused ? 'Ordering Paused' : 'Restaurant Closed'}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                {operatingStatus.reason ||
                  (isPaused
                    ? 'Ordering is temporarily paused.'
                    : "We're currently closed. Please try again during business hours.")}
                {operatingStatus.nextChangeLabel ? ` · ${operatingStatus.nextChangeLabel}` : ''}
              </p>
              <p className="mt-1 text-[11px] opacity-75">
                You can browse the full menu below while ordering is unavailable.
              </p>
            </div>
          </div>
        )}

        {/* Discreet Table Context & Active Session Order Bar */}
        {!isPreview &&
          (tableContext?.isValid ||
            tableContext?.notice ||
            recentOrderLink ||
            unavailableNotice) && (
            <div className="mb-4 space-y-2.5">
              {(tableContext?.isValid || recentOrderLink) && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {tableContext?.isValid && tableContext.tableNumber !== null ? (
                    <div
                      className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium"
                      style={{
                        backgroundColor: 'var(--surface-color)',
                        borderColor: 'var(--border-color)',
                      }}
                    >
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--primary-color)' }}
                        aria-hidden="true"
                      />
                      <span>
                        Ordering from{' '}
                        <strong className="font-semibold">
                          Table {tableContext.tableNumber}
                        </strong>
                        {tableContext.tableName ? ` · ${tableContext.tableName}` : ''}
                      </span>
                    </div>
                  ) : (
                    <span />
                  )}

                  {recentOrderLink && onNavigateToRecentOrder && (
                    <button
                      type="button"
                      onClick={() => onNavigateToRecentOrder(recentOrderLink.path)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer ${btnRadius}`}
                      style={{
                        backgroundColor: 'var(--surface-color)',
                        borderColor: 'var(--primary-color)',
                        color: 'var(--primary-color)',
                      }}
                    >
                      <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Track Order {recentOrderLink.orderNumber}</span>
                    </button>
                  )}
                </div>
              )}

              {tableContext?.notice && !tableContext.isValid && (
                <div
                  role="status"
                  className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>{tableContext.notice}</span>
                </div>
              )}

              {unavailableNotice && (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  <span className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{unavailableNotice}</span>
                  </span>
                  {onDismissUnavailableNotice && (
                    <button
                      type="button"
                      onClick={onDismissUnavailableNotice}
                      aria-label="Dismiss message"
                      className="p-1 text-red-700 hover:opacity-75 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

        {publishedItems.length === 0 ? (
          <div
            className="my-8 rounded-2xl border px-6 py-12 text-center"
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
              <UtensilsCrossed
                className="h-5 w-5"
                style={{ color: 'var(--primary-color)' }}
                aria-hidden="true"
              />
            </div>
            <h2
              className="mt-4 text-lg font-bold"
              style={{ fontFamily: 'var(--menu-heading-font)' }}
            >
              Menu coming soon
            </h2>
            <p
              className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed"
              style={{ color: 'var(--muted-text-color)' }}
            >
              {storefront.name} is preparing its digital menu. Published dishes will appear
              here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <MenuSearch
              query={searchQuery}
              onChange={onSearchChange}
              matchCount={filteredItems.length}
              buttonStyle={theme.buttonStyle}
              sortBy={sortBy}
              onSortChange={setSortBy}
              showSortControl={showSortControl}
            />

            <CategoryNavigation
              categories={visibleCategories}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={onSelectCategory}
              buttonStyle={theme.buttonStyle}
              favoriteCount={!isPreview ? activeFavoriteCount : 0}
            />

            {/* Recently Viewed Compact Strip (local-only, shown when browsing full menu) */}
            {!isPreview &&
              !searchQuery.trim() &&
              selectedCategoryId === 'all' &&
              recentlyViewedItems.length > 0 && (
                <section aria-label="Recently viewed dishes" className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted-text-color)' }}>
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Recently Viewed</span>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {recentlyViewedItems.map((recent) => (
                      <button
                        key={recent.id}
                        type="button"
                        onClick={() => handleOpenItemDetails(recent)}
                        className="flex w-44 shrink-0 items-center gap-2.5 rounded-xl border p-2 text-left transition-opacity hover:opacity-90 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--surface-color)',
                          borderColor: 'var(--border-color)',
                        }}
                      >
                        {recent.imageUrl ? (
                          <img
                            src={recent.imageUrl}
                            alt={recent.name}
                            loading="lazy"
                            className="h-11 w-11 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
                            style={{ backgroundColor: 'var(--surface-muted-color)' }}
                            aria-hidden="true"
                          >
                            <UtensilsCrossed
                              className="h-4 w-4 opacity-50"
                              style={{ color: 'var(--muted-text-color)' }}
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold leading-snug">
                            {recent.name}
                          </p>
                          <p
                            className="mt-0.5 text-xs font-medium tabular-nums"
                            style={{ color: 'var(--muted-text-color)' }}
                          >
                            {formatPrice(recent.price, currency)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

            {groupedSections.length === 0 ? (
              <div
                className="my-6 rounded-2xl border px-6 py-10 text-center"
                style={{
                  backgroundColor: 'var(--surface-color)',
                  borderColor: 'var(--border-color)',
                }}
              >
                <Search
                  className="mx-auto h-6 w-6 opacity-50"
                  style={{ color: 'var(--muted-text-color)' }}
                  aria-hidden="true"
                />
                <h2
                  className="mt-3 text-base font-semibold"
                  style={{ fontFamily: 'var(--menu-heading-font)' }}
                >
                  No dishes found.
                </h2>
                <p
                  className="mt-1 text-sm"
                  style={{ color: 'var(--muted-text-color)' }}
                >
                  Try another search.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    onSelectCategory('all');
                    setSortBy('default');
                  }}
                  className={`mt-4 inline-flex min-h-[40px] items-center justify-center px-4 py-2 text-xs font-semibold cursor-pointer ${btnRadius}`}
                  style={{
                    backgroundColor: 'var(--primary-color)',
                    color: 'var(--primary-contrast-color)',
                  }}
                >
                  Clear Search
                </button>
              </div>
            ) : (
              <div className="space-y-8 pt-1">
                {groupedSections.map((section) => (
                  <MenuSection
                    key={section.category.id}
                    category={section.category}
                    items={section.items}
                    currency={currency}
                    layout={theme.menuLayout}
                    cardStyle={theme.cardStyle}
                    buttonStyle={theme.buttonStyle}
                    forceSingleColumn={forceSingleColumn}
                    orderingDisabled={orderingDisabled}
                    orderingDisabledLabel={orderingDisabledLabel}
                    isFavorite={!isPreview ? favorites.isFavorite : undefined}
                    onToggleFavorite={!isPreview ? favorites.toggleFavorite : undefined}
                    onOpenDetails={handleOpenItemDetails}
                    onQuickAdd={handleQuickAdd}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <CustomerMenuFooter
        restaurantName={storefront.name}
        city={storefront.city}
        state={storefront.state}
        country={storefront.country}
        socialLinks={storefront.socialLinks}
      />

      <MenuItemDetails
        item={activeItem}
        editingCartItem={editingCartItem}
        currency={currency}
        buttonStyle={theme.buttonStyle}
        orderingDisabled={orderingDisabled}
        orderingDisabledLabel={orderingDisabledLabel}
        allowSpecialInstructions={allowSpecialInstructions}
        isFavorite={activeItem && !isPreview ? favorites.isFavorite(activeItem.id) : false}
        onToggleFavorite={!isPreview ? favorites.toggleFavorite : undefined}
        onClose={() => {
          setActiveItem(null);
          setEditingCartItem(null);
        }}
        onAddToCart={handleModalSubmit}
      />

      <CartBar
        items={cartItems}
        totalItemCount={cartTotals.totalItemCount}
        subtotal={cartTotals.subtotal}
        currency={currency}
        buttonStyle={theme.buttonStyle}
        drawerOpen={cartOpen}
        onOpenDrawer={() => setCartOpen(true)}
        onCloseDrawer={() => setCartOpen(false)}
        onUpdateQuantity={onUpdateCartQuantity}
        onRemoveItem={onRemoveFromCart}
        onEditItem={onEditCartItem ? handleEditFromDrawer : undefined}
        onClearCart={onClearCart}
        onViewCartPage={onNavigateToCart}
        isPreview={isPreview}
      />
    </div>
  );
}
