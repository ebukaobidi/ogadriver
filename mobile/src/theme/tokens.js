/**
 * Authoritative OgaDriver Design System Tokens (Phase 04).
 * Extracted directly from mobile/src/context/ThemeContext.js to preserve
 * existing OgaDriver brand identity across Light and Dark themes.
 */

export const BRAND_COLORS = {
  primary: '#008751',          // Authoritative OgaDriver Nigerian Emerald
  primaryDarkMode: '#10b981',  // Accessible emerald accent on dark surfaces
  primaryLightMode: '#059669', // Accessible emerald accent on light surfaces
  roadYellow: '#ffc107',       // Road sign caution accent
  trafficYellow: '#fbbf24',
  amber: '#f59e0b',
  success: '#10b981',
  warning: '#f59e0b',
  error: '#ef4444',
  disabled: '#94a3b8',
};

export const THEME_TOKENS = {
  light: {
    background: '#ffffff',
    surface: '#f8fafc',
    elevatedSurface: '#ffffff',
    textPrimary: '#0f172a',
    textSecondary: '#64748b',
    border: '#e2e8f0',
    divider: '#f1f5f9',
    primary: BRAND_COLORS.primary,
    primaryAction: '#047857',
    accent: BRAND_COLORS.primaryLightMode,
    roadSignBg: 'rgba(255, 193, 7, 0.12)',
    roadSignBorder: BRAND_COLORS.amber,
    mapOverlay: 'rgba(255, 255, 255, 0.94)',
    statusBar: 'dark',
  },
  dark: {
    background: '#090d16',
    surface: '#121927',
    elevatedSurface: '#1a2336',
    textPrimary: '#ffffff',
    textSecondary: '#94a3b8',
    border: '#1e293b',
    divider: '#1e293b',
    primary: BRAND_COLORS.primary,
    primaryAction: '#059669',
    accent: BRAND_COLORS.primaryDarkMode,
    roadSignBg: 'rgba(255, 193, 7, 0.15)',
    roadSignBorder: BRAND_COLORS.amber,
    mapOverlay: 'rgba(9, 13, 22, 0.92)',
    statusBar: 'light',
  },
};

export const TYPOGRAPHY = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  screenTitle: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  sectionTitle: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  supporting: { fontSize: 13, lineHeight: 19, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  button: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  financialAmount: { fontSize: 24, lineHeight: 30, fontWeight: '700', fontVariant: ['tabular-nums'] },
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  screenPadding: 16,
  cardPadding: 16,
  minTouchTarget: 48, // WCAG / Android 48dp minimum touch target
};

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 9999,
};

export const getThemeTokens = (isDark) => (isDark ? THEME_TOKENS.dark : THEME_TOKENS.light);
