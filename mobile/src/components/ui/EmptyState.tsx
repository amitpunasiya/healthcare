import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FontFamily, FontSize, Palette, Radius, Spacing } from '../../theme/tokens';
import { Button } from './Button';

export interface EmptyStateProps {
  variant?: 'empty' | 'error' | 'offline';
  title: string;
  description?: string;
  iconName?: keyof typeof Ionicons.glyphMap;
  icon?: keyof typeof Ionicons.glyphMap;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  variant = 'empty',
  title,
  description,
  iconName,
  icon,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}) => {
  const resolvedIcon: keyof typeof Ionicons.glyphMap =
    iconName ??
    icon ??
    (variant === 'error'
      ? 'alert-circle-outline'
      : variant === 'offline'
      ? 'cloud-offline-outline'
      : 'file-tray-outline');

  const isError = variant === 'error';

  return (
    <View style={styles.container} accessibilityLiveRegion={isError ? 'polite' : 'none'}>
      <View style={[styles.iconWrap, isError && styles.iconWrapError]}>
        <Ionicons
          name={resolvedIcon}
          size={24}
          color={isError ? Palette.dangerText : Palette.textMuted}
        />
      </View>
      <Text style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {(actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction) ? (
        <View style={styles.actions}>
          {actionLabel && onAction ? (
            <Button title={actionLabel} variant="primary" onPress={onAction} />
          ) : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <Button title={secondaryActionLabel} variant="secondary" onPress={onSecondaryAction} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing[8],
    paddingHorizontal: Spacing[4],
    gap: Spacing[3],
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapError: {
    backgroundColor: Palette.dangerBg,
  },
  title: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
    textAlign: 'center',
  },
  description: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing[3],
    justifyContent: 'center',
    marginTop: Spacing[1],
  },
});
