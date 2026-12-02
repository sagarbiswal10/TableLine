import { useEffect, useMemo } from 'react';
import type { CSSProperties } from 'react';
import type { RestaurantTheme } from '../types/models';
import { getThemeStyleObject, loadGoogleFont, sanitizeTheme } from '../services/themeService';
import {
  getButtonRadiusClass,
  getCardStyleClass,
  getFontDefinition,
  isDarkColor,
} from '../utils/themeUtils';

export interface ResolvedThemeState {
  theme: RestaurantTheme;
  style: CSSProperties;
  isDark: boolean;
  buttonRadiusClass: string;
  cardStyleClass: string;
  fontLabel: string;
}

/**
 * Resolves a restaurant's saved or preview theme into sanitized CSS custom properties,
 * dynamically loads the configured Google Font, and exposes layout helper classes.
 */
export function useTheme(rawTheme?: Partial<RestaurantTheme> | null): ResolvedThemeState {
  const theme = useMemo(() => sanitizeTheme(rawTheme), [rawTheme]);

  useEffect(() => {
    loadGoogleFont(theme.fontFamily);
  }, [theme.fontFamily]);

  const style = useMemo(() => getThemeStyleObject(theme), [theme]);
  const isDark = useMemo(() => isDarkColor(theme.backgroundColor), [theme.backgroundColor]);
  const buttonRadiusClass = useMemo(
    () => getButtonRadiusClass(theme.buttonStyle),
    [theme.buttonStyle]
  );
  const cardStyleClass = useMemo(() => getCardStyleClass(theme.cardStyle), [theme.cardStyle]);
  const fontLabel = useMemo(
    () => getFontDefinition(theme.fontFamily).pairingLabel,
    [theme.fontFamily]
  );

  return {
    theme,
    style,
    isDark,
    buttonRadiusClass,
    cardStyleClass,
    fontLabel,
  };
}
