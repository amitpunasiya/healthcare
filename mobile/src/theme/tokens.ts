import { Platform } from 'react-native';

/**
 * Unified Vitlojas Design System Tokens — Expo Mobile App
 * WCAG AA contrast >= 4.5:1, single font family, spacing 4/8/12/16/24/32/48,
 * type scale 12/14/16/20/24/32 with >= 16px body & inputs.
 */
export const Palette = {
  // Brand & Interactive
  primary: '#0369a1',
  primaryHover: '#075985',
  primaryLight: '#e0f2fe',
  primaryBorder: '#7dd3fc',

  secondary: '#0f766e',
  secondaryHover: '#115e59',
  secondaryLight: '#ccfbf1',

  brandObsidian: '#0b0f17',
  brandDark: '#0f172a',
  brandNeon: '#ccff00',
  brandNeonDark: '#99cc00',
  brandWhite: '#ffffff',

  // Neutrals
  bg: '#f8fafc',
  surface: '#ffffff',
  surfaceSubtle: '#f1f5f9',
  text: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#475569',
  textSubtle: '#64748b',
  textInverse: '#ffffff',
  border: '#e2e8f0',
  borderStrong: '#cbd5e1',

  // Status Semantics (WCAG AA pairs)
  success: '#15803d',
  successText: '#166534',
  successBg: '#dcfce7',
  successBorder: '#86efac',

  warning: '#b45309',
  warningText: '#92400e',
  warningBg: '#fef3c7',
  warningBorder: '#fcd34d',

  danger: '#b91c1c',
  dangerText: '#991b1b',
  dangerBg: '#fee2e2',
  dangerBorder: '#fca5a5',

  info: '#0369a1',
  infoText: '#075985',
  infoBg: '#e0f2fe',
  infoBorder: '#7dd3fc',
} as const;

export const FontFamily = Platform.select({
  ios: 'System',
  android: 'Roboto',
  default: 'System',
});

/** Type scale restricted to 12 / 14 / 16 / 20 / 24 / 32 */
export const FontSize = {
  xs: 12,
  sm: 14,
  base: 16, // Minimum mobile body and input size
  lg: 20,
  xl: 24,
  '2xl': 32,
} as const;

/** Spacing scale restricted to 4 / 8 / 12 / 16 / 24 / 32 / 48 */
export const Spacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  6: 24,
  8: 32,
  12: 48,
} as const;

export const Radius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  full: 9999,
} as const;

export const Shadow = {
  none: {},
  xs: {
    shadowColor: Palette.brandDark,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: Palette.brandDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
} as const;

export const TouchTarget = {
  minHeight: 44,
  minWidth: 44,
} as const;
