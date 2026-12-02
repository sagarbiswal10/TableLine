import { Link } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';

export interface BrandMarkProps {
  to?: string;
  tone?: 'light' | 'dark';
}

export function BrandMark({ to = ROUTES.HOME, tone = 'light' }: BrandMarkProps) {
  const textColor = tone === 'dark' ? 'text-white' : 'text-zinc-900';
  const markBg = tone === 'dark' ? 'bg-emerald-600 text-white' : 'bg-emerald-700 text-white';

  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-2.5 font-semibold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 rounded-md ${textColor}`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-lg ${markBg} shrink-0`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M4 6h16M4 12h10M4 18h16" strokeLinecap="round" />
        </svg>
      </span>
      <span className="text-lg font-bold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
        Tableline
      </span>
    </Link>
  );
}
