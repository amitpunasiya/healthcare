import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { getApiBaseUrl } from '../api/client';
import { Button, Card, Input, Select, focusFirstInvalidField } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { Trash2, AlertTriangle, CheckCircle2, ShieldCheck, ArrowLeft, Send, Lock } from 'lucide-react';

const API_BASE_URL = getApiBaseUrl();

const LEAVE_REASONS = [
  { value: 'No longer need service', label: 'No longer need healthcare service' },
  { value: 'Moving to another city', label: 'Moving to another city / state' },
  { value: 'Privacy concerns', label: 'Privacy concerns' },
  { value: 'Created duplicate account', label: 'Created duplicate account' },
  { value: 'Other', label: 'Other' },
];

export const DeleteAccountPage: React.FC = () => {
  const navigate = useNavigate();
  const requestFormRef = useRef<HTMLFormElement>(null);
  const verifyFormRef = useRef<HTMLFormElement>(null);

  const [step, setStep] = useState<'REQUEST' | 'VERIFY' | 'SUCCESS'>('REQUEST');
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [reason, setReason] = useState('No longer need service');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [maskedTarget, setMaskedTarget] = useState('');
  const [referenceId, setReferenceId] = useState('');

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!identifier.trim()) {
      setFieldErrors({ identifier: 'Enter your registered 10-digit mobile number or Gmail address.' });
      window.setTimeout(() => focusFirstInvalidField(requestFormRef.current, ['identifier']), 0);
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/auth/public-deletion-request`, {
        identifier: identifier.trim(),
      });

      if (res.data.success) {
        setMaskedTarget(res.data.target || identifier);
        setStep('VERIFY');
      } else {
        setErrorMsg(res.data.message || 'Unable to process deletion request.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Server error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!otp.trim() || otp.trim().length < 4) {
      setFieldErrors({ otp: 'Enter the verification code sent to your contact.' });
      window.setTimeout(() => focusFirstInvalidField(verifyFormRef.current, ['otp']), 0);
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/auth/public-deletion-confirm`, {
        identifier: identifier.trim(),
        otp: otp.trim(),
        reason,
      });

      if (res.data.success) {
        setReferenceId(res.data.referenceId || `VTL-DEL-${Date.now().toString(36).toUpperCase()}`);
        setStep('SUCCESS');
      } else {
        setErrorMsg(res.data.message || 'Verification failed.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Deletion failed. Check your verification code and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '680px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing[3],
          flexWrap: 'wrap',
          marginBottom: spacing[4],
        }}
      >
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} strokeWidth={2} />} onClick={() => navigate('/')}>
          Return to Vitlojas
        </Button>
        <Link
          to="/privacy"
          style={{ color: colors.primary, fontSize: fontSize.sm, fontWeight: 700, textDecoration: 'none' }}
        >
          Privacy Policy
        </Link>
      </div>

      <div className="vit-page-header vit-page-header--center">
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '52px',
            height: '52px',
            borderRadius: radius.md,
            backgroundColor: colors.dangerBg,
            border: `1px solid ${colors.dangerBorder}`,
            color: colors.dangerText,
            marginBottom: spacing[3],
          }}
        >
          <Trash2 size={24} strokeWidth={2} aria-hidden="true" />
        </div>
        <h1 className="vit-h1">Delete Your Vitlojas Account</h1>
        <p className="vit-subtitle" style={{ fontSize: fontSize.sm }}>
          Public Account &amp; Personal Data Deletion Portal (Google Play &amp; Privacy Regulation Compliant)
        </p>
      </div>

      {/* Informational Disclosure Card */}
      <Card padding="md" variant="subtle" style={{ marginBottom: spacing[6] }}>
        <h2
          style={{
            margin: `0 0 ${spacing[3]} 0`,
            fontSize: fontSize.base,
            fontWeight: 700,
            color: colors.text,
            display: 'flex',
            alignItems: 'center',
            gap: spacing[2],
          }}
        >
          <ShieldCheck size={18} strokeWidth={2} color={colors.primary} aria-hidden="true" />
          <span>What happens when you delete your account</span>
        </h2>
        <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: fontSize.sm, lineHeight: 1.65, color: colors.textSecondary }}>
          <li>
            <strong>Permanently Purged Immediately:</strong> Full name, phone number, email address, saved addresses, emergency contacts, profile photo, location history, and Firebase notification tokens.
          </li>
          <li>
            <strong>Practitioner Records:</strong> Professional certificates, government IDs, and selfie verification documents are unlinked and permanently deleted.
          </li>
          <li>
            <strong>Statutory Financial Ledger Retention:</strong> Past booking invoices, payment transaction IDs, and settlement records are retained in an anonymized state for up to 8 years under Section 44AA of the Indian Income Tax Act and GST regulations.
          </li>
          <li>
            <strong>Active Bookings:</strong> Accounts with an active booking cannot be deleted until the appointment completes or is cancelled.
          </li>
        </ul>
      </Card>

      {errorMsg ? (
        <div
          role="alert"
          style={{
            backgroundColor: colors.dangerBg,
            border: `1px solid ${colors.dangerBorder}`,
            color: colors.dangerText,
            padding: `${spacing[3]} ${spacing[4]}`,
            borderRadius: radius.sm,
            marginBottom: spacing[4],
            fontSize: fontSize.sm,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: spacing[2],
          }}
        >
          <AlertTriangle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {step === 'REQUEST' ? (
        <form ref={requestFormRef} onSubmit={handleRequestOtp} noValidate>
          <Card padding="lg">
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
              <Input
                name="identifier"
                label="Registered Mobile Number or Email"
                type="text"
                required
                value={identifier}
                error={fieldErrors.identifier}
                helperText="Enter the mobile number or Gmail ID used to register on Vitlojas."
                placeholder="e.g. 9876543210 or yourname@gmail.com"
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (fieldErrors.identifier) setFieldErrors({});
                }}
                onBlur={() => {
                  if (!identifier.trim()) {
                    setFieldErrors({ identifier: 'Enter your registered 10-digit mobile number or Gmail address.' });
                  }
                }}
              />

              <Select
                label="Reason for Leaving (Optional)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                options={LEAVE_REASONS}
              />

              <Button
                type="submit"
                variant="danger"
                size="lg"
                fullWidth
                loading={loading}
                loadingText="Sending Code..."
                leftIcon={<Send size={16} strokeWidth={2} />}
              >
                Send Deletion Verification Code
              </Button>
            </div>
          </Card>
        </form>
      ) : null}

      {step === 'VERIFY' ? (
        <form ref={verifyFormRef} onSubmit={handleConfirmDeletion} noValidate>
          <Card padding="lg">
            <div style={{ textAlign: 'center', marginBottom: spacing[4] }}>
              <Lock size={28} strokeWidth={2} color={colors.primary} style={{ margin: `0 auto ${spacing[2]}` }} aria-hidden="true" />
              <h2 className="vit-h2" style={{ fontSize: fontSize.lg }}>
                Enter 6-Digit Verification Code
              </h2>
              <p style={{ margin: 0, fontSize: fontSize.sm, color: colors.textMuted }}>
                We sent a confirmation code to <strong>{maskedTarget}</strong>.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
              <Input
                name="otp"
                label="Verification Code"
                type="text"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                error={fieldErrors.otp}
                placeholder="123456"
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '');
                  setOtp(clean);
                  if (fieldErrors.otp && clean.length >= 4) setFieldErrors({});
                }}
                style={{ textAlign: 'center', letterSpacing: '0.35em', fontSize: fontSize.xl, fontWeight: 800 }}
              />

              <Button
                type="submit"
                variant="danger"
                size="lg"
                fullWidth
                loading={loading}
                loadingText="Deleting Account..."
                leftIcon={<Trash2 size={16} strokeWidth={2} />}
              >
                Permanently Delete My Account &amp; Data
              </Button>

              <Button
                type="button"
                variant="secondary"
                fullWidth
                disabled={loading}
                onClick={() => {
                  setStep('REQUEST');
                  setOtp('');
                  setFieldErrors({});
                  setErrorMsg('');
                }}
              >
                Back / Use Different Contact
              </Button>
            </div>
          </Card>
        </form>
      ) : null}

      {step === 'SUCCESS' ? (
        <Card padding="lg" style={{ textAlign: 'center', borderColor: colors.successBorder, backgroundColor: colors.successBg }}>
          <CheckCircle2 size={44} strokeWidth={2} color={colors.success} style={{ margin: `0 auto ${spacing[3]}` }} aria-hidden="true" />
          <h2 className="vit-h2" style={{ color: colors.successText }}>Account Successfully Deleted</h2>
          <p style={{ color: colors.textSecondary, fontSize: fontSize.sm, lineHeight: 1.6, margin: `0 0 ${spacing[4]} 0` }}>
            Your Vitlojas account, personal details, contact information, profile photos, and notification tokens have been permanently removed from our active systems.
          </p>

          <Card padding="sm" style={{ marginBottom: spacing[4] }}>
            <span style={{ display: 'block', fontSize: fontSize.xs, color: colors.textMuted, textTransform: 'uppercase' }}>
              Deletion Reference ID
            </span>
            <strong style={{ fontSize: fontSize.lg, color: colors.text, letterSpacing: '0.04em' }}>
              {referenceId}
            </strong>
          </Card>

          <Button variant="primary" size="lg" onClick={() => navigate('/')}>
            Return to Homepage
          </Button>
        </Card>
      ) : null}
    </div>
  );
};
