import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { ProviderProfile } from '../types';
import { formatProviderName, formatCategoryName } from '../utils/nameUtils';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { Badge, Button, Card, EmptyState, SkeletonCard } from '../components/ui';
import { colors, fontSize, spacing } from '../theme/tokens';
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
  const rawCat = formatCategoryName(provider.category?.name);
  const roleSubtitle = /specialist$/i.test(rawCat) ? rawCat : `${rawCat} Specialist`;
  const sessionFee =
    provider.category?.slug === 'physiotherapy'
      ? 450
      : provider.category?.slug === 'occupational-therapy'
      ? 550
      : provider.chargesPerSession || 450;

  return (
    <div className="vit-page vit-page--narrow">
      <div style={{ marginBottom: spacing[2] }}>
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} />} onClick={() => navigate('/providers')}>
          All Specialists
        </Button>
      </div>

      {/* Header Summary Card */}
      <Card padding="md" style={{ marginBottom: spacing[3] }}>
        <div className="vit-provider-hero" style={{ gap: spacing[4] }}>
          <div className="vit-provider-hero__identity" style={{ gap: spacing[4] }}>
            <div className="vit-provider-hero__media" style={{ width: '112px', height: '112px' }}>
              {getProviderPhotoUrl(provider.photo) && !photoFailed ? (
                <img
                  src={getProviderPhotoUrl(provider.photo)!}
                  alt={displayName}
                  className="vit-provider-hero__img"
                  onError={() => setPhotoFailed(true)}
                />
              ) : (
                <span style={{ fontSize: fontSize['2xl'], fontWeight: 800 }}>
                  {displayName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: '2px' }}>
                <h1 className="vit-h1" style={{ fontSize: fontSize.xl, margin: 0 }}>{displayName}</h1>
                <ShieldCheck size={18} strokeWidth={2} color={colors.success} aria-label="Verified professional" />
              </div>

              <p style={{ color: colors.primary, fontWeight: 700, fontSize: fontSize.sm, margin: `0 0 ${spacing[1]} 0` }}>
                {roleSubtitle}
              </p>

              <div style={{ display: 'flex', gap: spacing[3], flexWrap: 'wrap', fontSize: fontSize.xs, color: colors.textMuted, marginBottom: spacing[2] }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Award size={14} strokeWidth={2} aria-hidden="true" />
                  {provider.qualification}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={14} strokeWidth={2} aria-hidden="true" />
                  {provider.experienceYears} Years Experience
                </span>
              </div>

              <Badge variant="success" icon={<Home size={12} strokeWidth={2} aria-hidden="true" />}>
                Home Visit Available
              </Badge>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: spacing[2] }}>
            <div>
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 600 }}>Session Fee</div>
              <div style={{ fontSize: fontSize.xl, fontWeight: 800, color: colors.primary, lineHeight: 1.1 }}>
                ₹{sessionFee}
              </div>
            </div>
            <Button
              variant="primary"
              size="sm"
              rightIcon={<ArrowRight size={15} strokeWidth={2} />}
              onClick={() => navigate('/book?mode=HOME_VISIT')}
            >
              Book Home Visit
            </Button>
          </div>
        </div>
      </Card>

      <div className="vit-grid--split" style={{ gap: spacing[3], alignItems: 'stretch' }}>
        {/* Left: About */}
        <Card padding="sm">
          <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[1] }}>About Professional</h2>
          <p style={{ color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 1.5, margin: 0 }}>
            {provider.bio ||
              'Certified healthcare specialist focused on restoring patient health, mobility, and comfort through personalized therapeutic home care.'}
          </p>
        </Card>

        {/* Right: Working Hours Schedule */}
        <Card padding="sm">
          <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[1] }}>Working Hours</h2>
          <div>
            {provider.workingHours && provider.workingHours.length > 0 ? (
              provider.workingHours.map((w, idx) => (
                <div key={idx} className="vit-kv-row" style={{ padding: '6px 0' }}>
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
      </div>
    </div>
  );
};
