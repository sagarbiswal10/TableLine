import type { PublicRestaurant } from '../types/models';
import { resolvePublicBaseUrl } from './tableUtils';

export const DEFAULT_SITE_TITLE = 'Tableline — Digital Menu & Ordering for Restaurants';
export const DEFAULT_SITE_DESCRIPTION =
  'Multi-tenant digital restaurant menu, QR table ordering, admin operations, and kitchen display platform.';

const PRIVATE_ROUTE_PREFIXES = [
  '/admin',
  '/kitchen',
  '/login',
  '/register',
  '/onboarding',
  '/cart',
  '/checkout',
  '/order/',
];

export function isPrivateOrOperationalRoute(pathname: string): boolean {
  const normalized = (pathname || '/').toLowerCase();
  return PRIVATE_ROUTE_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(prefix)
  );
}

export function buildCanonicalUrl(pathname: string, baseUrlOverride?: string): string {
  const envUrl =
    baseUrlOverride !== undefined
      ? baseUrlOverride
      : typeof import.meta !== 'undefined'
        ? (import.meta.env?.VITE_APP_URL as string | undefined)
        : undefined;
  const browserOrigin =
    baseUrlOverride !== undefined
      ? ''
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  const base = resolvePublicBaseUrl(envUrl, browserOrigin).baseUrl.replace(/\/+$/, '');
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}

export interface RestaurantSeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: 'index, follow' | 'noindex, nofollow';
  ogImage: string;
  jsonLd: Record<string, unknown>;
}

/**
 * Builds public SEO metadata and zero-PII Restaurant Schema.org JSON-LD.
 * Explicitly excludes private restaurant phone, email, street address, and customer data.
 */
export function buildPublicMenuSeoMetadata(
  restaurant: Pick<
    PublicRestaurant,
    'name' | 'slug' | 'tagline' | 'description' | 'logoUrl' | 'coverImageUrl' | 'city' | 'state' | 'country'
  >,
  baseUrlOverride?: string
): RestaurantSeoMetadata {
  const canonicalUrl = buildCanonicalUrl(`/menu/${restaurant.slug}`, baseUrlOverride);
  const title = `${restaurant.name} — Digital Menu | Tableline`;
  const rawDesc =
    (restaurant.tagline || '').trim() ||
    (restaurant.description || '').trim() ||
    `Explore the live digital menu for ${restaurant.name}${
      restaurant.city ? ` in ${restaurant.city}` : ''
    } and order directly from your table.`;
  const description = rawDesc.slice(0, 160);
  const ogImage = (restaurant.coverImageUrl || restaurant.logoUrl || '').trim();

  const address: Record<string, string> = {
    '@type': 'PostalAddress',
  };
  if (restaurant.city?.trim()) address.addressLocality = restaurant.city.trim();
  if (restaurant.state?.trim()) address.addressRegion = restaurant.state.trim();
  if (restaurant.country?.trim()) address.addressCountry = restaurant.country.trim();

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: restaurant.name,
    description,
    url: canonicalUrl,
    hasMenu: canonicalUrl,
    ...(ogImage ? { image: ogImage } : {}),
    ...(Object.keys(address).length > 1 ? { address } : {}),
  };

  return {
    title,
    description,
    canonicalUrl,
    robots: 'index, follow',
    ogImage,
    jsonLd,
  };
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

const DYNAMIC_JSON_LD_ID = 'tableline-dynamic-jsonld';

export function setDynamicJsonLd(data: Record<string, unknown> | null): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(DYNAMIC_JSON_LD_ID);
  if (!data) {
    existing?.remove();
    return;
  }
  const script = (existing as HTMLScriptElement | null) || document.createElement('script');
  script.id = DYNAMIC_JSON_LD_ID;
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(data);
  if (!existing) {
    document.head.appendChild(script);
  }
}

export function applyRouteSeoDefaults(pathname: string): void {
  if (typeof document === 'undefined') return;
  const isPrivate = isPrivateOrOperationalRoute(pathname);
  upsertMetaTag('name', 'robots', isPrivate ? 'noindex, nofollow' : 'index, follow');

  if (!pathname.startsWith('/menu/')) {
    document.title = DEFAULT_SITE_TITLE;
    upsertMetaTag('name', 'description', DEFAULT_SITE_DESCRIPTION);
    upsertMetaTag('property', 'og:title', DEFAULT_SITE_TITLE);
    upsertMetaTag('property', 'og:description', DEFAULT_SITE_DESCRIPTION);
    upsertMetaTag('name', 'twitter:title', DEFAULT_SITE_TITLE);
    upsertMetaTag('name', 'twitter:description', DEFAULT_SITE_DESCRIPTION);
    upsertCanonicalLink(buildCanonicalUrl(pathname));
    setDynamicJsonLd(null);
  }
}

export function applyPublicMenuSeo(meta: RestaurantSeoMetadata): void {
  if (typeof document === 'undefined') return;
  document.title = meta.title;
  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('name', 'robots', meta.robots);
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:url', meta.canonicalUrl);
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);
  if (meta.ogImage) {
    upsertMetaTag('property', 'og:image', meta.ogImage);
    upsertMetaTag('name', 'twitter:image', meta.ogImage);
  }
  upsertCanonicalLink(meta.canonicalUrl);
  setDynamicJsonLd(meta.jsonLd);
}
