import { Compass } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { BrandMark } from '../../components/common/BrandMark';
import { ButtonLink, EmptyState } from '../../components/ui';

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col">
      <header className="h-16 border-b border-zinc-200 bg-white">
        <div className="h-full max-w-5xl mx-auto px-4 sm:px-6 flex items-center">
          <BrandMark to={ROUTES.HOME} />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <EmptyState
            icon={<Compass className="h-5 w-5" />}
            title="Page not found"
            description="The link you followed does not match any active route on Tableline."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <ButtonLink to={ROUTES.HOME} variant="primary">
                  Go to home
                </ButtonLink>
                <ButtonLink to={ROUTES.ADMIN} variant="secondary">
                  Admin Portal
                </ButtonLink>
              </div>
            }
          />
        </div>
      </main>
    </div>
  );
}
