import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Palette, Radius, Spacing } from '../../theme/tokens';

export interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  circle?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = 16,
  circle = false,
  style,
}) => {
  const opacity = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (reduced) return;
        anim = Animated.loop(
          Animated.sequence([
            Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0.55, duration: 700, useNativeDriver: true }),
          ])
        );
        anim.start();
      })
      .catch(() => {});

    return () => {
      anim?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.block,
        {
          width,
          height,
          opacity,
          borderRadius: circle ? Radius.full : Radius.sm,
        },
        style,
      ]}
    />
  );
};

export const SkeletonCard: React.FC<{ lines?: number }> = ({ lines = 3 }) => (
  <View style={styles.card} accessible accessibilityLabel="Loading content">
    <Skeleton width="45%" height={20} style={{ marginBottom: Spacing[3] }} />
    {Array.from({ length: lines }).map((_, idx) => (
      <Skeleton
        key={idx}
        width={idx === lines - 1 ? '65%' : '100%'}
        height={14}
        style={{ marginBottom: idx === lines - 1 ? 0 : Spacing[2] }}
      />
    ))}
  </View>
);

const styles = StyleSheet.create({
  block: {
    backgroundColor: Palette.border,
  },
  card: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    padding: Spacing[4],
  },
});
