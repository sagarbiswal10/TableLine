import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildThemeCssVariables,
  DEFAULT_THEME,
  formatSocialHref,
  getContrastRatio,
  getReadableTextColor,
  isDarkColor,
  isValidHexColor,
  normalizeHexInput,
  sanitizeSocialLinks,
  sanitizeTheme,
  THEME_PRESETS,
} from './themeUtils';

describe('themeUtils', () => {
  it('validates and normalizes hex color codes strictly', () => {
    assert.equal(isValidHexColor('#064E3B'), true);
    assert.equal(isValidHexColor('#fff'), false);
    assert.equal(isValidHexColor('red; background:url(x)'), false);
    assert.equal(normalizeHexInput('064e3b'), '#064E3B');
    assert.equal(normalizeHexInput('#abc'), '#AABBCC');
    assert.equal(normalizeHexInput('not-a-color'), null);
  });

  it('sanitizes invalid or malicious theme objects safely back to defaults', () => {
    const clean = sanitizeTheme({
      primaryColor: 'red; } body { display: none; }',
      backgroundColor: '#123456',
      fontFamily: 'Comic Sans' as never,
      menuLayout: 'INVALID' as never,
      cardStyle: 'glass' as never,
      buttonStyle: 'oval' as never,
      preset: 'hacked' as never,
    });

    assert.equal(clean.primaryColor, DEFAULT_THEME.primaryColor);
    assert.equal(clean.backgroundColor, '#123456');
    assert.equal(clean.fontFamily, DEFAULT_THEME.fontFamily);
    assert.equal(clean.menuLayout, DEFAULT_THEME.menuLayout);
    assert.equal(clean.cardStyle, DEFAULT_THEME.cardStyle);
    assert.equal(clean.buttonStyle, DEFAULT_THEME.buttonStyle);
    assert.equal(clean.preset, DEFAULT_THEME.preset);
  });

  it('ensures every curated preset has readable WCAG text contrast on its canvas', () => {
    assert.equal(THEME_PRESETS.length, 6);
    for (const preset of THEME_PRESETS) {
      const ratio = getContrastRatio(preset.theme.textColor, preset.theme.backgroundColor);
      assert.ok(
        ratio >= 7,
        `Preset ${preset.id} text/background contrast (${ratio.toFixed(2)}) should be >= 7`
      );
    }
  });

  it('computes readable contrast colors and CSS custom properties for light and dark themes', () => {
    assert.equal(isDarkColor('#0F1115'), true);
    assert.equal(isDarkColor('#FFFFFF'), false);
    assert.equal(getReadableTextColor('#064E3B'), '#FFFFFF');
    assert.equal(getReadableTextColor('#F59E0B'), '#111827');

    const vars = buildThemeCssVariables({
      primaryColor: '#064E3B',
      backgroundColor: '#0F1115',
      textColor: '#F4F4F5',
      fontFamily: 'Playfair Display',
    });

    assert.equal(vars['--primary-color'], '#064E3B');
    assert.equal(vars['--primary-contrast-color'], '#FFFFFF');
    assert.match(vars['--menu-heading-font'], /Playfair Display/);
    assert.match(vars['--menu-body-font'], /Inter/);
    assert.ok(isValidHexColor(vars['--surface-color']));
    assert.ok(isValidHexColor(vars['--border-color']));
  });

  it('sanitizes social links and rejects unsafe protocols', () => {
    const links = sanitizeSocialLinks({
      instagram: '@bistroluna',
      facebook: 'javascript:alert(1)',
      website: 'bistroluna.com',
      whatsapp: '+91 98765 43210',
    });

    assert.equal(links.facebook, '');
    assert.equal(formatSocialHref('instagram', links.instagram), 'https://instagram.com/bistroluna');
    assert.equal(formatSocialHref('facebook', links.facebook), null);
    assert.equal(formatSocialHref('website', links.website), 'https://bistroluna.com');
    assert.equal(formatSocialHref('whatsapp', links.whatsapp), 'https://wa.me/919876543210');
    assert.equal(formatSocialHref('website', 'data:text/html,<script>'), null);
  });
});
