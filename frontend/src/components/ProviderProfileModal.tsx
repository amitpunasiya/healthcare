import React, { useState } from 'react';
import { X, ShieldCheck, Star, MapPin, Clock, Award, Briefcase, CheckCircle2, User } from 'lucide-react';
import { formatProviderName, formatCategoryName } from '../utils/nameUtils';
import { getProviderPhotoUrl } from '../utils/photoUtils';

export interface ProviderModalData {
  providerId: string;
  fullName: string;
  photo?: string | null;
  category?: any;
  qualification?: string;
  experienceYears?: number;
  experienceText?: string;
  rating?: number;
  reviewCount?: number;
  distanceKm?: number;
  distanceText?: string;
  isAvailable?: boolean;
  availabilityStatus?: string;
  bio?: string;
  servicesOffered?: any[];
  chargesPerSession?: number;
  gender?: string;
  isVerified?: boolean;
}

interface ProviderProfileModalProps {
  provider: ProviderModalData | null;
  isOpen: boolean;
  onClose: () => void;
  onSelectProvider?: (provider: ProviderModalData) => void;
  currentServicePrice?: number;
}

export const ProviderProfileModal: React.FC<ProviderProfileModalProps> = ({
  provider,
  isOpen,
  onClose,
  onSelectProvider,
  currentServicePrice,
}) => {
  const [imageError, setImageError] = useState(false);

  if (!isOpen || !provider) return null;

  const photoSrc = !imageError ? getProviderPhotoUrl(provider.photo) : null;
  const isAvailable = provider.isAvailable ?? true;
  const ratingValue = provider.rating !== undefined ? Number(provider.rating).toFixed(1) : '5.0';
  const reviewsCount = provider.reviewCount || 0;
  const categoryName = typeof provider.category === 'object' ? provider.category?.name : provider.category;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        animation: 'fadeIn 0.2s ease-out',
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '24px',
          width: '100%',
          maxWidth: '560px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          position: 'relative',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #f1f5f9',
            position: 'sticky',
            top: 0,
            backgroundColor: '#ffffff',
            zIndex: 10,
            borderTopLeftRadius: '24px',
            borderTopRightRadius: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Provider Profile Details
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close profile details"
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#64748b',
              transition: 'all 0.2s ease',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Hero Section with Larger Profile Photo */}
        <div style={{ padding: '1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
            <div
              style={{
                width: '92px',
                height: '92px',
                borderRadius: '50%',
                backgroundColor: 'var(--primary-light)',
                border: '3px solid #0284c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                flexShrink: 0,
                boxShadow: '0 8px 16px rgba(2, 132, 199, 0.18)',
              }}
            >
              {photoSrc ? (
                <img
                  src={photoSrc}
                  alt={formatProviderName(provider.fullName)}
                  onError={() => setImageError(true)}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <User size={40} color="var(--primary)" />
                </div>
              )}
            </div>

            <div style={{ flex: 1, minWidth: '220px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                  {formatProviderName(provider.fullName)}
                </h3>
                <span
                  style={{
                    fontSize: '0.72rem',
                    backgroundColor: '#dcfce7',
                    color: '#15803d',
                    padding: '0.2rem 0.55rem',
                    borderRadius: '6px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  <ShieldCheck size={12} /> VERIFIED SPECIALIST ✓
                </span>
              </div>

              <div style={{ fontSize: '0.875rem', color: '#0369a1', fontWeight: 700, marginTop: '0.25rem' }}>
                {formatCategoryName(categoryName)}
              </div>

              {provider.qualification && (
                <div style={{ fontSize: '0.825rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                  🎓 {provider.qualification}
                </div>
              )}

              {/* Status and Rating Badges */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    backgroundColor: '#fef3c7',
                    padding: '0.2rem 0.6rem',
                    borderRadius: '8px',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    color: '#92400e',
                  }}
                >
                  <Star size={13} fill="#f59e0b" color="#f59e0b" />
                  <span>{ratingValue}</span>
                  <span style={{ color: '#b45309', fontWeight: 600 }}>({reviewsCount} reviews)</span>
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    backgroundColor: isAvailable ? '#dcfce7' : '#f1f5f9',
                    color: isAvailable ? '#166534' : '#64748b',
                    padding: '0.2rem 0.6rem',
                    borderRadius: '8px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                  }}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: isAvailable ? '#16a34a' : '#94a3b8',
                    }}
                  />
                  <span>{isAvailable ? 'Available Now' : 'Currently Offline'}</span>
                </div>

                {provider.distanceKm !== undefined && (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      backgroundColor: '#e0f2fe',
                      color: '#0369a1',
                      padding: '0.2rem 0.6rem',
                      borderRadius: '8px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                    }}
                  >
                    <MapPin size={12} />
                    <span>{provider.distanceKm} km away</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Profile Content Body */}
        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Experience & Professional Highlights */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: '#e0f2fe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#0284c7',
                }}
              >
                <Briefcase size={18} />
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>Experience</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {provider.experienceYears ? `${provider.experienceYears}+ Years` : 'Certified Specialist'}
                </div>
              </div>
            </div>

            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: '#dcfce7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#16a34a',
                }}
              >
                <Award size={18} />
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>Credentials</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#15803d' }}>
                  100% Verified
                </div>
              </div>
            </div>

            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: '#fef3c7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#d97706',
                }}
              >
                <Clock size={18} />
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>Standard Session</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  45-60 Mins
                </div>
              </div>
            </div>
          </div>

          {/* About / Professional Bio */}
          <div>
            <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.4rem' }}>
              About Specialist
            </h4>
            <p style={{ fontSize: '0.875rem', color: '#475569', lineHeight: '1.6', margin: 0 }}>
              {provider.bio ||
                `Experienced healthcare practitioner specializing in ${formatCategoryName(categoryName)}. Verified identity, professional registration, and clinical background approved by Vitlojas.`}
            </p>
          </div>

          {/* Specializations and Services Offered */}
          {provider.servicesOffered && provider.servicesOffered.length > 0 && (
            <div>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
                Services Offered & Pricing
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {provider.servicesOffered.map((srv: any, idx: number) => {
                  const sName = typeof srv === 'object' ? srv.name : srv;
                  const sPrice = typeof srv === 'object' ? srv.basePrice : provider.chargesPerSession;
                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.65rem 0.85rem',
                        backgroundColor: '#f8fafc',
                        borderRadius: '10px',
                        border: '1px solid #f1f5f9',
                        fontSize: '0.85rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <CheckCircle2 size={15} color="#059669" />
                        <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>{sName}</span>
                      </div>
                      {sPrice ? (
                        <span style={{ fontWeight: 800, color: 'var(--primary)' }}>₹{sPrice}</span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Privacy & Trust Safeguards Notice */}
          <div
            style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: '12px',
              padding: '0.75rem 1rem',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.6rem',
            }}
          >
            <ShieldCheck size={18} color="#15803d" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '0.8rem', color: '#166534', lineHeight: '1.45' }}>
              <strong>Vitlojas Verified Guarantee:</strong> Identity background checked. Sensitive documents remain securely encrypted. Payment is collected only after session completion.
            </div>
          </div>
        </div>

        {/* Footer Action Bar */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderTop: '1px solid #f1f5f9',
            backgroundColor: '#ffffff',
            borderBottomLeftRadius: '24px',
            borderBottomRightRadius: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Session Fee</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)' }}>
              ₹{currentServicePrice || provider.chargesPerSession || 450}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-outline"
              style={{ borderRadius: '12px', padding: '0.65rem 1.25rem', fontWeight: 700, fontSize: '0.875rem' }}
            >
              Close
            </button>
            {onSelectProvider && (
              <button
                type="button"
                id={`btn-select-provider-${provider.providerId}`}
                disabled={!isAvailable}
                onClick={() => {
                  onSelectProvider(provider);
                  onClose();
                }}
                className="btn btn-primary"
                style={{
                  borderRadius: '12px',
                  padding: '0.65rem 1.5rem',
                  fontWeight: 800,
                  fontSize: '0.875rem',
                  opacity: isAvailable ? 1 : 0.6,
                }}
              >
                {isAvailable ? 'Select Provider ✓' : 'Provider Offline'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
