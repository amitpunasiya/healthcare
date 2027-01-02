import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card } from './ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { ShieldCheck, Star, User, Calendar, Clock, Award, CheckCircle2, ExternalLink, Phone } from 'lucide-react';
import { getProviderPhotoUrl } from '../utils/photoUtils';

export interface AssignedProfessionalInfo {
  source?: 'INDIVIDUAL_PROVIDER' | 'PROVIDER_TEAM_MEMBER' | 'LAB_EMPLOYEE';
  professionalId?: string;
  userId?: string;
  carePulseId?: string | null;
  fullName: string;
  photo?: string | null;
  category?: string;
  qualification?: string;
  experienceYears?: number;
  specialization?: string;
  labName?: string;
  phone?: string;
  isVerified?: boolean;
  rating?: number;
  reviewCount?: number;
  employeeCode?: string;
}

export const resolveAssignedProfessionalFromBooking = (booking: any): AssignedProfessionalInfo | null => {
  if (!booking) return null;

  const ap = booking.assignedProfessional;
  if (ap && (ap.fullName || ap.name)) {
    const resolvedId =
      ap.professionalId ||
      ap.id ||
      ap.userId ||
      booking.assignedProviderId ||
      (typeof booking.providerId === 'string' ? booking.providerId : booking.providerId?._id);
    return {
      source: ap.source || (ap.role === 'LAB_EMPLOYEE' ? 'LAB_EMPLOYEE' : 'INDIVIDUAL_PROVIDER'),
      professionalId: resolvedId,
      userId: ap.userId || (typeof booking.providerId === 'string' ? booking.providerId : booking.providerId?._id),
      carePulseId: ap.carePulseId || null,
      fullName: ap.fullName || ap.name,
      photo: ap.photo || ap.photoUrl || null,
      category: ap.category || ap.specialty || 'Healthcare Specialist',
      qualification: ap.qualification || 'Certified Healthcare Specialist',
      experienceYears: ap.experienceYears ?? 0,
      specialization: ap.specialization || ap.category || '',
      labName: ap.labName || undefined,
      phone: ap.phone || undefined,
      isVerified: ap.isVerified !== false && ap.verified !== false,
      rating: typeof ap.rating === 'number' ? ap.rating : ap.rating != null ? Number(ap.rating) : undefined,
      reviewCount: typeof ap.reviewCount === 'number' ? ap.reviewCount : ap.reviewCount != null ? Number(ap.reviewCount) : 0,
      employeeCode: ap.employeeCode || undefined,
    };
  }

  if (booking.assignedEmployeeDetails && booking.assignedEmployeeDetails.name) {
    return {
      source: 'LAB_EMPLOYEE',
      fullName: booking.assignedEmployeeDetails.name,
      photo: booking.assignedEmployeeDetails.photo,
      category: 'Phlebotomist',
      qualification: booking.assignedEmployeeDetails.qualification || 'Certified Phlebotomist',
      experienceYears: booking.assignedEmployeeDetails.experienceYears ?? 1,
      specialization: booking.assignedEmployeeDetails.specialization || 'Home Blood Sample Collection',
      phone: booking.assignedEmployeeDetails.phone,
      isVerified: booking.assignedEmployeeDetails.verificationStatus !== 'REJECTED',
      rating: booking.assignedEmployeeDetails.rating,
      reviewCount: booking.assignedEmployeeDetails.reviewCount ?? 0,
      employeeCode: booking.assignedEmployeeDetails.employeeId,
    };
  }

  if (booking.providerId && typeof booking.providerId === 'object') {
    const p = booking.providerId;
    const prof = booking.providerProfile || {};
    const catName =
      (typeof prof.category === 'object' ? prof.category?.name : prof.category) ||
      (typeof booking.serviceCategoryId === 'object' ? booking.serviceCategoryId?.name : '') ||
      'Healthcare Specialist';

    return {
      source: 'INDIVIDUAL_PROVIDER',
      professionalId: p._id || p.id,
      fullName: p.fullName || prof.fullName || 'Vitlojas Specialist',
      photo: booking.providerPhotoSnapshot || p.photo || prof.photo || null,
      category: catName,
      qualification: p.qualification || prof.qualification || 'Certified Healthcare Specialist',
      experienceYears: p.experienceYears ?? prof.experienceYears ?? 0,
      specialization: catName,
      isVerified: true,
      rating: p.rating ?? prof.rating,
      reviewCount: p.reviewCount ?? prof.reviewCount ?? 0,
    };
  }

  if (booking.assignedProviderId || (typeof booking.providerId === 'string' && booking.providerId)) {
    const pid = booking.assignedProviderId || booking.providerId;
    return {
      source: 'INDIVIDUAL_PROVIDER',
      professionalId: pid,
      fullName: 'Assigned Healthcare Specialist',
      photo: booking.providerPhotoSnapshot || null,
      category: 'Healthcare Specialist',
      qualification: 'Verified Partner',
      isVerified: true,
    };
  }

  return null;
};

