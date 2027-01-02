import React, { useEffect, useState } from 'react';
import { Booking } from '../../types';
import {
  AlertTriangle,
  Bell,
  CheckCircle,
  Clock,
  Compass,
  Eye,
  FileText,
  Layers,
  MapPin,
  User,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { isSoundMuted, toggleSoundMuted } from '../../utils/soundAlert';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../../utils/browserNotification';
import { tokens } from '../../theme/tokens';
import { Badge, Button, Card, ConfirmDialog } from '../ui';

interface NewBookingRequestPopupProps {
  request: Booking | null;
  queueCount: number;
  onAccept: (bookingId: string) => Promise<boolean | void>;
  onReject: (bookingId: string) => Promise<boolean | void>;
  onClose: () => void;
  onViewDetails?: (booking: Booking) => void;
}

export const NewBookingRequestPopup: React.FC<NewBookingRequestPopupProps> = ({
  request,
  queueCount,
  onAccept,
  onReject,
  onClose,
  onViewDetails,
}) => {
  const [accepting, setAccepting] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [showRejectConfirm, setShowRejectConfirm] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(isSoundMuted());
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState(getBrowserNotificationPermission());

  const isProcessing = accepting || rejecting;

  useEffect(() => {
    if (!request) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing && !showRejectConfirm) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request, isProcessing, showRejectConfirm, onClose]);

  if (!request) return null;

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = toggleSoundMuted();
    setSoundMutedState(next);
  };

  const handleEnableDesktopNotifications = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const granted = await requestBrowserNotificationPermission();
    setNotifPermission(granted ? 'granted' : 'denied');
  };

  const handleAcceptClick = async () => {
    setErrorBanner(null);
    setAccepting(true);
    try {
      await onAccept(request._id);
    } catch (err: any) {
      setErrorBanner(
        err?.response?.data?.message ||
          err?.message ||
          'This request is no longer available or was accepted by another provider.'
      );
    } finally {
      setAccepting(false);
    }
  };

  const handleConfirmReject = async () => {
    setErrorBanner(null);
    setRejecting(true);
    try {
      await onReject(request._id);
      setShowRejectConfirm(false);
    } catch (err: any) {
      setErrorBanner(err?.response?.data?.message || 'Could not decline request.');
      setShowRejectConfirm(false);
    } finally {
      setRejecting(false);
    }
  };

  const serviceName =
    (request as any).service?.name ||
    request.serviceId?.name ||
    'Healthcare Service';

  const categoryName =
    (request as any).serviceCategory?.name ||
    (request.serviceCategoryId as any)?.name ||
    'Specialist Care';

  const patientName =
    request.customerDetails?.name ||
    (request as any).patientName ||
    'Patient';

  const patientPhone =
    request.customerDetails?.phone ||
    (request as any).patientPhone ||
    '';

  const patientType =
    (request as any).patientType ||
    (request as any).bookingFor ||
    null;

  const notes =
    request.notes ||
    (request as any).patientNotes ||
    '';

  const addr = request.serviceAddress || (request as any).address || {};
  const houseBuilding = addr.houseNumber || addr.addressLine1 || '';
  const streetArea = addr.street || addr.addressLine2 || addr.area || '';
  const landmark = addr.landmark ? `Near ${addr.landmark}` : '';
  const cityStatePin = [addr.city, addr.state, addr.pincode].filter(Boolean).join(', ') || 'Indore, MP';

  const displayAddressLine1 = houseBuilding || streetArea || 'Service Address Provided';
  const displayAddressLine2 = houseBuilding && streetArea ? streetArea : '';

  const lat = addr.latitude;
  const lng = addr.longitude;

  const openGoogleMaps = () => {
    if (lat && lng) {
      window.open(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`, '_blank');
    } else {
      const query = encodeURIComponent([houseBuilding, streetArea, cityStatePin].filter(Boolean).join(', '));
      window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank');
    }
  };

  const distanceKm =
    (request as any).distanceKm !== undefined && (request as any).distanceKm !== null
      ? (request as any).distanceKm
      : (request as any).distance !== undefined
      ? (request as any).distance
      : null;

  const totalFare =
    (request as any).totalAmount ||
    request.pricing?.totalAmount ||
    0;

  const arrivalTiming =
    (request as any).bookingDate || request.bookingDate
      ? `${(request as any).bookingDate || request.bookingDate}${
          request.timeSlot?.startTime ? ` (${request.timeSlot.startTime} - ${request.timeSlot.endTime})` : ''
        }`
      : 'Immediate / As scheduled';

  return (
    <>
      <div
        className="modal-overlay"
        onClick={() => {
          if (!isProcessing && !showRejectConfirm) onClose();
        }}
        style={{
          zIndex: 1800,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          padding: tokens.spacing[4],
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-booking-request-title"
          onClick={(e) => e.stopPropagation()}
          style={{
            width: '100%',
            maxWidth: '480px',
            backgroundColor: tokens.colors.surface,
            borderRadius: tokens.radius.lg,
            border: `1px solid ${tokens.colors.borderStrong}`,
            boxShadow: tokens.shadow.md,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: '92vh',
          }}
        >
          {/* Header */}
          <div
            style={{
              backgroundColor: tokens.colors.primary,
              padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
              color: tokens.colors.textInverse,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: tokens.spacing[3],
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: tokens.radius.md,
                  backgroundColor: 'rgba(255, 255, 255, 0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Bell size={20} aria-hidden="true" />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                  <Badge variant="warning">New assignment</Badge>
                  {queueCount > 0 && (
                    <span
                      style={{
                        fontSize: tokens.fontSize.xs,
                        fontWeight: 700,
                        backgroundColor: 'rgba(255, 255, 255, 0.2)',
                        padding: '2px 8px',
                        borderRadius: tokens.radius.full,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Layers size={11} aria-hidden="true" /> +{queueCount} waiting
                    </span>
                  )}
                </div>
                <h2
                  id="new-booking-request-title"
                  style={{
                    fontSize: tokens.fontSize.lg,
                    fontWeight: 700,
                    margin: '2px 0 0',
                  }}
                >
                  New Booking Request
                </h2>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
              <button
                type="button"
                className="ui-icon-btn"
                onClick={handleToggleMute}
                aria-label={soundMuted ? 'Unmute notification chime' : 'Mute notification chime'}
                title={soundMuted ? 'Unmute notification chime' : 'Mute notification chime'}
                style={{
                  backgroundColor: soundMuted ? 'rgba(0, 0, 0, 0.25)' : 'rgba(255, 255, 255, 0.16)',
                  borderColor: 'rgba(255, 255, 255, 0.28)',
                  color: tokens.colors.textInverse,
                }}
              >
                {soundMuted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
              </button>

              <button
                type="button"
                className="ui-icon-btn"
                onClick={onClose}
                disabled={isProcessing}
                aria-label="Close popup and keep request pending"
                title="Close popup (keep request pending)"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.16)',
                  borderColor: 'rgba(255, 255, 255, 0.28)',
                  color: tokens.colors.textInverse,
                }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Browser notification opt-in */}
          {notifPermission === 'default' && (
            <div
              style={{
                backgroundColor: tokens.colors.primaryLight,
                borderBottom: `1px solid ${tokens.colors.primaryBorder}`,
                padding: `${tokens.spacing[2]} ${tokens.spacing[4]}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: tokens.spacing[2],
                fontSize: tokens.fontSize.xs,
                color: tokens.colors.infoText,
              }}
            >
              <span>Enable browser alerts for background updates:</span>
              <Button type="button" variant="primary" size="sm" onClick={handleEnableDesktopNotifications}>
                Enable alerts
              </Button>
            </div>
          )}

          {/* Error banner */}
          {errorBanner && (
            <div
              role="alert"
              style={{
                backgroundColor: tokens.colors.dangerBg,
                borderBottom: `1px solid ${tokens.colors.dangerBorder}`,
                padding: `${tokens.spacing[2]} ${tokens.spacing[4]}`,
                display: 'flex',
                alignItems: 'center',
                gap: tokens.spacing[2],
                fontSize: tokens.fontSize.xs,
                color: tokens.colors.dangerText,
                fontWeight: 600,
              }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
          )}

          {/* Body */}
          <div style={{ padding: tokens.spacing[4], overflowY: 'auto', flex: 1 }}>
            <div style={{ marginBottom: tokens.spacing[3] }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], marginBottom: tokens.spacing[1] }}>
                <Badge variant="success">{categoryName}</Badge>
                <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 600 }}>
                  #{request.bookingNumber}
                </span>
              </div>
              <h3 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.text, margin: 0 }}>
                {serviceName}
              </h3>
            </div>

            {/* Patient Card */}
            <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle, marginBottom: tokens.spacing[3] }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacing[2] }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: tokens.radius.full,
                      backgroundColor: tokens.colors.primaryLight,
                      color: tokens.colors.primary,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <User size={16} aria-hidden="true" />
                  </div>
                  <div>
                    <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                      {patientName}
                    </div>
                    {patientPhone && (
                      <a
                        href={`tel:${String(patientPhone).replace(/[^\d+]/g, '')}`}
                        style={{
                          display: 'inline-block',
                          fontSize: tokens.fontSize.xs,
                          fontWeight: 700,
                          color: tokens.colors.primary,
                          textDecoration: 'none',
                          marginTop: '2px',
                        }}
                      >
                        {patientPhone}
                      </a>
                    )}
                  </div>
                </div>

                {patientType && (
                  <Badge variant="warning">
                    {String(patientType).toLowerCase().replace('_', ' ')}
                  </Badge>
                )}
              </div>

              {notes && (
                <div
                  style={{
                    marginTop: tokens.spacing[2],
                    paddingTop: tokens.spacing[2],
                    borderTop: `1px dashed ${tokens.colors.borderStrong}`,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: tokens.spacing[2],
                    fontSize: tokens.fontSize.xs,
                    color: tokens.colors.infoText,
                  }}
                >
                  <FileText size={14} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                  <span>
                    <strong>Note:</strong> {notes}
                  </span>
                </div>
              )}
            </Card>

            {/* Address Section */}
            <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle, marginBottom: tokens.spacing[3] }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[2], marginBottom: tokens.spacing[2] }}>
                <MapPin size={18} color={tokens.colors.primary} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                    {displayAddressLine1}
                  </div>
                  {displayAddressLine2 && (
                    <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, marginTop: '2px' }}>
                      {displayAddressLine2}
                    </div>
                  )}
                  {landmark && (
                    <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
                      {landmark}
                    </div>
                  )}
                  <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.primary, marginTop: '3px' }}>
                    {cityStatePin}
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                fullWidth
                onClick={openGoogleMaps}
                leftIcon={<Compass size={14} aria-hidden="true" />}
              >
                Open address in Google Maps
              </Button>
            </Card>

            {/* Distance & Schedule */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: tokens.spacing[2], marginBottom: tokens.spacing[3] }}>
              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                <div className="vit-eyebrow">Distance</div>
                <div
                  style={{
                    fontSize: tokens.fontSize.sm,
                    fontWeight: 700,
                    color: tokens.colors.text,
                    marginTop: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: tokens.spacing[1],
                  }}
                >
                  <MapPin size={14} color={tokens.colors.primary} aria-hidden="true" />
                  <span>{distanceKm !== null ? `${distanceKm} km away` : 'Within 5 km'}</span>
                </div>
              </Card>

              <Card padding="sm" style={{ backgroundColor: tokens.colors.surfaceSubtle }}>
                <div className="vit-eyebrow">Timing</div>
                <div
                  style={{
                    fontSize: tokens.fontSize.xs,
                    fontWeight: 700,
                    color: tokens.colors.text,
                    marginTop: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: tokens.spacing[1],
                  }}
                >
                  <Clock size={14} color={tokens.colors.primary} aria-hidden="true" />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {arrivalTiming}
                  </span>
                </div>
              </Card>
            </div>

            {/* Total Fare */}
            <div
              style={{
                backgroundColor: tokens.colors.successBg,
                border: `1px solid ${tokens.colors.successBorder}`,
                borderRadius: tokens.radius.md,
                padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: tokens.spacing[3],
              }}
            >
              <div>
                <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.successText }}>
                  Total service fare
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Payment upon service completion
                </div>
              </div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.successText }}>
                ₹{totalFare}
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              fullWidth
              disabled={isProcessing}
              onClick={() => (onViewDetails ? onViewDetails(request) : onClose())}
              leftIcon={<Eye size={14} aria-hidden="true" />}
            >
              View full details and patient info
            </Button>
          </div>

          {/* Actions */}
          <div
            style={{
              padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
              borderTop: `1px solid ${tokens.colors.border}`,
              backgroundColor: tokens.colors.surfaceSubtle,
              display: 'flex',
              gap: tokens.spacing[3],
            }}
          >
            <Button
              type="button"
              variant="secondary"
              size="md"
              style={{ flex: 1 }}
              disabled={isProcessing}
              loading={rejecting}
              loadingText="Declining..."
              leftIcon={<XCircle size={16} aria-hidden="true" />}
              onClick={() => setShowRejectConfirm(true)}
            >
              Reject
            </Button>

            <Button
              type="button"
              variant="primary"
              size="md"
              style={{ flex: 2, backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
              disabled={isProcessing}
              loading={accepting}
              loadingText="Accepting..."
              leftIcon={<CheckCircle size={16} aria-hidden="true" />}
              onClick={handleAcceptClick}
            >
              Accept request
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={showRejectConfirm}
        onClose={() => !rejecting && setShowRejectConfirm(false)}
        onConfirm={handleConfirmReject}
        title="Decline booking request?"
        message="Are you sure you want to decline this booking request? It will be offered to other available specialists nearby."
        confirmLabel="Decline request"
        cancelLabel="Keep reviewing"
        confirmVariant="danger"
        loading={rejecting}
      />
    </>
  );
};
