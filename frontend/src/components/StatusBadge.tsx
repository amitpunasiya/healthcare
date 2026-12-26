import React from 'react';
import { BookingSource, BookingStatus, PaymentStatus, VerificationStatus } from '../types';
import { Badge, BadgeVariant } from './ui';

interface StatusBadgeProps {
  status: BookingStatus | VerificationStatus | BookingSource | PaymentStatus | string;
}

const STATUS_VARIANT_MAP: Record<string, BadgeVariant> = {
  REQUESTED: 'warning',
  SEARCHING: 'warning',
  PENDING: 'warning',
  PENDING_VERIFICATION: 'warning',
  PROCESSING: 'warning',
  UNDER_REVIEW: 'warning',

  ACCEPTED: 'success',
  VERIFIED: 'success',
  PAID: 'success',
  COMPLETED: 'success',
  ACTIVE: 'success',

  REJECTED: 'danger',
  CANCELLED: 'danger',
  FAILED: 'danger',
  REFUNDED: 'danger',
  NO_PROVIDER_FOUND: 'danger',
  SUSPENDED: 'danger',

  IN_PROGRESS: 'info',
  PAYMENT_PENDING: 'info',
  PARTIALLY_REFUNDED: 'info',
  ONLINE: 'info',

  MANUAL: 'neutral',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const normalized = String(status || 'PENDING').toUpperCase().trim();
  const variant = STATUS_VARIANT_MAP[normalized] ?? 'warning';
  const label = normalized.replace(/_/g, ' ');

  return <Badge variant={variant}>{label}</Badge>;
};
