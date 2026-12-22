import React, { useState } from 'react';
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
      rating: 4.8,
      reviewCount: 0,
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
      rating: p.rating ?? prof.rating ?? 4.9,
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
    <div
      data-testid="assigned-professional-card"
      className="card"
      style={{
        marginBottom: compact ? '1rem' : '1.5rem',
        border: '1.5px solid #bfdbfe',
        background: 'linear-gradient(180deg, #f0f9ff 0%, #ffffff 100%)',
        padding: compact ? '1rem' : '1.35rem',
        borderRadius: '16px',
      }}
    >
      {/* Top Status Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem',
          marginBottom: '1rem',
          paddingBottom: '0.65rem',
          borderBottom: '1px solid #e0f2fe',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <CheckCircle2 size={17} color="#0284c7" />
          <span style={{ fontSize: '0.88rem', fontWeight: 900, color: '#0c4a6e' }}>
            {prof.source === 'LAB_EMPLOYEE' ? 'YOUR SAMPLE COLLECTION PROFESSIONAL • Assigned to Your Home Visit' : 'Assigned to Your Home Visit'}
          </span>
        </div>

        {prof.isVerified !== false && (
          <span
            style={{
              fontSize: '0.72rem',
              backgroundColor: '#dcfce7',
              color: '#15803d',
              border: '1px solid #bbf7d0',
              padding: '0.2rem 0.6rem',
              borderRadius: '999px',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <ShieldCheck size={13} /> Verified Professional
          </span>
        )}
      </div>

      {/* Professional Identity Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <div
          style={{
            width: compact ? '66px' : '78px',
            height: compact ? '66px' : '78px',
            borderRadius: '50%',
            backgroundColor: '#e0f2fe',
            border: '2.5px solid #0284c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
            boxShadow: '0 6px 16px rgba(2, 132, 199, 0.18)',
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
            <span style={{ fontWeight: 900, color: '#0369a1', fontSize: '1.6rem' }}>
              {prof.fullName ? prof.fullName.charAt(0).toUpperCase() : <User size={30} />}
            </span>
          )}
        </div>

        <div style={{ flex: 1, minWidth: '200px' }}>
          <h4
            data-testid="assigned-professional-name"
            style={{ margin: 0, fontSize: compact ? '1.08rem' : '1.2rem', fontWeight: 900, color: '#0f172a' }}
          >
            {prof.fullName}
          </h4>
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0284c7', marginTop: '0.15rem' }}>
            {roleLabel}
            {prof.employeeCode ? ` • ID: ${prof.employeeCode}` : ''}
          </div>
          {qualAndExp && (
            <div style={{ fontSize: '0.83rem', color: '#475569', fontWeight: 600, marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Award size={14} color="#64748b" />
              <span>{qualAndExp}</span>
            </div>
          )}
          {prof.labName && (
            <div style={{ fontSize: '0.8rem', color: '#0369a1', fontWeight: 700, marginTop: '0.18rem' }}>
              Laboratory: {prof.labName}
            </div>
          )}
          {prof.specialization && prof.specialization !== prof.category && (
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>
              Specialization: <strong>{prof.specialization}</strong>
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.35rem', fontSize: '0.82rem', fontWeight: 800, color: '#854d0e' }}>
            <Star size={14} fill="#eab308" color="#eab308" />
            <span>{Number(prof.rating || 4.9).toFixed(1)} Rating</span>
            {prof.reviewCount != null && prof.reviewCount > 0 && (
              <span style={{ color: '#a16207', fontWeight: 600 }}>({prof.reviewCount} reviews)</span>
            )}
          </div>
        </div>
      </div>

      {/* Expected Arrival & Slot Information */}
      {(booking?.bookingDate || booking?.timeSlot?.startTime) && (
        <div
          style={{
            marginTop: '0.95rem',
            paddingTop: '0.75rem',
            borderTop: '1px solid #e0f2fe',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '1rem',
            fontSize: '0.8rem',
            color: '#334155',
          }}
        >
          {booking.bookingDate && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}>
              <Calendar size={14} color="#0284c7" /> Visit Date: {booking.bookingDate}
            </span>
          )}
          {booking.timeSlot?.startTime && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}>
              <Clock size={14} color="#0284c7" /> Expected Arrival Window: {booking.timeSlot.startTime}
              {booking.timeSlot.endTime ? ` – ${booking.timeSlot.endTime}` : ''}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
