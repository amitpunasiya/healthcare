import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { ProviderProfile } from '../types';
import { formatProviderName, formatCategoryName } from '../utils/nameUtils';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { Badge, Button, Card, EmptyState, SkeletonCard } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { ShieldCheck, Clock, Award, ArrowLeft, ArrowRight, Home } from 'lucide-react';

export const ProviderProfilePage: React.FC = () => {
  const { providerId } = useParams<{ providerId: string }>();
  const [provider, setProvider] = useState<ProviderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const navigate = useNavigate();

  const fetchProfile = useCallback(async () => {
    if (!providerId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get(`/providers/${providerId}`);
      if (res.data?.success && res.data.provider) {
        setProvider(res.data.provider);
      } else {
        setProvider(null);
      }
    } catch (err: any) {
      console.error('Failed to load provider profile', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load professional profile. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [providerId]);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  if (loading) {
    return (
      <div className="vit-page vit-page--narrow">
        <SkeletonCard lines={4} />
        <div className="vit-grid--split" style={{ marginTop: spacing[6] }}>
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="error"
          title="Could not load professional profile"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchProfile()}
          secondaryActionLabel="Back to Specialists"
          onSecondaryAction={() => navigate('/providers')}
        />
      </div>
    );
  }

  if (!provider) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="empty"
          title="Profile not found"
          description="This provider profile is unavailable or pending verification."
          actionLabel="Browse Specialists"
          onAction={() => navigate('/providers')}
        />
      </div>
    );
  }

  const displayName = formatProviderName(provider.fullName);
  const sessionFee =
    provider.category?.slug === 'physiotherapy'
      ? 450
      : provider.category?.slug === 'occupational-therapy'
      ? 550
      : provider.chargesPerSession || 450;

  return (
    <div className="vit-page vit-page--narrow">
      <div style={{ marginBottom: spacing[4] }}>
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} />} onClick={() => navigate('/providers')}>
          All Specialists
        </Button>
      </div>

      {/* Header Summary Card */}
      <Card padding="lg" style={{ marginBottom: spacing[6] }}>
        <div
          style={{
            display: 'flex',
            gap: spacing[6],
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', gap: spacing[4], flexWrap: 'wrap', alignItems: 'center', flex: 1, minWidth: '240px' }}>
            {getProviderPhotoUrl(provider.photo) && !photoFailed ? (
              <img
                src={getProviderPhotoUrl(provider.photo)!}
                alt={displayName}
                onError={() => setPhotoFailed(true)}
                style={{
                  width: '84px',
                  height: '84px',
                  borderRadius: radius.full,
                  objectFit: 'cover',
                  border: `1px solid ${colors.border}`,
                  flexShrink: 0,
                }}
              />
            ) : (
              <div
                style={{
                  width: '84px',
                  height: '84px',
                  borderRadius: radius.full,
                  backgroundColor: colors.primaryLight,
                  color: colors.primary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: fontSize['2xl'],
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {displayName.charAt(0)}
              </div>
            )}

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: spacing[1] }}>
                <h1 className="vit-h1" style={{ fontSize: fontSize.xl, margin: 0 }}>{displayName}</h1>
                <ShieldCheck size={20} strokeWidth={2} color={colors.success} aria-label="Verified professional" />
              </div>

              <p style={{ color: colors.primary, fontWeight: 700, fontSize: fontSize.base, margin: `0 0 ${spacing[2]} 0` }}>
                {formatCategoryName(provider.category?.name)} Specialist
              </p>

              <div style={{ display: 'flex', gap: spacing[4], flexWrap: 'wrap', fontSize: fontSize.sm, color: colors.textMuted }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
                  <Award size={16} strokeWidth={2} aria-hidden="true" />
                  {provider.qualification}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
                  <Clock size={16} strokeWidth={2} aria-hidden="true" />
                  {provider.experienceYears} Years Clinical Experience
                </span>
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'left' }}>
            <div style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 600 }}>Session Fee</div>
            <div style={{ fontSize: fontSize['2xl'], fontWeight: 800, color: colors.primary, lineHeight: 1.1 }}>
              ₹{sessionFee}
            </div>
          </div>
        </div>
      </Card>

      <div className="vit-grid--split">
        {/* Bio & Services Offered */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          <Card padding="md">
            <h2 className="vit-h2" style={{ fontSize: fontSize.lg }}>About Professional</h2>
            <p style={{ color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 1.6, margin: 0 }}>
              {provider.bio ||
                'Certified healthcare specialist focused on restoring patient health, mobility, and comfort through personalized therapeutic home care.'}
            </p>
          </Card>

          <Card padding="md">
            <h2 className="vit-h2" style={{ fontSize: fontSize.lg }}>Services Offered</h2>
            {provider.servicesOffered && provider.servicesOffered.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
                {provider.servicesOffered.map((srv) => (
                  <div
                    key={srv._id}
                    style={{
                      padding: spacing[3],
                      backgroundColor: colors.surfaceSubtle,
                      borderRadius: radius.sm,
                      border: `1px solid ${colors.border}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: spacing[3],
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <h3 style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text, margin: 0 }}>
                        {srv.name}
                      </h3>
                      <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: `${spacing[1]} 0 0 0` }}>
                        {srv.durationMinutes} mins session
                      </p>
                    </div>
                    <Button variant="primary" size="sm" onClick={() => navigate(`/book/${srv._id}`)}>
                      Book Service
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: 0 }}>
                All category sub-services available.
              </p>
            )}
          </Card>
        </div>

        {/* Working Hours & Delivery Options */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          <Card padding="md">
            <h2 className="vit-h2" style={{ fontSize: fontSize.lg }}>Working Hours Schedule</h2>
            <div>
              {provider.workingHours && provider.workingHours.length > 0 ? (
                provider.workingHours.map((w, idx) => (
                  <div key={idx} className="vit-kv-row">
                    <span style={{ fontWeight: 600, color: colors.text }}>{w.day}</span>
                    {w.available ? (
                      <span style={{ color: colors.successText, fontWeight: 600 }}>
                        {w.startTime} - {w.endTime}
                      </span>
                    ) : (
                      <span style={{ color: colors.textMuted }}>Closed</span>
                    )}
                  </div>
                ))
              ) : (
                <p style={{ fontSize: fontSize.sm, color: colors.textMuted, margin: 0 }}>
                  Schedule details not published.
                </p>
              )}
            </div>
          </Card>

          <Card padding="md">
            <h2 className="vit-h2" style={{ fontSize: fontSize.lg }}>Delivery Options</h2>
            <div style={{ marginBottom: spacing[4] }}>
              <Badge variant="success" icon={<Home size={13} strokeWidth={2} aria-hidden="true" />}>
                100% Home Visit Care Available
              </Badge>
            </div>

            <Button
              variant="primary"
              size="lg"
              fullWidth
              rightIcon={<ArrowRight size={18} strokeWidth={2} />}
              onClick={() => {
                const firstSrvId = provider.servicesOffered?.[0]?._id;
                if (firstSrvId) navigate(`/book/${firstSrvId}`);
                else navigate(`/services/${provider.category?.slug || 'physiotherapy'}`);
              }}
            >
              Book Home Visit
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
};
