import { useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { EyeOff, Store } from 'lucide-react';
import { buildOrderConfirmationPath, ROUTES } from '../../constants/routes';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useRestaurantMenu } from '../../hooks/useRestaurantMenu';
import { useRestaurantStatus } from '../../hooks/useRestaurantStatus';
import { useToast } from '../../hooks/useToast';
import { normalizeOrderingSettings } from '../../services/restaurantStatusService';
import {
  applyPublicMenuSeo,
  buildPublicMenuSeoMetadata,
  DEFAULT_SITE_TITLE,
  setDynamicJsonLd,
} from '../../utils/seo';
import { CustomerMenuSkeleton } from '../../components/customer/CustomerMenuSkeleton';
import { CustomerMenuView } from '../../components/customer/CustomerMenuView';
import { Button, ButtonLink, EmptyState, ErrorState, Modal } from '../../components/ui';

export function CustomerMenuPage() {
  const { restaurantSlug = '' } = useParams<{ restaurantSlug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const isOnline = useOnlineStatus();
  const tableToken = searchParams.get('table');

  const {
    status,
    restaurant,
    categories,
    items,
    errorMessage,
    unavailableMessage,
    clearUnavailableMessage,
    searchQuery,
    setSearchQuery,
    selectedCategoryId,
    setSelectedCategoryId,
    tableContext,
    recentSessionOrder,
    cartItems,
    pendingConflict,
    resolveConflictClearAndAdd,
    dismissConflict,
    addToCart,
    editCartItem,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    reload,
  } = useRestaurantMenu(restaurantSlug, tableToken);

  const operatingStatus = useRestaurantStatus(restaurant);
  const orderingSettings = normalizeOrderingSettings(restaurant?.orderingSettings);

  useEffect(() => {
    if (status === 'ready' && restaurant) {
      applyPublicMenuSeo(buildPublicMenuSeoMetadata(restaurant));
    } else if (status === 'not-found') {
      document.title = 'Restaurant not found — Tableline';
      setDynamicJsonLd(null);
      const robots = document.head.querySelector('meta[name="robots"]');
      robots?.setAttribute('content', 'noindex, nofollow');
    } else if (status === 'unpublished') {
      document.title = 'Menu unavailable — Tableline';
      setDynamicJsonLd(null);
      const robots = document.head.querySelector('meta[name="robots"]');
      robots?.setAttribute('content', 'noindex, nofollow');
    }
    return () => {
      document.title = DEFAULT_SITE_TITLE;
      setDynamicJsonLd(null);
    };
  }, [status, restaurant]);

  if (status === 'loading') {
    return <CustomerMenuSkeleton />;
  }

  if (status === 'not-found') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAF9] px-4 py-12 text-zinc-900">
        <div className="w-full max-w-md">
          <EmptyState
            icon={<Store className="h-5 w-5" />}
            title="Restaurant not found"
            description={`We couldn't find a restaurant menu at "/menu/${restaurantSlug}". Check the QR code or URL and try again.`}
            action={
              <ButtonLink to={ROUTES.HOME} variant="secondary">
                Return to home
              </ButtonLink>
            }
          />
        </div>
      </div>
    );
  }

  if (status === 'unpublished') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAF9] px-4 py-12 text-zinc-900">
        <div className="w-full max-w-md">
          <EmptyState
            icon={<EyeOff className="h-5 w-5" />}
            title="This restaurant is currently unavailable."
            description="The restaurant has not published its digital menu yet. Please check back later or ask your server for assistance."
            action={
              <ButtonLink to={ROUTES.HOME} variant="secondary">
                Return to home
              </ButtonLink>
            }
          />
        </div>
      </div>
    );
  }

  if (status === 'error' || !restaurant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAF9] px-4 py-12 text-zinc-900">
        <div className="w-full max-w-md">
          <ErrorState
            title="Unable to load the menu."
            message={
              !isOnline
                ? 'You appear to be offline. Please check your connection and try again.'
                : errorMessage ||
                  'Something went wrong while fetching this menu. Please try again.'
            }
            onRetry={() => void reload()}
          />
        </div>
      </div>
    );
  }

  const recentOrderLink = recentSessionOrder
    ? {
        orderNumber: recentSessionOrder.orderNumber,
        path: buildOrderConfirmationPath(recentSessionOrder.orderId, {
          restaurantId: recentSessionOrder.restaurantId,
          accessToken: recentSessionOrder.accessToken,
        }),
      }
    : null;

  return (
    <>
      <CustomerMenuView
        restaurantId={restaurant.restaurantId}
        isOnline={isOnline}
        storefront={{
          name: restaurant.name,
          tagline: restaurant.tagline,
          description: restaurant.description,
          logoUrl: restaurant.logoUrl,
          coverImageUrl: restaurant.coverImageUrl,
          socialLinks: restaurant.socialLinks,
          city: restaurant.city,
          state: restaurant.state,
          country: restaurant.country,
          currency: restaurant.currency || 'INR',
          isOpen: operatingStatus.restaurantStatus === 'OPEN',
        }}
        operatingStatus={operatingStatus}
        allowSpecialInstructions={orderingSettings.allowSpecialInstructions}
        theme={restaurant.theme}
        categories={categories}
        items={items}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategoryId={selectedCategoryId}
        onSelectCategory={setSelectedCategoryId}
        tableContext={tableContext}
        recentOrderLink={recentOrderLink}
        onNavigateToRecentOrder={(path) => navigate(path)}
        unavailableNotice={unavailableMessage}
        onDismissUnavailableNotice={clearUnavailableMessage}
        cartItems={cartItems}
        onAddToCart={(item) => {
          void addToCart(item).then((added) => {
            if (added) {
              toast.success('Added to cart', item.name);
            }
          });
        }}
        onEditCartItem={editCartItem}
        onUpdateCartQuantity={updateCartQuantity}
        onRemoveFromCart={removeFromCart}
        onClearCart={clearCart}
        onNavigateToCart={() => navigate(ROUTES.CART)}
      />

      {/* Cross-Restaurant Cart Protection Modal */}
      <Modal
        open={Boolean(pendingConflict)}
        onClose={dismissConflict}
        title="You can only order from one restaurant at a time."
        description={
          pendingConflict
            ? `Your cart currently has ${pendingConflict.conflict.existingItemCount} ${
                pendingConflict.conflict.existingItemCount === 1 ? 'item' : 'items'
              } from ${pendingConflict.conflict.existingRestaurantName}.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={dismissConflict}>
              Continue with current restaurant
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={resolveConflictClearAndAdd}
            >
              Clear current cart
            </Button>
          </>
        }
      >
        <p className="text-sm text-zinc-600">
          Clearing your current cart will start a fresh order for{' '}
          <span className="font-semibold text-zinc-900">{restaurant.name}</span>.
        </p>
      </Modal>
    </>
  );
}
