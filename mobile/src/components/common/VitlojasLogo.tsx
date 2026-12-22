import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { Colors } from '../../theme/colors';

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
  subtitle = 'Your Health, Our Care.',
}) => {
  const dimensions = {
    sm: { box: 32, radius: 8, title: 18, sub: 9, gap: 8 },
    md: { box: 44, radius: 11, title: 23, sub: 10.5, gap: 10 },
    lg: { box: 62, radius: 15, title: 30, sub: 12.5, gap: 12 },
    xl: { box: 78, radius: 19, title: 36, sub: 14, gap: 14 },
  }[size];

  const primaryBrandColor = theme === 'dark' ? '#FFFFFF' : '#0F172A';
  const taglineColor = theme === 'dark' ? '#38BDF8' : Colors.primary;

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
      {variant === 'full' && (
        <View style={styles.textContainer}>
          <Text
            style={[
              styles.title,
              {
                fontSize: dimensions.title,
                color: primaryBrandColor,
                lineHeight: dimensions.title + 2,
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
      )}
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
    fontWeight: '900',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  subtitle: {
    fontWeight: '800',
    letterSpacing: 0.2,
    marginTop: 1,
  },
});
