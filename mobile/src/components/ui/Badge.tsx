import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FontFamily, FontSize, Palette, Radius, Spacing } from '../../theme/tokens';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface BadgeProps {
  variant?: BadgeVariant;
  label: string;
  iconName?: keyof typeof Ionicons.glyphMap;
  hideIcon?: boolean;
}

const CONFIG: Record<BadgeVariant, { bg: string; border: string; text: string; icon: keyof typeof Ionicons.glyphMap }> = {
  success: { bg: Palette.successBg, border: Palette.successBorder, text: Palette.successText, icon: 'checkmark-circle-outline' },
  warning: { bg: Palette.warningBg, border: Palette.warningBorder, text: Palette.warningText, icon: 'time-outline' },
  danger: { bg: Palette.dangerBg, border: Palette.dangerBorder, text: Palette.dangerText, icon: 'alert-circle-outline' },
  info: { bg: Palette.infoBg, border: Palette.infoBorder, text: Palette.infoText, icon: 'information-circle-outline' },
  neutral: { bg: Palette.surfaceSubtle, border: Palette.borderStrong, text: Palette.textSecondary, icon: 'remove-circle-outline' },
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  label,
  iconName,
  hideIcon = false,
}) => {
  const theme = CONFIG[variant];
  return (
    <View style={[styles.badge, { backgroundColor: theme.bg, borderColor: theme.border }]}>
      {!hideIcon ? (
        <Ionicons name={iconName ?? theme.icon} size={13} color={theme.text} />
      ) : null}
      <Text style={[styles.text, { color: theme.text }]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing[1],
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  text: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
});
