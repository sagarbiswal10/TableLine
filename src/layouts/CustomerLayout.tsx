import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { QrCode, ShoppingBag } from 'lucide-react';
import { ROUTES } from '../constants/routes';
import { Badge, Drawer, EmptyState } from '../components/ui';

export interface CustomerLayoutProps {
  restaurantName: string;
  isOpen?: boolean;
  tableToken?: string | null;
  cartCount?: number;
  showCart?: boolean;
  children: ReactNode;
}

export function CustomerLayout({
  restaurantName,
  isOpen,
  tableToken,
  cartCount = 0,
  showCart = true,
  children,
}: CustomerLayoutProps) {
  const [cartOpen, setCartOpen] = useState(false);

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col">
      {/* Compact mobile-first sticky header (56px, well within 15% mobile sticky cap) */}
      <header className="sticky top-0 z-30 h-14 border-b border-zinc-200 bg-white/95 backdrop-blur-xs">
        <div className="h-full max-w-5xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="text-base sm:text-lg font-bold tracking-tight text-zinc-900 truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {restaurantName}
            </span>
            {typeof isOpen === 'boolean' && (
              <Badge tone={isOpen ? 'success' : 'neutral'}>
                {isOpen ? 'Open' : 'Closed'}
              </Badge>
            )}
          </div>

          {showCart && (
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Open cart, ${cartCount} items`}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span>Cart</span>
              <span className="font-mono text-xs font-semibold text-zinc-600 tabular-nums">
                ({cartCount})
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Non-sticky table QR session indicator */}
      {tableToken && (
        <div className="border-b border-emerald-200/80 bg-emerald-50/70">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2 text-xs sm:text-sm text-emerald-950">
            <QrCode className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Dine-in table session detected ·{' '}
              <span className="font-mono font-medium">{tableToken}</span>
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>

      {/* Quiet storefront footer */}
      <footer className="border-t border-zinc-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <span>Digital menu powered by Tableline</span>
          <Link to={ROUTES.HOME} className="hover:text-zinc-900 transition-colors">
            For restaurant owners
          </Link>
        </div>
      </footer>

      {/* Cart Drawer Foundation */}
      <Drawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title="Your order"
        description={
          tableToken ? `Dine-in table token: ${tableToken}` : 'Dine-in cart'
        }
        side="right"
      >
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" />}
          title="Your cart is empty"
          description="Items you add from the restaurant menu will appear here when ordering is enabled."
        />
      </Drawer>
    </div>
  );
}
