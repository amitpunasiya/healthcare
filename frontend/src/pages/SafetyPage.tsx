import React, { useState, useEffect, useRef } from 'react';
import api from '../api/client';
import { Button, Card, Modal, focusFirstInvalidField, useToast } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  ShieldCheck,
  Lock,
  Key,
  AlertTriangle,
  Phone,
  CheckCircle2,
  BadgeCheck,
  AlertCircle,
} from 'lucide-react';

export const SafetyPage: React.FC = () => {
  const toast = useToast();
  const reportFormRef = useRef<HTMLFormElement>(null);

  const [supportPhone, setSupportPhone] = useState('+918120966578');
  const [showReportModal, setShowReportModal] = useState(false);
  const [safetyDescription, setSafetyDescription] = useState('');
  const [descError, setDescError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [complaintRef, setComplaintRef] = useState('');

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await api.get('/support/config');
        if (res.data?.success && res.data.config?.supportPhoneNumber) {
          setSupportPhone(res.data.config.supportPhoneNumber);
        }
      } catch {
        // default fallback
      }
    };
    void fetchConfig();
  }, []);

  const handleReportSafety = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safetyDescription.trim()) {
      setDescError('Please describe the safety concern or incident.');
      window.setTimeout(() => focusFirstInvalidField(reportFormRef.current, ['safetyDescription']), 0);
      return;
    }

    setDescError('');
    setSubmitting(true);
    try {
      const res = await api.post('/support/complaints', {
        category: 'SAFETY_CONCERN',
        subject: 'Urgent Safety Report from Safety Page',
        description: safetyDescription.trim(),
        priority: 'CRITICAL',
      });
      if (res.data?.success) {
        setComplaintRef(res.data.complaint?.complaintNumber || 'Report Logged');
        setReportSuccess(true);
        toast.success('Safety report submitted.');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not submit safety report. Please call support.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '840px' }}>
      <div className="vit-page-header vit-page-header--center">
        <div
          style={{
            width: '52px',
            height: '52px',
            borderRadius: radius.full,
            backgroundColor: colors.primaryLight,
            color: colors.primary,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: spacing[3],
          }}
        >
          <ShieldCheck size={28} strokeWidth={2} aria-hidden="true" />
        </div>
        <h1 className="vit-h1">Patient Trust &amp; Safety</h1>
        <p className="vit-subtitle">
          Verification standards and doorstep safety protocols for every home healthcare appointment.
        </p>
      </div>

      {/* Emergency Notice */}
      <Card
        padding="md"
        style={{
          backgroundColor: colors.dangerBg,
          borderColor: colors.dangerBorder,
          marginBottom: spacing[6],
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: spacing[3],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3], flex: 1 }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                color: colors.dangerText,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AlertTriangle size={20} strokeWidth={2} aria-hidden="true" />
            </div>
            <div>
              <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.dangerText }}>
                Immediate Medical or Physical Emergency?
              </div>
              <div style={{ fontSize: fontSize.xs, color: colors.dangerText, marginTop: '2px' }}>
                Vitlojas is not a substitute for national emergency responders. Dial 112 immediately in emergencies.
              </div>
            </div>
          </div>

          <a href="tel:112" className="ui-btn ui-btn--danger ui-btn--sm" style={{ textDecoration: 'none' }}>
            Call 112
          </a>
        </div>
      </Card>

      {/* Core Safety Pillars */}
      <div className="vit-grid" style={{ marginBottom: spacing[6] }}>
        <Card padding="md">
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: radius.sm,
              backgroundColor: colors.primaryLight,
              color: colors.primary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: spacing[3],
            }}
          >
            <BadgeCheck size={22} strokeWidth={2} aria-hidden="true" />
          </div>
          <h2 className="vit-h2" style={{ fontSize: fontSize.base }}>Credential Verification</h2>
          <p style={{ fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 1.5, margin: 0 }}>
            Specialists submit government ID (Aadhaar &amp; PAN), degree certificates, and profile photo verification before accepting visits.
          </p>
        </Card>

        <Card padding="md">
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: radius.sm,
              backgroundColor: colors.infoBg,
              color: colors.infoText,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: spacing[3],
            }}
          >
            <Key size={22} strokeWidth={2} aria-hidden="true" />
          </div>
          <h2 className="vit-h2" style={{ fontSize: fontSize.base }}>Doorstep Start OTP</h2>
          <p style={{ fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 1.5, margin: 0 }}>
            Specialists cannot begin a session without your 4-digit Start OTP. Share it only after in-person verification at your door.
          </p>
        </Card>

        <Card padding="md">
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: radius.sm,
              backgroundColor: colors.successBg,
              color: colors.successText,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: spacing[3],
            }}
          >
            <Lock size={22} strokeWidth={2} aria-hidden="true" />
          </div>
          <h2 className="vit-h2" style={{ fontSize: fontSize.base }}>No Advance Risk</h2>
          <p style={{ fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 1.5, margin: 0 }}>
            Home visits require zero upfront payment. Pay online or in cash only after the appointment concludes.
          </p>
        </Card>
      </div>

      {/* Checklist */}
      <Card padding="lg" style={{ marginBottom: spacing[6] }}>
        <h2 className="vit-h2" style={{ marginBottom: spacing[4] }}>4-Step Doorstep Safety Checklist</h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          {[
            {
              step: '1',
              title: 'Verify Specialist Photo & ID',
              desc: 'Confirm the specialist photo, name, and Vitlojas ID on Current Bookings matches the person at your door.',
            },
            {
              step: '2',
              title: 'Prepare a Well-Lit Space',
              desc: 'Use a comfortable living room or common room with a family member present where possible.',
            },
            {
              step: '3',
              title: 'Share 4-Digit OTP Only in Person',
              desc: 'Never share your session OTP over phone calls or messaging before arrival.',
            },
            {
              step: '4',
              title: 'Report Violations Immediately',
              desc: 'Decline unauthorized extra cash demands or unsafe conduct and report through our 24/7 trust desk.',
            },
          ].map((item) => (
            <div key={item.step} style={{ display: 'flex', gap: spacing[3], alignItems: 'flex-start' }}>
              <span className="vit-step-num" aria-hidden="true">{item.step}</span>
              <div>
                <div style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>{item.title}</div>
                <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: `${spacing[1]} 0 0 0`, lineHeight: 1.5 }}>
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Report CTA */}
      <Card
        padding="lg"
        style={{ backgroundColor: colors.brandDark, color: colors.textInverse, border: 'none' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing[4] }}>
          <div>
            <h2 style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.textInverse, margin: 0 }}>
              Need to Report a Safety Concern?
            </h2>
            <p style={{ color: '#cbd5e1', fontSize: fontSize.sm, margin: `${spacing[1]} 0 0 0`, maxWidth: '460px' }}>
              Report provider misconduct or safety issues directly to our trust operations supervisor.
            </p>
          </div>

          <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap' }}>
            <Button variant="primary" size="md" onClick={() => setShowReportModal(true)}>
              Report Safety Concern
            </Button>
            <a
              href={`tel:${supportPhone}`}
              className="ui-btn ui-btn--ghost ui-btn--md"
              style={{ textDecoration: 'none', color: colors.textInverse, border: '1px solid rgba(255,255,255,0.28)' }}
            >
              <Phone size={15} strokeWidth={2} aria-hidden="true" />
              <span>Call Trust Desk</span>
            </a>
          </div>
        </div>
      </Card>

      {/* Accessible Report Safety Modal */}
      <Modal
        open={showReportModal}
        onClose={() => !submitting && setShowReportModal(false)}
        closeOnBackdrop={!submitting}
        title="Report Safety Concern"
        description="Your report is handled confidentially by Vitlojas Safety & Operations."
        size="sm"
      >
        {reportSuccess ? (
          <div style={{ textAlign: 'center', padding: `${spacing[4]} 0` }}>
            <CheckCircle2 size={44} strokeWidth={2} color={colors.success} style={{ margin: `0 auto ${spacing[3]}` }} aria-hidden="true" />
            <h3 style={{ fontSize: fontSize.lg, fontWeight: 700, color: colors.successText, margin: `0 0 ${spacing[2]} 0` }}>
              Safety Report Received
            </h3>
            <p style={{ color: colors.textSecondary, fontSize: fontSize.sm, marginBottom: spacing[4] }}>
              Reference ID: <strong>{complaintRef}</strong>. Our supervisor is reviewing your report.
            </p>
            <Button
              variant="primary"
              onClick={() => {
                setShowReportModal(false);
                setReportSuccess(false);
                setSafetyDescription('');
                setDescError('');
              }}
            >
              Close
            </Button>
          </div>
        ) : (
          <form ref={reportFormRef} onSubmit={handleReportSafety} noValidate>
            <div className="ui-field" style={{ marginBottom: spacing[4] }}>
              <label htmlFor="safety-desc" className="ui-field__label">
                <span>Describe the Concern or Incident</span>
                <span className="ui-field__required" aria-hidden="true">*</span>
              </label>
              <textarea
                id="safety-desc"
                name="safetyDescription"
                rows={4}
                required
                aria-invalid={Boolean(descError) || undefined}
                placeholder="Provide details about the specialist, booking, or safety issue..."
                value={safetyDescription}
                onChange={(e) => {
                  setSafetyDescription(e.target.value);
                  if (descError && e.target.value.trim()) setDescError('');
                }}
                style={{
                  width: '100%',
                  padding: spacing[3],
                  borderRadius: radius.sm,
                  border: `1.5px solid ${descError ? colors.danger : colors.borderStrong}`,
                  fontSize: fontSize.base,
                  fontFamily: 'inherit',
                  color: colors.text,
                  backgroundColor: colors.surface,
                }}
              />
              {descError ? (
                <div role="alert" className="ui-field__error">
                  <AlertCircle size={14} strokeWidth={2} aria-hidden="true" />
                  <span>{descError}</span>
                </div>
              ) : null}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: spacing[2] }}>
              <Button type="button" variant="secondary" disabled={submitting} onClick={() => setShowReportModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={submitting} loadingText="Submitting...">
                Submit Confidential Report
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default SafetyPage;
