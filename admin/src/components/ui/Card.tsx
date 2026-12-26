import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'subtle' | 'interactive';
  padding?: 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  onClick,
  onKeyDown,
  ...rest
}) => {
  const interactive = variant === 'interactive' || Boolean(onClick);
  const classes = [
    'ui-card',
    variant === 'subtle' ? 'ui-card--subtle' : '',
    `ui-card--pad-${padding}`,
    interactive ? 'ui-card--interactive' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      onClick={onClick}
      role={onClick ? 'button' : rest.role}
      tabIndex={onClick ? (rest.tabIndex ?? 0) : rest.tabIndex}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick(e as unknown as React.MouseEvent<HTMLDivElement>);
        }
        onKeyDown?.(e);
      }}
      {...rest}
    >
      {children}
    </div>
  );
};
