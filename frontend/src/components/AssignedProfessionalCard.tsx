import React, { useState } from 'react';
import { Badge, Card } from './ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { ShieldCheck, Star, User, Calendar, Clock, Award, CheckCircle2 } from 'lucide-react';
import { getProviderPhotoUrl } from '../utils/photoUtils';

export interface AssignedProfessionalInfo {
  source?: 'INDIVIDUAL_PROVIDER' | 'PROVIDER_TEAM_MEMBER' | 'LAB_EMPLOYEE';
  professionalId?: string;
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

  if (booking.assignedProfessional && booking.assignedProfessional.fullName) {
    return booking.assignedProfessional;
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
      professionalId: p._id,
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

  return null;
};

interface AssignedProfessionalCardProps {
  booking: any;
  compact?: boolean;
}

export const AssignedProfessionalCard: React.FC<AssignedProfessionalCardProps> = ({ booking, compact = false }) => {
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

  return (
    <Card
      data-testid="assigned-professional-card"
      padding={compact ? 'sm' : 'md'}
      style={{
        marginBottom: compact ? spacing[4] : spacing[6],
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
          marginBottom: spacing[4],
          paddingBottom: spacing[3],
          borderBottom: `1px solid ${colors.border}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
          <CheckCircle2 size={17} strokeWidth={2} color={colors.primary} aria-hidden="true" />
          <span style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>
            {prof.source === 'LAB_EMPLOYEE'
              ? 'Sample Collection Professional Assigned'
              : 'Assigned to Your Home Visit'}
          </span>
        </div>

        {prof.isVerified !== false ? (
          <Badge variant="success" icon={<ShieldCheck size={13} strokeWidth={2} aria-hidden="true" />}>
            Verified Professional
          </Badge>
        ) : null}
      </div>

      {/* Professional Identity Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: spacing[4], flexWrap: 'wrap' }}>
        <div
          style={{
            width: compact ? '60px' : '72px',
            height: compact ? '60px' : '72px',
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
            <span style={{ fontWeight: 800, color: colors.primary, fontSize: fontSize.xl }}>
              {prof.fullName ? prof.fullName.charAt(0).toUpperCase() : <User size={28} strokeWidth={2} />}
            </span>
          )}
        </div>

        <div style={{ flex: 1, minWidth: '200px' }}>
          <h4
            data-testid="assigned-professional-name"
            style={{ margin: 0, fontSize: compact ? fontSize.base : fontSize.lg, fontWeight: 800, color: colors.text }}
          >
            {prof.fullName}
          </h4>
          <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.primary, marginTop: spacing[1] }}>
            {roleLabel}
            {prof.employeeCode ? ` • ID: ${prof.employeeCode}` : ''}
          </div>
          {qualAndExp ? (
            <div
              style={{
                fontSize: fontSize.sm,
                color: colors.textMuted,
                fontWeight: 600,
                marginTop: spacing[1],
                display: 'flex',
                alignItems: 'center',
                gap: spacing[1],
              }}
            >
              <Award size={14} strokeWidth={2} aria-hidden="true" />
              <span>{qualAndExp}</span>
            </div>
          ) : null}
          {prof.labName ? (
            <div style={{ fontSize: fontSize.xs, color: colors.infoText, fontWeight: 700, marginTop: spacing[1] }}>
              Laboratory: {prof.labName}
            </div>
          ) : null}
          {prof.specialization && prof.specialization !== prof.category ? (
            <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: spacing[1] }}>
              Specialization: <strong>{prof.specialization}</strong>
            </div>
          ) : null}
          {typeof prof.rating === 'number' && prof.rating > 0 ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing[1],
                marginTop: spacing[1],
                fontSize: fontSize.xs,
                fontWeight: 700,
                color: colors.warningText,
              }}
            >
              <Star size={13} strokeWidth={2} color={colors.warning} aria-hidden="true" />
              <span>{Number(prof.rating).toFixed(1)}</span>
              {prof.reviewCount != null && prof.reviewCount > 0 ? (
                <span style={{ color: colors.textMuted, fontWeight: 600 }}>({prof.reviewCount} reviews)</span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Expected Arrival & Slot Information */}
      {(booking?.bookingDate || booking?.timeSlot?.startTime) ? (
        <div
          style={{
            marginTop: spacing[4],
            paddingTop: spacing[3],
            borderTop: `1px solid ${colors.border}`,
            display: 'flex',
            flexWrap: 'wrap',
            gap: spacing[4],
            fontSize: fontSize.xs,
            color: colors.textSecondary,
          }}
        >
          {booking.bookingDate ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1], fontWeight: 600 }}>
              <Calendar size={14} strokeWidth={2} color={colors.primary} aria-hidden="true" />
              Visit Date: {booking.bookingDate}
            </span>
          ) : null}
          {booking.timeSlot?.startTime ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1], fontWeight: 600 }}>
              <Clock size={14} strokeWidth={2} color={colors.primary} aria-hidden="true" />
              Expected Arrival: {booking.timeSlot.startTime}
              {booking.timeSlot.endTime ? ` – ${booking.timeSlot.endTime}` : ''}
            </span>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
};
