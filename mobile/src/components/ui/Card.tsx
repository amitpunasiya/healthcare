import React from 'react';
import { StyleProp, StyleSheet, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Palette, Radius, Shadow, Spacing } from '../../theme/tokens';

export interface CardProps {
  variant?: 'default' | 'subtle' | 'interactive';
  padding?: 'sm' | 'md' | 'lg';
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  variant = 'default',
  padding = 'md',
  onPress,
  accessibilityLabel,
  style,
  children,
}) => {
  const cardStyles = [
    styles.base,
    variant === 'subtle' && styles.subtle,
    styles[`pad_${padding}`],
    style,
  ];

  if (onPress) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        activeOpacity={0.85}
        onPress={onPress}
        style={cardStyles}
      >
        {children}
      </TouchableOpacity>
    );
  }

  return <View style={cardStyles}>{children}</View>;
};

const styles = StyleSheet.create({
  base: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    ...Shadow.xs,
  },
  subtle: {
    backgroundColor: Palette.surfaceSubtle,
    shadowOpacity: 0,
    elevation: 0,
  },
  pad_sm: { padding: Spacing[3] },
  pad_md: { padding: Spacing[4] },
  pad_lg: { padding: Spacing[6] },
});
