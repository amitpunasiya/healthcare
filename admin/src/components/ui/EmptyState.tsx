import React from 'react';
import { AlertCircle, Inbox, WifiOff } from 'lucide-react';
import { Button } from './Button';

export interface EmptyStateProps {
  variant?: 'empty' | 'error' | 'offline';
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  variant = 'empty',
  title,
  description,
  icon,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}) => {
  const defaultIcon =
    variant === 'error' ? (
      <AlertCircle size={24} strokeWidth={2} aria-hidden="true" />
    ) : variant === 'offline' ? (
      <WifiOff size={24} strokeWidth={2} aria-hidden="true" />
    ) : (
      <Inbox size={24} strokeWidth={2} aria-hidden="true" />
    );

  return (
    <div
      className="ui-empty"
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <div className={`ui-empty__icon ${variant === 'error' ? 'ui-empty__icon--error' : ''}`.trim()}>
        {icon ?? defaultIcon}
      </div>
      <div className="ui-empty__title">{title}</div>
      {description ? <p className="ui-empty__desc">{description}</p> : null}
      {(actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction) ? (
        <div className="ui-empty__actions">
          {actionLabel && onAction ? (
            <Button variant="primary" onClick={onAction}>
              {actionLabel}
            </Button>
          ) : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <Button variant="secondary" onClick={onSecondaryAction}>
              {secondaryActionLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
