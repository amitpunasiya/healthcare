/**
 * Typed Vitlojas Design Tokens — Admin Portal
 */
export const colors = {
  primary: 'var(--color-primary)',
  primaryHover: 'var(--color-primary-hover)',
  primaryLight: 'var(--color-primary-light)',
  primaryBorder: 'var(--color-primary-border)',
  secondary: 'var(--color-secondary)',
  secondaryHover: 'var(--color-secondary-hover)',
  secondaryLight: 'var(--color-secondary-light)',
  sidebarBg: 'var(--color-sidebar-bg)',
  sidebarText: 'var(--color-sidebar-text)',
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
  xs: 'var(--text-xs)',
  sm: 'var(--text-sm)',
  base: 'var(--text-base)',
  lg: 'var(--text-lg)',
  xl: 'var(--text-xl)',
  '2xl': 'var(--text-2xl)',
} as const;

export const spacing = {
  1: 'var(--space-1)',
  2: 'var(--space-2)',
  3: 'var(--space-3)',
  4: 'var(--space-4)',
  6: 'var(--space-6)',
  8: 'var(--space-8)',
  12: 'var(--space-12)',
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

export const tokens = { colors, fontSize, spacing, radius, shadow, touchMin: 'var(--touch-min)' } as const;
