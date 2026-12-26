import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { FontFamily, FontSize, Palette, Radius, Spacing } from '../../theme/tokens';

interface VitlojasLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'icon' | 'full';
  theme?: 'dark' | 'light';
  subtitle?: string;
}

export const VitlojasLogo: React.FC<VitlojasLogoProps> = ({
  size = 'md',
  variant = 'full',
  theme = 'light',
  subtitle = 'Home Healthcare Bookings',
}) => {
  const dimensions = {
    sm: { box: 32, radius: Radius.sm, title: FontSize.lg, sub: FontSize.xs, gap: Spacing[2] },
    md: { box: 44, radius: Radius.md, title: FontSize.xl, sub: FontSize.xs, gap: Spacing[3] },
    lg: { box: 56, radius: Radius.lg, title: FontSize.xl, sub: FontSize.xs, gap: Spacing[3] },
    xl: { box: 68, radius: Radius.lg, title: FontSize['2xl'], sub: FontSize.sm, gap: Spacing[4] },
  }[size];

  const primaryBrandColor = theme === 'dark' ? Palette.textInverse : Palette.text;
  const taglineColor = theme === 'dark' ? Palette.brandNeon : Palette.primary;

  return (
    <View style={[styles.container, { gap: dimensions.gap }]}>
      <Image
        source={require('../../../assets/icon.png')}
        style={{
          width: dimensions.box,
          height: dimensions.box,
          borderRadius: dimensions.radius,
        }}
        resizeMode="contain"
      />
      {variant === 'full' ? (
        <View style={styles.textContainer}>
          <Text
            style={[
              styles.title,
              {
                fontSize: dimensions.title,
                color: primaryBrandColor,
                lineHeight: dimensions.title + 4,
              },
            ]}
          >
            VITLOJAS
          </Text>
          {subtitle ? (
            <Text
              style={[
                styles.subtitle,
                {
                  fontSize: dimensions.sub,
                  color: taglineColor,
                },
              ]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textContainer: {
    justifyContent: 'center',
  },
  title: {
    fontFamily: FontFamily,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  subtitle: {
    fontFamily: FontFamily,
    fontWeight: '600',
    marginTop: 1,
  },
});
