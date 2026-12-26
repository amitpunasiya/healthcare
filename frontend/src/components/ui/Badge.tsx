import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Info, MinusCircle } from 'lucide-react';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface BadgeProps {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  hideIcon?: boolean;
  className?: string;
  children: React.ReactNode;
}

const DEFAULT_ICONS: Record<BadgeVariant, React.ReactNode> = {
  success: <CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />,
  warning: <Clock size={13} strokeWidth={2} aria-hidden="true" />,
  danger: <AlertCircle size={13} strokeWidth={2} aria-hidden="true" />,
  info: <Info size={13} strokeWidth={2} aria-hidden="true" />,
  neutral: <MinusCircle size={13} strokeWidth={2} aria-hidden="true" />,
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  icon,
  hideIcon = false,
  className = '',
  children,
}) => {
  return (
    <span className={`ui-badge ui-badge--${variant} ${className}`.trim()}>
      {!hideIcon ? icon ?? DEFAULT_ICONS[variant] : null}
      <span>{children}</span>
    </span>
  );
};
