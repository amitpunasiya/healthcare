import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';

interface VitlojasLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'icon' | 'full';
  theme?: 'dark' | 'light';
  subtitle?: string;
}

export const VitlojasLogo: React.FC<VitlojasLogoProps> = ({
  size = 'md',
  variant = 'full',
  theme = 'dark',
  subtitle = 'HEALTHCARE MARKETPLACE',
}) => {
  const dimensions = {
    sm: { box: 32, radius: 8, title: 16, sub: 9 },
    md: { box: 44, radius: 11, title: 20, sub: 10 },
    lg: { box: 64, radius: 16, title: 28, sub: 11 },
    xl: { box: 80, radius: 20, title: 34, sub: 12 },
  }[size];

  const textColor = theme === 'dark' ? '#FFFFFF' : '#0B0F17';
  const subtextColor = theme === 'dark' ? '#94A3B8' : '#64748B';

  return (
    <View style={styles.container}>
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
          <View style={styles.titleRow}>
            <Text style={[styles.title, { fontSize: dimensions.title, color: textColor }]}>Vitl</Text>
            <Text style={[styles.title, { fontSize: dimensions.title, color: '#EFF76E' }]}>ojas</Text>
          </View>
          {subtitle ? (
            <Text style={[styles.subtitle, { fontSize: dimensions.sub, color: subtextColor }]}>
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
    gap: 12,
  },
  textContainer: {
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  title: {
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  subtitle: {
    fontWeight: '700',
    letterSpacing: 2,
    marginTop: 2,
    textTransform: 'uppercase',
  },
});

