import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChefHat } from 'lucide-react';
import { UserRole } from '../constants/roles';
import { ROUTES } from '../constants/routes';
import { useActiveRestaurant } from '../hooks/useActiveRestaurant';
import { BrandMark } from '../components/common/BrandMark';

export interface KitchenLayoutProps {
  children: ReactNode;
  fullScreen?: boolean;
}

export function KitchenLayout({ children, fullScreen = false }: KitchenLayoutProps) {
  const { restaurant, membership } = useActiveRestaurant();
  const [clock, setClock] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const canAccessAdminPortal = membership?.role !== UserRole.KITCHEN;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {!fullScreen && (
        <header className="sticky top-0 z-30 h-16 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur-xs">
          <div className="h-full max-w-[1600px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              <BrandMark to={ROUTES.ADMIN_KITCHEN} tone="dark" />
              <span className="hidden sm:inline text-zinc-700" aria-hidden="true">
                /
              </span>
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <ChefHat className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="text-sm font-medium text-zinc-200 truncate">
                  {restaurant ? `${restaurant.name} · Kitchen Display` : 'Kitchen Display'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <time className="font-mono text-sm font-medium text-zinc-300 tabular-nums">
                {clock}
              </time>
              {canAccessAdminPortal && (
                <Link
                  to={ROUTES.ADMIN_ORDERS}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Admin Portal</span>
                </Link>
              )}
            </div>
          </div>
        </header>
      )}

      <main
        className={
          fullScreen
            ? 'flex-1 w-full px-4 sm:px-6 py-4'
            : 'flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 py-6'
        }
      >
        {children}
      </main>
    </div>
  );
}