interface AssignedProfessionalCardProps {
  booking: any;
  compact?: boolean;
  noMargin?: boolean;
}

export const AssignedProfessionalCard: React.FC<AssignedProfessionalCardProps> = ({
  booking,
  compact = false,
  noMargin = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const prof = resolveAssignedProfessionalFromBooking(booking);

  if (!prof) return null;

  const photoUrl = !imgError ? getProviderPhotoUrl(prof.photo) : null;
  const roleLabel = prof.category
    ? prof.category.toLowerCase().includes('verified')
      ? prof.category
      : `Verified ${prof.category}`
    : 'Verified Healthcare Professional';

  const expText =
    prof.experienceYears && prof.experienceYears > 0
      ? `${prof.experienceYears} ${prof.experienceYears === 1 ? 'Year' : 'Years'} Experience`
      : 'Certified Specialist';

  const qualAndExp = [prof.qualification, expText].filter(Boolean).join(' | ');
  const providerProfileTarget =
    prof.source === 'LAB_EMPLOYEE'
      ? (typeof booking?.labId === 'object' ? booking.labId?.id || booking.labId?._id : booking?.labId)
        ? `/labs/${typeof booking.labId === 'object' ? booking.labId.id || booking.labId._id : booking.labId}`
        : null
      : (() => {
          const id =
            prof.professionalId ||
            (typeof booking?.providerId === 'object' ? booking.providerId?.id || booking.providerId?._id : booking?.providerId) ||
            booking?.assignedProviderId;
          return id ? `/providers/${id}` : null;
        })();

  return (
    <Card
      data-testid="assigned-professional-card"
      padding={compact ? 'sm' : 'md'}
      style={{
        marginBottom: noMargin ? 0 : compact ? spacing[3] : spacing[4],
        borderColor: colors.primaryBorder,
        backgroundColor: colors.surfaceSubtle,
      }}
    >
      {/* Top Status Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: spacing[2],
          marginBottom: spacing[3],
          paddingBottom: spacing[2],
          borderBottom: `1px solid ${colors.border}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[1] }}>
          <CheckCircle2 size={15} strokeWidth={2} color={colors.primary} aria-hidden="true" />
          <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.text, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            {prof.source === 'LAB_EMPLOYEE'
              ? 'Assigned Sample Collector'
              : 'Assigned Specialist'}
          </span>
        </div>

        {prof.isVerified !== false ? (
          <Badge variant="success" icon={<ShieldCheck size={12} strokeWidth={2} aria-hidden="true" />}>
            Verified
          </Badge>
        ) : null}
      </div>

      {/* Professional Identity Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap' }}>
        <div
          style={{
            width: compact ? '52px' : '64px',
            height: compact ? '52px' : '64px',
            borderRadius: radius.full,
            backgroundColor: colors.primaryLight,
            border: `2px solid ${colors.primary}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {photoUrl ? (
            <img
              data-testid="assigned-professional-photo"
              src={photoUrl}
              alt={prof.fullName}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              onError={() => setImgError(true)}
            />
          ) : (
            <span style={{ fontWeight: 800, color: colors.primary, fontSize: fontSize.lg }}>
              {prof.fullName ? prof.fullName.charAt(0).toUpperCase() : <User size={24} strokeWidth={2} />}
            </span>
          )}
        </div>

        <div style={{ flex: 1, minWidth: '170px' }}>
          <h4
            data-testid="assigned-professional-name"
            style={{ margin: 0, fontSize: fontSize.base, fontWeight: 800, color: colors.text }}
          >
            {prof.fullName}
          </h4>
          <div style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.primary, marginTop: '2px' }}>
            {roleLabel}
            {prof.carePulseId ? ` • ${prof.carePulseId}` : prof.employeeCode ? ` • ID: ${prof.employeeCode}` : ''}
          </div>
          {qualAndExp ? (
            <div
              style={{
                fontSize: fontSize.xs,
                color: colors.textMuted,
                fontWeight: 600,
                marginTop: '2px',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Award size={13} strokeWidth={2} aria-hidden="true" />
              <span>{qualAndExp}</span>
            </div>
          ) : null}
          {prof.labName ? (
            <div style={{ fontSize: fontSize.xs, color: colors.infoText, fontWeight: 700, marginTop: '2px' }}>
              Laboratory: {prof.labName}
            </div>
          ) : null}
          {prof.specialization && prof.specialization !== prof.category ? (
            <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: '2px' }}>
              Specialization: <strong>{prof.specialization}</strong>
            </div>
          ) : null}
          {typeof prof.rating === 'number' && prof.rating > 0 ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                marginTop: '2px',
                fontSize: fontSize.xs,
                fontWeight: 700,
                color: colors.warningText,
              }}
            >
              <Star size={12} strokeWidth={2} color={colors.warning} aria-hidden="true" />
              <span>{Number(prof.rating).toFixed(1)}</span>
              {prof.reviewCount != null && prof.reviewCount > 0 ? (
                <span style={{ color: colors.textMuted, fontWeight: 600 }}>({prof.reviewCount})</span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Footer: Visit Slot + Call + View Full Profile */}
      <div
        style={{
          marginTop: spacing[3],
          paddingTop: spacing[2],
          borderTop: `1px solid ${colors.border}`,
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: spacing[2],
          fontSize: fontSize.xs,
          color: colors.textSecondary,
        }}
      >
        {booking?.bookingDate ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
            <Calendar size={13} strokeWidth={2} color={colors.primary} aria-hidden="true" />
            {booking.bookingDate}
          </span>
        ) : null}
        {booking?.timeSlot?.startTime ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
            <Clock size={13} strokeWidth={2} color={colors.primary} aria-hidden="true" />
            {booking.timeSlot.startTime}
            {booking.timeSlot.endTime ? `–${booking.timeSlot.endTime}` : ''}
          </span>
        ) : null}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: spacing[2], flexWrap: 'wrap' }}>
          {prof.phone ? (
            <a
              href={`tel:${prof.phone}`}
              className="ui-btn ui-btn--primary ui-btn--sm"
              style={{ textDecoration: 'none' }}
            >
              <Phone size={13} strokeWidth={2} aria-hidden="true" />
              <span>Call</span>
            </a>
          ) : null}
          {providerProfileTarget ? (
            <Link to={providerProfileTarget} style={{ textDecoration: 'none' }}>
              <Button variant="secondary" size="sm" rightIcon={<ExternalLink size={13} aria-hidden="true" />}>
                {prof.source === 'LAB_EMPLOYEE' ? 'View Lab Profile' : 'View Full Profile'}
              </Button>
            </Link>
          ) : null}
        </div>
      </div>
    </Card>
  );
};
