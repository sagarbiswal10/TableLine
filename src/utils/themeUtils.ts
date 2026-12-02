import type {
  ButtonStyle,
  ItemCardStyle,
  MenuLayoutOption,
  RestaurantTheme,
  SocialLinks,
  ThemeFontFamily,
  ThemePresetId,
} from '../types/models';

export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const DEFAULT_THEME: RestaurantTheme = {
  preset: 'classic',
  primaryColor: '#1C1917',
  secondaryColor: '#57534E',
  accentColor: '#9A3412',
  backgroundColor: '#FAFAF9',
  textColor: '#1C1917',
  fontFamily: 'Inter',
  cardStyle: 'rounded',
  buttonStyle: 'rounded',
  menuLayout: 'CARD',
};

export const EMPTY_SOCIAL_LINKS: SocialLinks = {
  instagram: '',
  facebook: '',
  website: '',
  whatsapp: '',
};

export interface ThemePresetDefinition {
  id: Exclude<ThemePresetId, 'custom'>;
  name: string;
  tagline: string;
  theme: RestaurantTheme;
}

export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  {
    id: 'classic',
    name: 'Classic',
    tagline: 'Warm stone canvas with editorial espresso tones',
    theme: {
      preset: 'classic',
      primaryColor: '#1C1917',
      secondaryColor: '#57534E',
      accentColor: '#9A3412',
      backgroundColor: '#FAFAF9',
      textColor: '#1C1917',
      fontFamily: 'Playfair Display',
      cardStyle: 'rounded',
      buttonStyle: 'rounded',
      menuLayout: 'CLASSIC',
    },
  },
  {
    id: 'modern',
    name: 'Modern',
    tagline: 'Crisp white storefront with botanical emerald accents',
    theme: {
      preset: 'modern',
      primaryColor: '#064E3B',
      secondaryColor: '#475569',
      accentColor: '#059669',
      backgroundColor: '#FFFFFF',
      textColor: '#0F172A',
      fontFamily: 'Inter',
      cardStyle: 'elevated',
      buttonStyle: 'pill',
      menuLayout: 'CARD',
    },
  },
  {
    id: 'luxury',
    name: 'Luxury',
    tagline: 'Refined champagne ivory with antique gold highlights',
    theme: {
      preset: 'luxury',
      primaryColor: '#1A1614',
      secondaryColor: '#6B5E53',
      accentColor: '#A16207',
      backgroundColor: '#FBF9F5',
      textColor: '#1A1614',
      fontFamily: 'Playfair Display',
      cardStyle: 'minimal',
      buttonStyle: 'square',
      menuLayout: 'LARGE_IMAGE',
    },
  },
  {
    id: 'minimal',
    name: 'Minimal',
    tagline: 'High-contrast monochrome built for rapid scanning',
    theme: {
      preset: 'minimal',
      primaryColor: '#111827',
      secondaryColor: '#6B7280',
      accentColor: '#111827',
      backgroundColor: '#FFFFFF',
      textColor: '#111827',
      fontFamily: 'Inter',
      cardStyle: 'minimal',
      buttonStyle: 'square',
      menuLayout: 'COMPACT',
    },
  },
  {
    id: 'cafe',
    name: 'Cafe',
    tagline: 'Sunlit cream paper paired with roasted terracotta',
    theme: {
      preset: 'cafe',
      primaryColor: '#7C2D12',
      secondaryColor: '#78716C',
      accentColor: '#C2410C',
      backgroundColor: '#FFFBEB',
      textColor: '#292524',
      fontFamily: 'Poppins',
      cardStyle: 'rounded',
      buttonStyle: 'pill',
      menuLayout: 'CARD',
    },
  },
  {
    id: 'dark',
    name: 'Dark',
    tagline: 'Candlelit charcoal lounge with warm amber focus',
    theme: {
      preset: 'dark',
      primaryColor: '#F59E0B',
      secondaryColor: '#A1A1AA',
      accentColor: '#D97706',
      backgroundColor: '#0F1115',
      textColor: '#F4F4F5',
      fontFamily: 'Montserrat',
      cardStyle: 'elevated',
      buttonStyle: 'rounded',
      menuLayout: 'CARD',
    },
  },
] as const;

