import React from 'react';
import { tokens } from '../theme/tokens';

interface VitlojasLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'icon' | 'full';
  theme?: 'dark' | 'light';
  className?: string;
}

export const VitlojasLogo: React.FC<VitlojasLogoProps> = ({
  size = 'md',
  variant = 'full',
  theme = 'dark',
  className = '',
}) => {
  const iconDimensions = {
    sm: { box: 28, radius: 6, text: tokens.fontSize.base, sub: tokens.fontSize.xs },
    md: { box: 36, radius: 8, text: tokens.fontSize.lg, sub: tokens.fontSize.xs },
    lg: { box: 44, radius: 10, text: tokens.fontSize.xl, sub: tokens.fontSize.xs },
    xl: { box: 56, radius: 12, text: tokens.fontSize['2xl'], sub: tokens.fontSize.xs },
  }[size];

  const textColor = theme === 'dark' ? tokens.colors.textInverse : tokens.colors.text;
  const accentColor = theme === 'dark' ? tokens.colors.brandAccentOnDark : tokens.colors.primary;
  const subtextColor = theme === 'dark' ? tokens.colors.sidebarText : tokens.colors.textMuted;

  return (
    <div
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: tokens.spacing[3],
        userSelect: 'none',
      }}
    >
      <div
        style={{
          width: iconDimensions.box,
          height: iconDimensions.box,
          borderRadius: iconDimensions.radius,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: `1px solid ${theme === 'dark' ? 'rgba(255, 255, 255, 0.16)' : tokens.colors.border}`,
          flexShrink: 0,
          backgroundColor: tokens.colors.sidebarBg,
        }}
      >
        <img
          src="/vitlojas-icon.png"
          alt="Vitlojas"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      </div>

      {variant === 'full' && (
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
          <div
            style={{
              fontSize: iconDimensions.text,
              fontWeight: 800,
              letterSpacing: '-0.01em',
              color: textColor,
              display: 'flex',
              alignItems: 'baseline',
            }}
          >
            <span>Vitl</span>
            <span style={{ color: accentColor }}>ojas</span>
          </div>
          <span
            style={{
              fontSize: iconDimensions.sub,
              fontWeight: 600,
              letterSpacing: '0.06em',
              color: subtextColor,
              marginTop: '2px',
              textTransform: 'uppercase',
            }}
          >
            Admin Portal
          </span>
        </div>
      )}
    </div>
  );
};
