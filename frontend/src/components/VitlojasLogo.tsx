import React from 'react';

interface VitlojasLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'icon' | 'full';
  theme?: 'dark' | 'light';
  tagline?: string;
  className?: string;
}

export const VitlojasLogo: React.FC<VitlojasLogoProps> = ({
  size = 'md',
  variant = 'full',
  theme = 'dark',
  tagline = 'Your Health, Our Care.',
  className = '',
}) => {
  const iconDimensions = {
    sm: { box: 28, radius: 6, text: 'var(--text-base)', sub: 'var(--text-xs)' },
    md: { box: 36, radius: 8, text: 'var(--text-lg)', sub: 'var(--text-xs)' },
    lg: { box: 44, radius: 12, text: 'var(--text-xl)', sub: 'var(--text-xs)' },
    xl: { box: 56, radius: 16, text: 'var(--text-2xl)', sub: 'var(--text-sm)' },
  }[size];

  const textColor = theme === 'dark' ? 'var(--color-text-inverse)' : 'var(--color-text)';
  const taglineColor = theme === 'dark' ? 'var(--color-brand-accent-on-dark)' : 'var(--color-primary)';

  return (
    <div
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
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
          flexShrink: 0,
          backgroundColor: 'var(--color-brand-obsidian)',
          border: '1px solid var(--color-border-strong)',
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
              letterSpacing: '0.02em',
              color: textColor,
              display: 'flex',
              alignItems: 'baseline',
              textTransform: 'uppercase',
            }}
          >
            <span>VITLOJAS</span>
          </div>
          {tagline ? (
            <span
              style={{
                fontSize: iconDimensions.sub,
                fontWeight: 600,
                color: taglineColor,
                marginTop: '2px',
              }}
            >
              {tagline}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
};
