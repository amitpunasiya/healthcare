import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FontFamily, FontSize, Palette, Radius, Spacing } from '../../theme/tokens';
import { Button } from './Button';

export interface OfflineBannerProps {
  visible: boolean;
  onRetry?: () => void;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ visible, onRetry }) => {
  if (!visible) return null;

  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <View style={styles.left}>
        <Ionicons name="cloud-offline-outline" size={18} color={Palette.warningText} />
        <Text style={styles.text}>
          Unable to reach server. Check your internet connection and retry.
        </Text>
      </View>
      {onRetry ? (
        <Button title="Retry" variant="secondary" size="sm" onPress={onRetry} />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing[3],
    backgroundColor: Palette.warningBg,
    borderWidth: 1,
    borderColor: Palette.warningBorder,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    marginBottom: Spacing[3],
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  text: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.warningText,
  },
});