export interface CuratedFontDefinition {
  family: ThemeFontFamily;
  label: string;
  pairingLabel: string;
  description: string;
  headingStack: string;
  bodyStack: string;
  googleQuery: string;
}

export const CURATED_FONTS: readonly CuratedFontDefinition[] = [
  {
    family: 'Inter',
    label: 'Inter',
    pairingLabel: 'Inter · Clean Modern',
    description: 'Neutral geometric sans-serif with crisp numerals for everyday dining.',
    headingStack: "'Inter', system-ui, -apple-system, sans-serif",
    bodyStack: "'Inter', system-ui, -apple-system, sans-serif",
    googleQuery: 'Inter:wght@400;500;600;700',
  },
  {
    family: 'Playfair Display',
    label: 'Playfair Display',
    pairingLabel: 'Playfair Display + Inter · Elegant Pairing',
    description: 'High-contrast editorial serif headlines paired with Inter body copy.',
    headingStack: "'Playfair Display', Georgia, serif",
    bodyStack: "'Inter', system-ui, -apple-system, sans-serif",
    googleQuery: 'Playfair+Display:wght@500;600;700&family=Inter:wght@400;500;600',
  },
  {
    family: 'Poppins',
    label: 'Poppins',
    pairingLabel: 'Poppins · Friendly Cafe',
    description: 'Warm geometric letterforms suited for cafes, bakeries, and casual spots.',
    headingStack: "'Poppins', system-ui, -apple-system, sans-serif",
    bodyStack: "'Poppins', system-ui, -apple-system, sans-serif",
    googleQuery: 'Poppins:wght@400;500;600;700',
  },
  {
    family: 'Montserrat',
    label: 'Montserrat',
    pairingLabel: 'Montserrat · Bold Contemporary',
    description: 'Structured urban sans-serif with confident display presence.',
    headingStack: "'Montserrat', system-ui, -apple-system, sans-serif",
    bodyStack: "'Montserrat', system-ui, -apple-system, sans-serif",
    googleQuery: 'Montserrat:wght@400;500;600;700',
  },
  {
    family: 'Roboto',
    label: 'Roboto',
    pairingLabel: 'Roboto · High Legibility',
    description: 'Balanced utilitarian type optimized for dense, multi-category menus.',
    headingStack: "'Roboto', system-ui, -apple-system, sans-serif",
    bodyStack: "'Roboto', system-ui, -apple-system, sans-serif",
    googleQuery: 'Roboto:wght@400;500;700',
  },
] as const;

const ALLOWED_PRESETS: readonly ThemePresetId[] = [
  'classic',
  'modern',
  'luxury',
  'minimal',
  'cafe',
  'dark',
  'custom',
];

const ALLOWED_FONTS: readonly ThemeFontFamily[] = CURATED_FONTS.map((f) => f.family);

const ALLOWED_CARD_STYLES: readonly ItemCardStyle[] = ['minimal', 'rounded', 'elevated'];

const ALLOWED_BUTTON_STYLES: readonly ButtonStyle[] = ['rounded', 'pill', 'square'];

const ALLOWED_MENU_LAYOUTS: readonly MenuLayoutOption[] = [
  'CLASSIC',
  'COMPACT',
  'CARD',
  'LARGE_IMAGE',
];

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_REGEX.test(value.trim());
}

/**
 * Normalizes a hex string typed by an admin (e.g. "064e3b" or "#abc") into uppercase "#RRGGBB" when valid.
 */
