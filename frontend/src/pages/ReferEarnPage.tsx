import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Copy, Gift, Share2, Users } from 'lucide-react';
import api from '../api/client';
import { tokens } from '../theme/tokens';
import {
  Button,
  Card,
  EmptyState,
  SkeletonCard,
  useToast,
} from '../components/ui';

export const ReferEarnPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inviteInfo, setInviteInfo] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  const loadInvite = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get('/invites/my-info');
      if (res.data?.success) {
        setInviteInfo(res.data.data || res.data);
      } else {
        setErrorMsg('Unable to load your invite code.');
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load referral details. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInvite();
  }, [loadInvite]);

  const referralCode = inviteInfo?.referralCode || inviteInfo?.invite?.referralCode || 'VITLOJAS';
  const shareMessage =
    inviteInfo?.shareMessage ||
    `Book verified home healthcare & doorstep blood tests on VITLOJAS — Your Health, Our Care. Use my invite code: ${referralCode}`;
  const successfulReferrals =
    inviteInfo?.totalInvited ?? inviteInfo?.stats?.totalReferred ?? inviteInfo?.totalInvites ?? 0;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopied(true);
      toast.success('Invite code copied to clipboard.');
      setTimeout(() => setCopied(false), 2500);
      api.post('/invites/track-share', { channel: 'COPY_CODE' }).catch(() => {});
    } catch (_) {
      toast.error('Could not copy automatically. Please copy the code manually.');
    }
  };

  const handleShare = async () => {
    api.post('/invites/track-share', { channel: 'WEB_SHARE' }).catch(() => {});
    if (navigator.share) {
      try {
        await navigator.share({ title: 'VITLOJAS Healthcare', text: shareMessage });
        return;
      } catch (_) {}
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareMessage)}`, '_blank');
  };

  return (
    <div className="vit-page vit-page--narrow">
      <div
        className="vit-page-header"
        style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}
      >
        <button
          type="button"
          className="ui-icon-btn"
          aria-label="Back to menu"
          onClick={() => navigate('/customer/menu')}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div>
          <h1 className="vit-h1">Refer and earn</h1>
          <p className="vit-subtitle">
            Share Vitlojas home healthcare with family and friends
          </p>
        </div>
      </div>

      {loading ? (
        <SkeletonCard lines={4} />
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load invite code"
          description={errorMsg}
          actionLabel="Try again"
          onAction={loadInvite}
        />
      ) : (
        <Card padding="lg" style={{ textAlign: 'center' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: tokens.radius.lg,
              backgroundColor: tokens.colors.primaryLight,
              color: tokens.colors.primary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: `0 auto ${tokens.spacing[4]}`,
            }}
          >
            <Gift size={28} aria-hidden="true" />
          </div>

          <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[2] }}>
            Invite friends to Vitlojas
          </h2>
          <p
            style={{
              fontSize: tokens.fontSize.sm,
              color: tokens.colors.textMuted,
              lineHeight: 1.55,
              maxWidth: '460px',
              margin: `0 auto ${tokens.spacing[6]}`,
            }}
          >
            Share your personal code so loved ones can book verified physiotherapists, elder caregivers, and home laboratory sample collection.
          </p>

          <div
            style={{
              backgroundColor: tokens.colors.surfaceSubtle,
              border: `1.5px dashed ${tokens.colors.primary}`,
              borderRadius: tokens.radius.lg,
              padding: tokens.spacing[4],
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: tokens.spacing[3],
              marginBottom: tokens.spacing[4],
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div className="vit-eyebrow">Your personal invite code</div>
              <div
                style={{
                  fontSize: tokens.fontSize.xl,
                  fontWeight: 700,
                  color: tokens.colors.text,
                  letterSpacing: '0.06em',
                  marginTop: '2px',
                }}
              >
                {referralCode}
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopy}
              leftIcon={
                copied ? (
                  <CheckCircle2 size={15} color={tokens.colors.successText} aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )
              }
            >
              {copied ? 'Copied' : 'Copy code'}
            </Button>
          </div>

          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            onClick={handleShare}
            leftIcon={<Share2 size={17} aria-hidden="true" />}
          >
            Share invite link
          </Button>

          <div
            style={{
              marginTop: tokens.spacing[6],
              paddingTop: tokens.spacing[4],
              borderTop: `1px solid ${tokens.colors.border}`,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: tokens.spacing[2],
              fontSize: tokens.fontSize.sm,
              color: tokens.colors.textSecondary,
              fontWeight: 600,
            }}
          >
            <Users size={16} color={tokens.colors.primary} aria-hidden="true" />
            <span>Successful referrals: {successfulReferrals}</span>
          </div>
        </Card>
      )}
    </div>
  );
};

export default ReferEarnPage;
