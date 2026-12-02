import type { CSSProperties } from 'react';
import type { RestaurantTheme, ThemeFontFamily } from '../types/models';
import {
  buildThemeCssVariables,
  CURATED_FONTS,
  DEFAULT_THEME,
  getFontDefinition,
  getPresetById,
  sanitizeTheme,
  THEME_PRESETS,
} from '../utils/themeUtils';

export {
  CURATED_FONTS,
  DEFAULT_THEME,
  THEME_PRESETS,
  buildThemeCssVariables,
  getFontDefinition,
  getPresetById,
  sanitizeTheme,
};

const loadedFonts = new Set<string>();

/**
 * Lazily injects a Google Fonts stylesheet for the active customer menu font family.
 * Idempotent and safe to invoke multiple times or in non-DOM test environments.
 */
export function loadGoogleFont(fontFamily: ThemeFontFamily): void {
  if (typeof document === 'undefined') return;
  const def = getFontDefinition(fontFamily);
  if (loadedFonts.has(def.family)) return;

  const linkId = `tableline-font-${def.family.toLowerCase().replace(/\s+/g, '-')}`;
  if (document.getElementById(linkId)) {
    loadedFonts.add(def.family);
    return;
  }

  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${def.googleQuery}&display=swap`;
  document.head.appendChild(link);
  loadedFonts.add(def.family);
}

/**
 * Converts a sanitized restaurant theme into a React CSSProperties object with custom variables.
 */
export function getThemeStyleObject(theme?: Partial<RestaurantTheme> | null): CSSProperties {
  return buildThemeCssVariables(theme) as CSSProperties;
}