export function normalizeHexInput(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  if (/^[0-9A-Fa-f]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  return null;
}

export function sanitizeTheme(raw?: Partial<RestaurantTheme> | null): RestaurantTheme {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_THEME };
  }

  const preset =
    typeof raw.preset === 'string' && ALLOWED_PRESETS.includes(raw.preset as ThemePresetId)
      ? (raw.preset as ThemePresetId)
      : DEFAULT_THEME.preset;

  const fontFamily =
    typeof raw.fontFamily === 'string' && ALLOWED_FONTS.includes(raw.fontFamily as ThemeFontFamily)
      ? (raw.fontFamily as ThemeFontFamily)
      : DEFAULT_THEME.fontFamily;

  const cardStyle =
    typeof raw.cardStyle === 'string' &&
    ALLOWED_CARD_STYLES.includes(raw.cardStyle as ItemCardStyle)
      ? (raw.cardStyle as ItemCardStyle)
      : DEFAULT_THEME.cardStyle;

  const buttonStyle =
    typeof raw.buttonStyle === 'string' &&
    ALLOWED_BUTTON_STYLES.includes(raw.buttonStyle as ButtonStyle)
      ? (raw.buttonStyle as ButtonStyle)
      : DEFAULT_THEME.buttonStyle;

  const menuLayout =
    typeof raw.menuLayout === 'string' &&
    ALLOWED_MENU_LAYOUTS.includes(raw.menuLayout as MenuLayoutOption)
      ? (raw.menuLayout as MenuLayoutOption)
      : DEFAULT_THEME.menuLayout;

  return {
    preset,
    primaryColor: isValidHexColor(raw.primaryColor)
      ? raw.primaryColor.trim().toUpperCase()
      : DEFAULT_THEME.primaryColor,
    secondaryColor: isValidHexColor(raw.secondaryColor)
      ? raw.secondaryColor.trim().toUpperCase()
      : DEFAULT_THEME.secondaryColor,
    accentColor: isValidHexColor(raw.accentColor)
      ? raw.accentColor.trim().toUpperCase()
      : DEFAULT_THEME.accentColor,
    backgroundColor: isValidHexColor(raw.backgroundColor)
      ? raw.backgroundColor.trim().toUpperCase()
      : DEFAULT_THEME.backgroundColor,
    textColor: isValidHexColor(raw.textColor)
      ? raw.textColor.trim().toUpperCase()
      : DEFAULT_THEME.textColor,
    fontFamily,
    cardStyle,
    buttonStyle,
    menuLayout,
  };
}

export function getPresetById(id: ThemePresetId): ThemePresetDefinition | undefined {
  return THEME_PRESETS.find((p) => p.id === id);
}

