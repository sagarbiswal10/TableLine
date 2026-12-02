import { useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import type {
  BrandingAndThemeDraft,
  CartItem,
  MenuCategory,
  MenuItem,
  Restaurant,
  RestaurantTheme,
} from '../../types/models';
import { CustomerMenuView } from '../customer/CustomerMenuView';

export interface ThemePreviewProps {
  restaurant: Restaurant;
  draft: BrandingAndThemeDraft;
  previewTheme: RestaurantTheme;
  isPreviewingPreset: boolean;
  categories: MenuCategory[];
  items: MenuItem[];
  loadingMenu: boolean;
}

export function ThemePreview({
  restaurant,
  draft,
  previewTheme,
  isPreviewingPreset,
  categories,
  items,
  loadingMenu,
}: ThemePreviewProps) {
  const [viewport, setViewport] = useState<'mobile' | 'desktop'>('mobile');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [previewCart, setPreviewCart] = useState<CartItem[]>([]);

  const publishedCount = items.filter((it) => it.isPublished).length;

  const handleAddPreviewItem = (newItem: CartItem) => {
    setPreviewCart((prev) => {
      const idx = prev.findIndex((c) => c.cartItemId === newItem.cartItemId);
      if (idx >= 0) {
        return prev.map((entry, i) => {
          if (i !== idx) return entry;
          const nextQty = Math.min(99, entry.quantity + newItem.quantity);
          return {
            ...entry,
            quantity: nextQty,
            lineTotal: Math.round(entry.unitPrice * nextQty * 100) / 100,
          };
        });
      }
      return [...prev, newItem];
    });
  };

  const handleUpdatePreviewQty = (cartItemId: string, quantity: number) => {
    if (quantity <= 0) {
      setPreviewCart((prev) => prev.filter((c) => c.cartItemId !== cartItemId));
      return;
    }
    setPreviewCart((prev) =>
      prev.map((c) =>
        c.cartItemId === cartItemId
          ? {
              ...c,
              quantity,
              lineTotal: Math.round(c.unitPrice * quantity * 100) / 100,
            }
          : c
      )
    );
  };

  return (
    <div className="flex flex-col rounded-2xl border border-zinc-200 bg-zinc-100/80 overflow-hidden">
      {/* Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-zinc-900">7. Customer Menu Preview</h2>
          <p className="text-xs text-zinc-500">
            {isPreviewingPreset
              ? 'Previewing preset — click Apply Preset to adopt'
              : 'Live preview using your real published menu'}
          </p>
        </div>

        <div
          className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5"
          role="group"
          aria-label="Preview viewport size"
        >
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            aria-pressed={viewport === 'mobile'}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
              viewport === 'mobile'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mobile</span>
          </button>
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            aria-pressed={viewport === 'desktop'}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
              viewport === 'desktop'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Desktop</span>
          </button>
        </div>
      </div>

      {!loadingMenu && publishedCount === 0 && (
        <div className="border-b border-zinc-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span>
            No published dishes yet — preview shows your honest empty storefront state.
          </span>
          <Link
            to={ROUTES.ADMIN_MENU}
            className="shrink-0 font-semibold underline underline-offset-2 text-amber-950"
          >
            Manage Menu
          </Link>
        </div>
      )}

      {/* Preview Canvas */}
      <div className="flex justify-center p-4 sm:p-5">
        <div
          className={`w-full overflow-y-auto overflow-x-hidden border border-zinc-300/90 bg-white shadow-sm transition-all duration-200 ${
            viewport === 'mobile'
              ? 'max-w-[390px] h-[680px] rounded-[28px]'
              : 'max-w-full h-[680px] rounded-xl'
          }`}
        >
          {loadingMenu ? (
            <div className="flex h-full items-center justify-center p-8 text-xs text-zinc-500">
              Loading your restaurant menu for preview…
            </div>
          ) : (
            <CustomerMenuView
              storefront={{
                name: restaurant.name,
                tagline: draft.tagline,
                description: restaurant.description,
                logoUrl: draft.logoUrl,
                coverImageUrl: draft.coverImageUrl,
                socialLinks: draft.socialLinks,
                city: restaurant.city,
                state: restaurant.state,
                country: restaurant.country,
                currency: restaurant.currency,
                isOpen: restaurant.isOpen,
              }}
              theme={previewTheme}
              categories={categories}
              items={items}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={setSelectedCategoryId}
              cartItems={previewCart}
              onAddToCart={handleAddPreviewItem}
              onUpdateCartQuantity={handleUpdatePreviewQty}
              onRemoveFromCart={(id) =>
                setPreviewCart((prev) => prev.filter((c) => c.cartItemId !== id))
              }
              onClearCart={() => setPreviewCart([])}
              isPreview
              previewViewport={viewport}
            />
          )}
        </div>
      </div>
    </div>
  );
}
