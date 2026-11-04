import React, { useState } from 'react';
import { Booking } from '../../types';
import {
  Bell,
  MapPin,
  Clock,
  Compass,
  CheckCircle,
  XCircle,
  Eye,
  Volume2,
  VolumeX,
  X,
  AlertTriangle,
  User,
  Shield,
  Layers,
  FileText,
} from 'lucide-react';
import { isSoundMuted, toggleSoundMuted } from '../../utils/soundAlert';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../../utils/browserNotification';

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
  const [soundMuted, setSoundMutedState] = useState(isSoundMuted());
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState(getBrowserNotificationPermission());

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

  const handleRejectClick = async () => {
    if (!window.confirm('Are you sure you want to decline this booking request?')) {
      return;
    }
    setErrorBanner(null);
    setRejecting(true);
    try {
      await onReject(request._id);
    } catch (err: any) {
      setErrorBanner(err?.response?.data?.message || 'Could not decline request.');
    } finally {
      setRejecting(false);
    }
  };

  // Helper formatting values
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

  // Address parsing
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
      : 'Immediate / As Scheduled';

  const isProcessing = accepting || rejecting;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        animation: 'fadeIn 0.2s ease-out',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-booking-request-title"
        style={{
          width: '100%',
          maxWidth: '460px',
          backgroundColor: '#ffffff',
          borderRadius: '24px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(0, 0, 0, 0.05)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '92vh',
          animation: 'slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* TOP STATUS HEADER */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
            padding: '14px 18px',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '12px',
                backgroundColor: 'rgba(255, 255, 255, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.3)',
              }}
            >
              <Bell size={20} className="animate-pulse" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span
                  style={{
                    fontSize: '0.65rem',
                    fontWeight: 900,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    backgroundColor: '#fef08a',
                    color: '#854d0e',
                    padding: '2px 8px',
                    borderRadius: '999px',
                  }}
                >
                  NEW ASSIGNMENT
                </span>
                {queueCount > 0 && (
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 800,
                      backgroundColor: 'rgba(255, 255, 255, 0.25)',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Layers size={11} /> +{queueCount} more waiting
                  </span>
                )}
              </div>
              <h2
                id="new-booking-request-title"
                style={{
                  fontSize: '1.05rem',
                  fontWeight: 900,
                  margin: '2px 0 0',
                  letterSpacing: '-0.02em',
                }}
              >
                New Booking Request
              </h2>
            </div>
          </div>

          {/* Sound & Close Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={handleToggleMute}
              title={soundMuted ? 'Unmute notification chime' : 'Mute notification chime'}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: soundMuted ? 'rgba(0, 0, 0, 0.25)' : 'rgba(255, 255, 255, 0.2)',
                border: 'none',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {soundMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              title="Close notification (keep request pending)"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: 'rgba(255, 255, 255, 0.2)',
                border: 'none',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* BROWSER NOTIFICATION TIP (if not granted) */}
        {notifPermission === 'default' && (
          <div
            style={{
              backgroundColor: '#eff6ff',
              borderBottom: '1px solid #bfdbfe',
              padding: '6px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.72rem',
              color: '#1e40af',
            }}
          >
            <span>Get background alerts when on another tab:</span>
            <button
              type="button"
              onClick={handleEnableDesktopNotifications}
              style={{
                background: '#0284c7',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                padding: '2px 8px',
                fontSize: '0.68rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Enable Alerts
            </button>
          </div>
        )}

        {/* ERROR / FEEDBACK BANNER */}
        {errorBanner && (
          <div
            style={{
              backgroundColor: '#fef2f2',
              borderBottom: '1px solid #fecdd3',
              padding: '8px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.75rem',
              color: '#991b1b',
              fontWeight: 700,
            }}
          >
            <AlertTriangle size={16} color="#dc2626" style={{ flexShrink: 0 }} />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* SCROLLABLE BODY CONTENT */}
        <div style={{ padding: '16px 18px', overflowY: 'auto', flex: 1 }}>
          {/* SERVICE & CATEGORY BADGE */}
          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  backgroundColor: '#f0fdf4',
                  color: '#166534',
                  border: '1px solid #bbf7d0',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  textTransform: 'uppercase',
                }}
              >
                {categoryName}
              </span>
              <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>
                #{request.bookingNumber}
              </span>
            </div>
            <h3
              style={{
                fontSize: '1.25rem',
                fontWeight: 900,
                color: '#0f172a',
                lineHeight: 1.25,
                margin: 0,
              }}
            >
              {serviceName}
            </h3>
          </div>

          {/* PATIENT DETAILS & PATIENT TYPE ROW */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '10px 12px',
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '50%',
                    backgroundColor: '#e0f2fe',
                    color: '#0284c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '0.8rem',
                  }}
                >
                  <User size={16} />
                </div>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>
                    {patientName}
                  </div>
                  {patientPhone && (
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                      {patientPhone}
                    </div>
                  )}
                </div>
              </div>

              {patientType && (
                <div
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    backgroundColor: '#fef3c7',
                    color: '#92400e',
                    border: '1px solid #fde68a',
                    padding: '3px 8px',
                    borderRadius: '999px',
                    textTransform: 'capitalize',
                  }}
                >
                  {String(patientType).toLowerCase().replace('_', ' ')}
                </div>
              )}
            </div>

            {/* Patient notes if present */}
            {notes ? (
              <div
                style={{
                  marginTop: '8px',
                  paddingTop: '8px',
                  borderTop: '1px dashed #cbd5e1',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '6px',
                  fontSize: '0.72rem',
                  color: '#0369a1',
                }}
              >
                <FileText size={13} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  <strong>Note:</strong> {notes}
                </span>
              </div>
            ) : null}
          </div>

          {/* STRUCTURED ADDRESS SECTION */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '10px 12px',
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <MapPin size={18} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>
                  {displayAddressLine1}
                </div>
                {displayAddressLine2 ? (
                  <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '2px' }}>
                    {displayAddressLine2}
                  </div>
                ) : null}
                {landmark ? (
                  <div style={{ fontSize: '0.72rem', color: '#64748b', fontStyle: 'italic', marginTop: '2px' }}>
                    {landmark}
                  </div>
                ) : null}
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0284c7', marginTop: '3px' }}>
                  {cityStatePin}
                </div>
              </div>
            </div>

            {/* Google Maps Shortcut */}
            <button
              type="button"
              onClick={openGoogleMaps}
              style={{
                width: '100%',
                marginTop: '8px',
                padding: '6px 10px',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '0.72rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <Compass size={13} /> 📍 View on Google Maps
            </button>
          </div>

          {/* DISTANCE & ARRIVAL TIME ROW */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '8px',
              marginBottom: '12px',
            }}
          >
            <div
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '8px 10px',
              }}
            >
              <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                Distance
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                {distanceKm !== null ? `📍 ${distanceKm} km away` : '📍 Within 5 km'}
              </div>
            </div>

            <div
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '8px 10px',
              }}
            >
              <div style={{ fontSize: '0.65rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                Timing
              </div>
              <div
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  color: '#0f172a',
                  marginTop: '2px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {arrivalTiming}
              </div>
            </div>
          </div>

          {/* TOTAL FARE BOX */}
          <div
            style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: '12px',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '14px',
            }}
          >
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#166534' }}>
                Total Service Fare
              </div>
              <div style={{ fontSize: '0.65rem', color: '#64748b' }}>
                Payment on service completion
              </div>
            </div>
            <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#15803d' }}>
              ₹{totalFare}
            </div>
          </div>

          {/* VIEW DETAILS ACTION BUTTON */}
          <button
            type="button"
            onClick={() => {
              if (onViewDetails) {
                onViewDetails(request);
              } else {
                onClose();
              }
            }}
            disabled={isProcessing}
            style={{
              width: '100%',
              padding: '8px 12px',
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: '10px',
              color: '#0284c7',
              fontSize: '0.78rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              cursor: 'pointer',
              marginBottom: '12px',
            }}
          >
            <Eye size={14} /> View Full Details & Patient Info
          </button>
        </div>

        {/* BOTTOM ACTION BUTTONS: REJECT & ACCEPT */}
        <div
          style={{
            padding: '12px 18px',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            display: 'flex',
            gap: '10px',
          }}
        >
          {/* REJECT BUTTON */}
          <button
            type="button"
            onClick={handleRejectClick}
            disabled={isProcessing}
            style={{
              flex: 1,
              padding: '12px 14px',
              backgroundColor: '#ffffff',
              border: '1.5px solid #e2e8f0',
              borderRadius: '12px',
              color: '#64748b',
              fontSize: '0.88rem',
              fontWeight: 800,
              cursor: isProcessing ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              transition: 'all 0.15s ease',
              opacity: rejecting ? 0.6 : 1,
            }}
          >
            {rejecting ? (
              <span>Declining...</span>
            ) : (
              <>
                <XCircle size={16} /> Reject
              </>
            )}
          </button>

          {/* ACCEPT BUTTON */}
          <button
            type="button"
            onClick={handleAcceptClick}
            disabled={isProcessing}
            style={{
              flex: 2,
              padding: '12px 16px',
              backgroundColor: '#16a34a',
              border: 'none',
              borderRadius: '12px',
              color: '#ffffff',
              fontSize: '0.92rem',
              fontWeight: 900,
              cursor: isProcessing ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              boxShadow: '0 4px 12px rgba(22, 163, 74, 0.35)',
              transition: 'all 0.15s ease',
              opacity: accepting ? 0.75 : 1,
            }}
          >
            {accepting ? (
              <span>Accepting...</span>
            ) : (
              <>
                <CheckCircle size={18} /> Accept Request
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
