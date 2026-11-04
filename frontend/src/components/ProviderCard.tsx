import React, { useState } from 'react';
import { ShieldCheck, Star, MapPin, User, Eye, ArrowRight } from 'lucide-react';
import { formatProviderName, formatCategoryName } from '../utils/nameUtils';
import { getProviderPhotoUrl } from '../utils/photoUtils';

export interface ProviderCardProps {
  provider: {
    providerId: string;
    profileId?: string;
    fullName: string;
    photo?: string | null;
    qualification?: string;
    experienceYears?: number;
    experienceText?: string;
    rating?: number;
    reviewCount?: number;
    distanceKm?: number;
    distanceText?: string;
    isAvailable?: boolean;
    availabilityStatus?: string;
    isVerified?: boolean;
    verificationStatus?: string;
    category?: any;
    gender?: string;
    chargesPerSession?: number;
    servicesOffered?: any[];
    bio?: string;
  };
  isSelected?: boolean;
  onSelect?: () => void;
  onViewProfile?: () => void;
  actionLabel?: string;
  price?: number;
}

export const ProviderCard: React.FC<ProviderCardProps> = ({
  provider,
  isSelected = false,
  onSelect,
  onViewProfile,
  actionLabel = 'Select Specialist',
  price,
}) => {
  const [imgError, setImgError] = useState(false);

  const photoSrc = !imgError ? getProviderPhotoUrl(provider.photo) : null;
  const isAvailable = provider.isAvailable ?? true;
  const categoryName = typeof provider.category === 'object' ? provider.category?.name : provider.category;
  const ratingValue = provider.rating !== undefined ? Number(provider.rating).toFixed(1) : '5.0';
  const reviewsCount = provider.reviewCount || 0;

  return (
    <div
      className="card card-hover"
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '20px',
        padding: '1.25rem',
        border: `2px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}`,
        boxShadow: isSelected ? '0 8px 24px rgba(2, 132, 199, 0.16)' : '0 2px 8px rgba(0, 0, 0, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '1rem',
        transition: 'all 0.2s ease',
      }}
    >
      {/* Top Header: Avatar + Main Info */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}>
        {/* Profile Avatar */}
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: 'var(--primary-light)',
            border: '2px solid #0284c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
            boxShadow: '0 4px 10px rgba(2, 132, 199, 0.15)',
          }}
        >
          {photoSrc ? (
            <img
              src={photoSrc}
              alt={formatProviderName(provider.fullName)}
              onError={() => setImgError(true)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '100%',
                height: '100%',
                color: 'var(--primary)',
                fontWeight: 800,
                fontSize: '1.4rem',
              }}
            >
              {provider.fullName ? provider.fullName.charAt(0).toUpperCase() : <User size={28} />}
            </div>
          )}
        </div>

        {/* Info Column */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <h4
              style={{
                fontWeight: 800,
                fontSize: '1.05rem',
                margin: 0,
                color: 'var(--text-main)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {formatProviderName(provider.fullName)}
            </h4>
            <span
              style={{
                fontSize: '0.65rem',
                backgroundColor: '#dcfce7',
                color: '#15803d',
                padding: '0.15rem 0.45rem',
                borderRadius: '6px',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.2rem',
              }}
            >
              <ShieldCheck size={11} /> VERIFIED ✓
            </span>
          </div>

          {categoryName && (
            <div style={{ fontSize: '0.8rem', color: '#0369a1', fontWeight: 700, marginTop: '0.15rem' }}>
              {formatCategoryName(categoryName)}
            </div>
          )}

          <div
            style={{
              fontSize: '0.78rem',
              color: 'var(--text-muted)',
              marginTop: '0.15rem',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {provider.qualification || 'Certified Healthcare Specialist'}
          </div>
        </div>
      </div>

      {/* Badges and Metadata Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem',
          padding: '0.6rem 0.8rem',
          backgroundColor: '#f8fafc',
          borderRadius: '12px',
          fontSize: '0.8rem',
        }}
      >
        {/* Rating */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
          <Star size={13} fill="#f59e0b" color="#f59e0b" />
          <span style={{ fontWeight: 800, color: '#92400e' }}>{ratingValue}</span>
          <span style={{ color: '#b45309', fontSize: '0.72rem' }}>({reviewsCount})</span>
        </div>

        {/* Experience */}
        <div style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.75rem' }}>
          {provider.experienceText || (provider.experienceYears ? `${provider.experienceYears}+ Yrs Exp` : 'Specialist')}
        </div>

        {/* Distance */}
        {provider.distanceKm !== undefined ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: '#0284c7', fontWeight: 700, fontSize: '0.75rem' }}>
            <MapPin size={12} />
            <span>{provider.distanceKm} km</span>
          </div>
        ) : null}

        {/* Availability */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            fontSize: '0.72rem',
            fontWeight: 800,
            color: isAvailable ? '#15803d' : '#64748b',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: isAvailable ? '#16a34a' : '#94a3b8',
            }}
          />
          <span>{isAvailable ? 'Available' : 'Offline'}</span>
        </div>
      </div>

      {/* Action Buttons Row */}
      <div style={{ display: 'grid', gridTemplateColumns: onViewProfile ? '1fr 1.3fr' : '1fr', gap: '0.65rem' }}>
        {onViewProfile && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onViewProfile();
            }}
            className="btn btn-outline btn-sm"
            style={{
              padding: '0.6rem 0.5rem',
              borderRadius: '10px',
              fontWeight: 700,
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.35rem',
            }}
          >
            <Eye size={14} /> View Profile
          </button>
        )}

        {onSelect && (
          <button
            type="button"
            disabled={!isAvailable}
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className={isSelected ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            style={{
              backgroundColor: isSelected ? 'var(--primary)' : isAvailable ? '#e0f2fe' : '#f1f5f9',
              color: isSelected ? '#ffffff' : isAvailable ? '#0369a1' : '#94a3b8',
              borderColor: isSelected ? 'var(--primary)' : isAvailable ? '#bae6fd' : '#e2e8f0',
              padding: '0.6rem 0.5rem',
              borderRadius: '10px',
              fontWeight: 800,
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.35rem',
              cursor: isAvailable ? 'pointer' : 'not-allowed',
            }}
          >
            <span>{actionLabel}</span>
            <ArrowRight size={14} />
          </button>
        )}
      </div>
    </div>
  );
};
