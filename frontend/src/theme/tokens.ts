/**
 * Typed Vitlojas Design Tokens — Web Frontend
 * Mirrors ./styles/tokens.css so TS/JS components never hardcode colors, type sizes, or spacing.
 */
export const colors = {
  primary: 'var(--color-primary)',
  primaryHover: 'var(--color-primary-hover)',
  primaryLight: 'var(--color-primary-light)',
  primaryBorder: 'var(--color-primary-border)',
  accent: 'var(--color-accent)',
  accentHover: 'var(--color-accent-hover)',
  accentLight: 'var(--color-accent-light)',
  accentBorder: 'var(--color-accent-border)',
  secondary: 'var(--color-secondary)',
  secondaryHover: 'var(--color-secondary-hover)',
  secondaryLight: 'var(--color-secondary-light)',
  brandDark: 'var(--color-brand-dark)',
  brandObsidian: 'var(--color-brand-obsidian)',
  brandAccentOnDark: 'var(--color-brand-accent-on-dark)',

  bg: 'var(--color-bg)',
  surface: 'var(--color-surface)',
  surfaceSubtle: 'var(--color-surface-subtle)',
  text: 'var(--color-text)',
  textSecondary: 'var(--color-text-secondary)',
  textMuted: 'var(--color-text-muted)',
  textSubtle: 'var(--color-text-subtle)',
  textInverse: 'var(--color-text-inverse)',
  border: 'var(--color-border)',
  borderStrong: 'var(--color-border-strong)',

  success: 'var(--color-success)',
  successHover: 'var(--color-success-hover)',
  successText: 'var(--color-success-text)',
  successBg: 'var(--color-success-bg)',
  successBorder: 'var(--color-success-border)',

  warning: 'var(--color-warning)',
  warningHover: 'var(--color-warning-hover)',
  warningText: 'var(--color-warning-text)',
  warningBg: 'var(--color-warning-bg)',
  warningBorder: 'var(--color-warning-border)',

  danger: 'var(--color-danger)',
  dangerHover: 'var(--color-danger-hover)',
  dangerText: 'var(--color-danger-text)',
  dangerBg: 'var(--color-danger-bg)',
  dangerBorder: 'var(--color-danger-border)',

  info: 'var(--color-info)',
  infoText: 'var(--color-info-text)',
  infoBg: 'var(--color-info-bg)',
  infoBorder: 'var(--color-info-border)',
} as const;

export const fontSize = {
  xs: 'var(--text-xs)',   // 12px
  sm: 'var(--text-sm)',   // 14px
  base: 'var(--text-base)', // 16px
  lg: 'var(--text-lg)',   // 20px
  xl: 'var(--text-xl)',   // 24px
  '2xl': 'var(--text-2xl)', // 32px
} as const;

export const spacing = {
  1: 'var(--space-1)',  // 4px
  2: 'var(--space-2)',  // 8px
  3: 'var(--space-3)',  // 12px
  4: 'var(--space-4)',  // 16px
  6: 'var(--space-6)',  // 24px
  8: 'var(--space-8)',  // 32px
  12: 'var(--space-12)', // 48px
} as const;

export const radius = {
  xs: 'var(--radius-xs)',
  sm: 'var(--radius-sm)',
  md: 'var(--radius-md)',
  lg: 'var(--radius-lg)',
  full: 'var(--radius-full)',
} as const;

export const shadow = {
  xs: 'var(--shadow-xs)',
  sm: 'var(--shadow-sm)',
  md: 'var(--shadow-md)',
} as const;

export const tokens = {
  colors,
  fontSize,
  spacing,
  radius,
  shadow,
  touchMin: 'var(--touch-min)',
  containerMax: 'var(--container-max)',
} as const;
