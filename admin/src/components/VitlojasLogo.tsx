import React from 'react';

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
    sm: { box: 28, radius: 7, text: '1rem', sub: '0.55rem' },
    md: { box: 38, radius: 9, text: '1.25rem', sub: '0.65rem' },
    lg: { box: 48, radius: 12, text: '1.65rem', sub: '0.75rem' },
    xl: { box: 64, radius: 16, text: '2.1rem', sub: '0.85rem' },
  }[size];

  const textColor = theme === 'dark' ? '#ffffff' : '#0f172a';
  const accentColor = '#ccff00';
  const subtextColor = theme === 'dark' ? '#94a3b8' : '#64748b';

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      {/* Official Vitlojas App Icon */}
      <div
        style={{
          width: iconDimensions.box,
          height: iconDimensions.box,
          borderRadius: iconDimensions.radius,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
          flexShrink: 0,
          backgroundColor: '#151517',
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

      {/* Wordmark */}
      {variant === 'full' && (
        <div className="flex flex-col leading-none">
          <div
            style={{
              fontSize: iconDimensions.text,
              fontWeight: 900,
              letterSpacing: '-0.01em',
              color: textColor,
              display: 'flex',
              alignItems: 'baseline',
            }}
          >
            <span>Vitl</span>
            <span style={{ color: '#EFF76E', textShadow: '0 0 14px rgba(239, 247, 110, 0.4)' }}>
              ojas
            </span>
          </div>
          <span
            style={{
              fontSize: iconDimensions.sub,
              fontWeight: 700,
              letterSpacing: '0.18em',
              color: subtextColor,
              marginTop: '3px',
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

