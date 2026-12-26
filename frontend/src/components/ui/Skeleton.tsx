import React from 'react';

export interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  circle?: boolean;
  style?: React.CSSProperties;
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = 16,
  circle = false,
  style,
  className = '',
}) => {
  return (
    <span
      aria-hidden="true"
      className={`ui-skeleton ${className}`.trim()}
      style={{
        width,
        height,
        borderRadius: circle ? 'var(--radius-full)' : undefined,
        ...style,
      }}
    />
  );
};

export const SkeletonCard: React.FC<{ lines?: number }> = ({ lines = 3 }) => (
  <div className="ui-card ui-card--pad-md" aria-busy="true" aria-label="Loading content">
    <Skeleton width="45%" height={20} style={{ marginBottom: 'var(--space-3)' }} />
    {Array.from({ length: lines }).map((_, idx) => (
      <Skeleton
        key={idx}
        width={idx === lines - 1 ? '65%' : '100%'}
        height={14}
        style={{ marginBottom: idx === lines - 1 ? 0 : 'var(--space-2)' }}
      />
    ))}
  </div>
);
