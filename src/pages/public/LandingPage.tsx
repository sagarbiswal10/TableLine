import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChefHat, QrCode, UtensilsCrossed } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { useAuth } from '../../hooks/useAuth';
import { BrandMark } from '../../components/common/BrandMark';
import { ButtonLink } from '../../components/ui';

const HERO_IMAGE_PATH = '/src/assets/images/hero_restaurant_dining_1796061460303.jpg';

const PORTALS = [
  {
    index: '01.',
    title: 'Customer Menu',
    description:
      'Guests scan a table QR code to browse dishes, customize items, and place dine-in orders with zero app downloads.',
    icon: QrCode,
  },
  {
    index: '02.',
    title: 'Restaurant Admin',
    description:
      'Manage menus, tables, staff permissions, and restaurant branding from a single multi-tenant workspace.',
    icon: BookOpen,
  },
  {
    index: '03.',
    title: 'Kitchen Display',
    description:
      'Route incoming table orders straight to the kitchen with preparation timers and live ready status updates.',
    icon: ChefHat,
  },
] as const;

export function LandingPage() {
  const { user, authLoading } = useAuth();
  const [imageError, setImageError] = useState(false);

  const primaryCtaTarget = user ? ROUTES.ADMIN : ROUTES.REGISTER;
  const primaryCtaLabel = user ? 'Open Dashboard' : 'Create Restaurant';

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 border-b border-zinc-200 bg-white/95 backdrop-blur-xs">
        <div className="h-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <BrandMark to={ROUTES.HOME} />

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600"
          >
            <a
              href="#portals"
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              Platform
            </a>
            <Link
              to={ROUTES.ADMIN}
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              Admin Portal
            </Link>
            <Link
              to={ROUTES.KITCHEN}
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              Kitchen Display
            </Link>
            {!user && (
              <Link
                to={ROUTES.LOGIN}
                className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
              >
                Login
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <ButtonLink
              to={primaryCtaTarget}
              variant="primary"
              size="sm"
              aria-disabled={authLoading}
            >
              {primaryCtaLabel}
            </ButtonLink>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Focused Hospitality Hero Split */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 sm:pt-16 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-emerald-800">
                Multi-restaurant hospitality platform
              </p>
              <h1 className="mt-3 text-4xl sm:text-5xl font-bold tracking-tight text-zinc-900 leading-[1.12] max-w-xl">
                Digital Menu &amp; Ordering for Restaurants
              </h1>
              <p className="mt-5 text-base sm:text-lg text-zinc-600 leading-relaxed max-w-xl">
                Launch a fast QR table menu, connect dine-in orders straight to your kitchen, and
                run multi-location restaurant operations from one workspace.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <ButtonLink
                  to={primaryCtaTarget}
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  {primaryCtaLabel}
                </ButtonLink>
                {!user && (
                  <ButtonLink to={ROUTES.LOGIN} variant="secondary" size="lg">
                    Login
                  </ButtonLink>
                )}
              </div>

              <div className="mt-8 pt-6 border-t border-zinc-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-500">
                <span>Public QR menus</span>
                <span aria-hidden="true">·</span>
                <span>Multi-restaurant ready</span>
                <span aria-hidden="true">·</span>
                <span>Role-based staff access</span>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100 min-h-[280px] sm:min-h-[360px] lg:h-full">
                {!imageError ? (
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="Sunlit modern restaurant oak table with stoneware cup and linen napkin"
                    referrerPolicy="no-referrer"
                    onError={() => setImageError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center p-8 text-zinc-500 bg-gradient-to-br from-zinc-100 to-zinc-200">
                    <UtensilsCrossed className="h-10 w-10 mb-3 text-emerald-700" aria-hidden="true" />
                    <span className="text-sm font-medium text-zinc-700">
                      Tableline Hospitality Workspace
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Clean 3-Portal Architecture Overview */}
        <section id="portals" className="border-t border-zinc-200 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-[-0.015em] text-zinc-900">
                Three connected portals built on one foundation
              </h2>
              <p className="mt-2 text-sm sm:text-base text-zinc-600 leading-relaxed">
                Designed from day one for clean tenant isolation between customer storefronts,
                restaurant administration, and live kitchen operations.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
              {PORTALS.map((portal) => {
                const Icon = portal.icon;
                return (
                  <div key={portal.title} className="pt-6 border-t border-zinc-200">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-medium text-zinc-400">
                        {portal.index}
                      </span>
                      <Icon className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-zinc-900">{portal.title}</h3>
                    <p className="mt-2 text-sm text-zinc-600 leading-relaxed">
                      {portal.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 bg-zinc-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <span>© {new Date().getFullYear()} Tableline</span>
          <div className="flex items-center gap-5">
            <Link to={ROUTES.LOGIN} className="hover:text-zinc-900 transition-colors">
              Login
            </Link>
            <Link to={ROUTES.REGISTER} className="hover:text-zinc-900 transition-colors">
              Create Restaurant
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