export function getFontDefinition(family: ThemeFontFamily): CuratedFontDefinition {
  return CURATED_FONTS.find((f) => f.family === family) ?? CURATED_FONTS[0];
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const safe = isValidHexColor(hex) ? hex : '#000000';
  const clean = safe.slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHexColors(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

/**
 * Relative luminance per WCAG 2.1 specification.
 */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const brightest = Math.max(lumA, lumB);
  const darkest = Math.min(lumA, lumB);
  return (brightest + 0.05) / (darkest + 0.05);
}

export function isDarkColor(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.32;
}

export function getReadableTextColor(backgroundHex: string): '#FFFFFF' | '#111827' {
  const whiteContrast = getContrastRatio(backgroundHex, '#FFFFFF');
  const darkContrast = getContrastRatio(backgroundHex, '#111827');
  return whiteContrast >= darkContrast ? '#FFFFFF' : '#111827';
}

export type ThemeCssVariables = Record<string, string>;

/**
 * Generates sanitized CSS custom properties for scoped customer menu theming.
 * Automatically derives balanced surface, muted, border, and contrast tokens for both light and dark themes.
 */
export function buildThemeCssVariables(
  rawTheme?: Partial<RestaurantTheme> | null
): ThemeCssVariables {
  const theme = sanitizeTheme(rawTheme);
  const font = getFontDefinition(theme.fontFamily);
  const darkBg = isDarkColor(theme.backgroundColor);

  const surfaceColor = darkBg
    ? mixHexColors(theme.backgroundColor, '#FFFFFF', 0.06)
    : theme.backgroundColor === '#FFFFFF'
      ? '#FFFFFF'
      : mixHexColors(theme.backgroundColor, '#FFFFFF', 0.72);

  const surfaceMutedColor = darkBg
    ? mixHexColors(theme.backgroundColor, '#FFFFFF', 0.11)
    : mixHexColors(theme.backgroundColor, theme.textColor, 0.05);

  const borderColor = darkBg
    ? mixHexColors(theme.backgroundColor, '#FFFFFF', 0.15)
    : mixHexColors(theme.backgroundColor, theme.textColor, 0.12);

  const mutedTextColor = mixHexColors(theme.textColor, theme.backgroundColor, 0.38);

  const primaryContrast = getReadableTextColor(theme.primaryColor);
  const accentContrast = getReadableTextColor(theme.accentColor);

  return {
    '--primary-color': theme.primaryColor,
    '--secondary-color': theme.secondaryColor,
    '--accent-color': theme.accentColor,
    '--background-color': theme.backgroundColor,
    '--text-color': theme.textColor,
    '--surface-color': surfaceColor,
    '--surface-muted-color': surfaceMutedColor,
    '--border-color': borderColor,
    '--muted-text-color': mutedTextColor,
    '--primary-contrast-color': primaryContrast,
    '--accent-contrast-color': accentContrast,
    '--menu-heading-font': font.headingStack,
    '--menu-body-font': font.bodyStack,
  };
}

/**
 * Validates and cleans a social link string. Blocks javascript:/data: protocols.
 */
export function sanitizeSocialLinkValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return '';
  }
  return trimmed;
}

export function sanitizeSocialLinks(raw?: Partial<SocialLinks> | null): SocialLinks {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_SOCIAL_LINKS };
  }
  return {
    instagram: sanitizeSocialLinkValue(raw.instagram),
    facebook: sanitizeSocialLinkValue(raw.facebook),
    website: sanitizeSocialLinkValue(raw.website),
    whatsapp: sanitizeSocialLinkValue(raw.whatsapp),
  };
}

/**
 * Formats a stored social link value into a safe external href (returns null if empty or unsafe).
 */
export function formatSocialHref(
  platform: keyof SocialLinks,
  rawValue: string
): string | null {
  const cleaned = sanitizeSocialLinkValue(rawValue);
  if (!cleaned) return null;

  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  if (platform === 'whatsapp') {
    const digits = cleaned.replace(/[^\d]/g, '');
    if (digits.length >= 7 && digits.length <= 15) {
      return `https://wa.me/${digits}`;
    }
    return null;
  }

  if (platform === 'instagram') {
    const handle = cleaned.replace(/^@/, '').replace(/^instagram\.com\//i, '');
    if (/^[a-zA-Z0-9._]{1,60}$/.test(handle)) {
      return `https://instagram.com/${handle}`;
    }
    return null;
  }

  if (platform === 'facebook') {
    const handle = cleaned.replace(/^@/, '').replace(/^facebook\.com\//i, '');
    if (/^[a-zA-Z0-9._/-]{1,80}$/.test(handle)) {
      return `https://facebook.com/${handle}`;
    }
    return null;
  }

  // Website domain without protocol
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(cleaned)) {
    return `https://${cleaned}`;
  }

  return null;
}

export function getButtonRadiusClass(buttonStyle: ButtonStyle): string {
  switch (buttonStyle) {
    case 'pill':
      return 'rounded-full';
    case 'square':
      return 'rounded-none';
    case 'rounded':
    default:
      return 'rounded-xl';
  }
}

export function getCardStyleClass(cardStyle: ItemCardStyle): string {
  switch (cardStyle) {
    case 'minimal':
      return 'rounded-none border-b';
    case 'elevated':
      return 'rounded-2xl border shadow-sm hover:shadow-md transition-shadow';
    case 'rounded':
    default:
      return 'rounded-2xl border';
  }
}
