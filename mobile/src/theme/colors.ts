import { Palette } from './tokens';

export const Colors: Record<
  | 'brandObsidian'
  | 'brandNeon'
  | 'brandWhite'
  | 'brandNeonDark'
  | 'primary'
  | 'primaryHover'
  | 'primaryLight'
  | 'primaryDark'
  | 'secondary'
  | 'secondaryLight'
  | 'accent'
  | 'background'
  | 'surface'
  | 'surfaceSubtle'
  | 'text'
  | 'textMain'
  | 'textSecondary'
  | 'textMuted'
  | 'textLight'
  | 'border'
  | 'borderStrong'
  | 'borderLight'
  | 'cardBg'
  | 'success'
  | 'successLight'
  | 'warning'
  | 'warningLight'
  | 'danger'
  | 'dangerLight'
  | 'info'
  | 'infoLight'
  | 'shadow',
  string
> = {
  // Vitlojas Brand Identity Palette
  brandObsidian: Palette.brandObsidian,
  brandNeon: Palette.brandNeon,
  brandWhite: Palette.brandWhite,
  brandNeonDark: Palette.brandNeonDark,

  primary: Palette.primary,
  primaryHover: Palette.primaryHover,
  primaryLight: Palette.primaryLight,
  primaryDark: Palette.primaryHover,
  secondary: Palette.secondary,
  secondaryLight: Palette.secondaryLight,
  accent: Palette.primary,
  background: Palette.bg,
  surface: Palette.surface,
  surfaceSubtle: Palette.surfaceSubtle,
  text: Palette.text,
  textMain: Palette.text,
  textSecondary: Palette.textSecondary,
  textMuted: Palette.textMuted,
  textLight: Palette.textSubtle,
  border: Palette.border,
  borderStrong: Palette.borderStrong,
  borderLight: Palette.surfaceSubtle,
  cardBg: Palette.surface,
  success: Palette.success,
  successLight: Palette.successBg,
  warning: Palette.warning,
  warningLight: Palette.warningBg,
  danger: Palette.danger,
  dangerLight: Palette.dangerBg,
  info: Palette.info,
  infoLight: Palette.infoBg,
  shadow: Palette.brandDark,
};
