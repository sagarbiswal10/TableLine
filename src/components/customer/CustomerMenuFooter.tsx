import { Globe, Instagram, MessageCircle, Share2 } from 'lucide-react';
import type { SocialLinks } from '../../types/models';
import { formatSocialHref } from '../../utils/themeUtils';

export interface CustomerMenuFooterProps {
  restaurantName: string;
  city?: string;
  state?: string;
  country?: string;
  socialLinks?: SocialLinks;
}

export function CustomerMenuFooter({
  restaurantName,
  city,
  state,
  country,
  socialLinks,
}: CustomerMenuFooterProps) {
  const locationLine = [city, state, country].filter(Boolean).join(', ');

  const configuredLinks = [
    {
      key: 'instagram' as const,
      label: 'Instagram',
      href: socialLinks ? formatSocialHref('instagram', socialLinks.instagram) : null,
      icon: Instagram,
    },
    {
      key: 'facebook' as const,
      label: 'Facebook',
      href: socialLinks ? formatSocialHref('facebook', socialLinks.facebook) : null,
      icon: Share2,
    },
    {
      key: 'website' as const,
      label: 'Website',
      href: socialLinks ? formatSocialHref('website', socialLinks.website) : null,
      icon: Globe,
    },
    {
      key: 'whatsapp' as const,
      label: 'WhatsApp',
      href: socialLinks ? formatSocialHref('whatsapp', socialLinks.whatsapp) : null,
      icon: MessageCircle,
    },
  ].filter((item): item is typeof item & { href: string } => Boolean(item.href));

  return (
    <footer
      className="mt-12 border-t"
      style={{
        backgroundColor: 'var(--surface-color)',
        borderColor: 'var(--border-color)',
      }}
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p
            className="text-sm font-semibold"
            style={{
              color: 'var(--text-color)',
              fontFamily: 'var(--menu-heading-font)',
            }}
          >
            {restaurantName}
          </p>
          {locationLine && (
            <p className="text-xs" style={{ color: 'var(--muted-text-color)' }}>
              {locationLine}
            </p>
          )}
        </div>

        {configuredLinks.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            {configuredLinks.map((link) => {
              const Icon = link.icon;
              return (
                <a
                  key={link.key}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${restaurantName} on ${link.label}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-80"
                  style={{
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-color)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{link.label}</span>
                </a>
              );
            })}
          </div>
        )}
      </div>
    </footer>
  );
}
