import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Gift, Copy, CheckCircle2, Share2, Users } from 'lucide-react';
import api from '../api/client';

export const ReferEarnPage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [inviteInfo, setInviteInfo] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const loadInvite = async () => {
      try {
        const res = await api.get('/invites/my-info');
        if (res.data?.success) {
          setInviteInfo(res.data.data || res.data);
        }
      } catch (err) {
        console.error('Failed to load referral info:', err);
      } finally {
        setLoading(false);
      }
    };
    loadInvite();
  }, []);

  const referralCode = inviteInfo?.referralCode || inviteInfo?.invite?.referralCode || 'VITLOJAS';
  const shareMessage =
    inviteInfo?.shareMessage ||
    `Book verified home healthcare & doorstep blood tests on VITLOJAS — Your Health, Our Care. Use my invite code: ${referralCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      api.post('/invites/track-share', { channel: 'COPY_CODE' }).catch(() => {});
    } catch (_) {}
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
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 64px)', padding: '1.5rem 1rem 5rem' }}>
      <div style={{ maxWidth: '640px', margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            onClick={() => navigate('/customer/menu')}
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Refer & Earn</h1>
            <p style={{ fontSize: '0.8rem', color: '#64748b', margin: 0 }}>Share Vitlojas trusted doorstep healthcare with family & friends</p>
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            border: '1px solid #e2e8f0',
            padding: '1.75rem',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: '60px',
              height: '60px',
              borderRadius: '18px',
              backgroundColor: '#f3e8ff',
              color: '#9333ea',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1rem',
            }}
          >
            <Gift size={30} />
          </div>

          <h2 style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: '0 0 0.4rem' }}>
            Invite Friends to VITLOJAS
          </h2>
          <p style={{ fontSize: '0.88rem', color: '#64748b', lineHeight: 1.5, maxWidth: '460px', margin: '0 auto 1.25rem' }}>
            Help your loved ones in Indore access verified physiotherapists, elder caregivers, and doorstep laboratory tests.
          </p>

          {loading ? (
            <div style={{ padding: '1rem', color: '#64748b' }}>Loading your invite code...</div>
          ) : (
            <>
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1.5px dashed #9333ea',
                  borderRadius: '14px',
                  padding: '1rem 1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  marginBottom: '1rem',
                }}
              >
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                    Your Personal Invite Code
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#0f172a', letterSpacing: '0.06em' }}>
                    {referralCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="btn btn-outline btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 800, borderRadius: '10px' }}
                >
                  {copied ? <CheckCircle2 size={15} color="#16a34a" /> : <Copy size={15} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleShare}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  fontWeight: 800,
                  borderRadius: '12px',
                  padding: '0.85rem',
                }}
              >
                <Share2 size={17} /> Share Invite Link
              </button>

              <div
                style={{
                  marginTop: '1.25rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid #f1f5f9',
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '2rem',
                  fontSize: '0.84rem',
                  color: '#475569',
                  fontWeight: 700,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Users size={15} color="#0284c7" /> Successful Referrals: {inviteInfo?.totalInvited ?? inviteInfo?.stats?.totalReferred ?? inviteInfo?.totalInvites ?? 0}
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
