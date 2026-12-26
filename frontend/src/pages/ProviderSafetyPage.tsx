import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Key,
  Phone,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import api from '../api/client';
import { tokens } from '../theme/tokens';
import {
  Button,
  Card,
  Modal,
  Select,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

export const ProviderSafetyPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const [supportPhone, setSupportPhone] = useState('+918120966578');
  const [showReportModal, setShowReportModal] = useState(false);
  const [safetyDescription, setSafetyDescription] = useState('');
  const [descriptionError, setDescriptionError] = useState('');
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [reportableTargets, setReportableTargets] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [complaintRef, setComplaintRef] = useState('');

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const [cfgRes, targetRes] = await Promise.all([
          api.get('/support/config'),
          api.get('/support/targets'),
        ]);
        if (cfgRes.data?.success && cfgRes.data.config?.supportPhoneNumber) {
          setSupportPhone(cfgRes.data.config.supportPhoneNumber);
        }
        if (targetRes.data?.success) {
          setReportableTargets(targetRes.data.targets || []);
        }
      } catch {
        // default fallback
      }
    };
    fetchConfig();
  }, []);

  const validateDescription = (val: string) => {
    if (!val.trim()) {
      return 'Please describe the safety violation or incident before submitting.';
    }
    if (val.trim().length < 10) {
      return 'Please enter at least 10 characters describing what happened.';
    }
    return '';
  };

  const handleCloseModal = () => {
    if (submitting) return;
    setShowReportModal(false);
    setReportSuccess(false);
    setDescriptionError('');
  };

  const handleReportSafety = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateDescription(safetyDescription);
    if (err) {
      setDescriptionError(err);
      focusFirstInvalidField(formRef.current, ['safety-description']);
      return;
    }

    setSubmitting(true);
    try {
      const payload: any = {
        type: 'SAFETY_EMERGENCY',
        category: 'SAFETY_CONCERN',
        subject: 'Urgent Provider Safety Report',
        description: safetyDescription.trim(),
        priority: 'CRITICAL',
      };

      if (selectedBookingId) {
        payload.bookingId = selectedBookingId;
        const target = reportableTargets.find((t) => t.bookingId === selectedBookingId);
        if (target?.targetUser?.id) {
          payload.reportedUserId = target.targetUser.id;
          payload.reportedUserRole = 'CUSTOMER';
        }
      }

      const res = await api.post('/support/complaints', payload);
      if (res.data?.success) {
        setComplaintRef(res.data.complaint?.complaintNumber || 'Report Logged');
        setReportSuccess(true);
        toast.success('Emergency safety report submitted.');
        setTimeout(() => {
          setShowReportModal(false);
          setReportSuccess(false);
          setSafetyDescription('');
          setSelectedBookingId('');
          setDescriptionError('');
        }, 2500);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to submit safety report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="vit-page" style={{ maxWidth: '960px' }}>
      {/* Header */}
      <div
        className="vit-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[3],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Back to provider menu"
            onClick={() => navigate('/provider/menu')}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <div className="vit-eyebrow">Vitlojas partner safety</div>
            <h1 className="vit-h1">Provider Safety Guidelines</h1>
          </div>
        </div>

        <Button
          type="button"
          variant="danger"
          size="md"
          onClick={() => {
            setDescriptionError('');
            setShowReportModal(true);
          }}
          leftIcon={<AlertTriangle size={16} aria-hidden="true" />}
        >
          Report safety concern
        </Button>
      </div>

      {/* Emergency Banner */}
      <Card
        padding="md"
        style={{
          backgroundColor: tokens.colors.dangerBg,
          borderColor: tokens.colors.dangerBorder,
          marginBottom: tokens.spacing[6],
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: tokens.spacing[4],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], flex: 1, minWidth: '240px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: tokens.radius.full,
              backgroundColor: tokens.colors.surface,
              border: `1px solid ${tokens.colors.dangerBorder}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Phone size={20} color={tokens.colors.dangerText} aria-hidden="true" />
          </div>
          <div>
            <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.dangerText }}>
              Immediate threat? Call National Emergency Services: 112
            </div>
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.dangerText, marginTop: '2px', lineHeight: 1.5 }}>
              If you feel physically threatened or unsafe, leave the premises immediately and dial <strong>112</strong>.
              Vitlojas support does not replace emergency law enforcement.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
          <a
            href="tel:112"
            className="ui-btn ui-btn--danger ui-btn--sm"
            style={{ textDecoration: 'none' }}
          >
            Call Police 112
          </a>
          <a
            href={`tel:${supportPhone}`}
            className="ui-btn ui-btn--secondary ui-btn--sm"
            style={{ textDecoration: 'none', color: tokens.colors.dangerText, borderColor: tokens.colors.dangerBorder }}
          >
            Partner Helpline
          </a>
        </div>
      </Card>

      {/* Core Safety Protocols */}
      <div
        className="vit-grid vit-grid--2"
        style={{
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          marginBottom: tokens.spacing[6],
        }}
      >
        <Card padding="md">
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: tokens.radius.md,
              backgroundColor: tokens.colors.primaryLight,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: tokens.spacing[3],
            }}
          >
            <Key size={20} color={tokens.colors.primary} aria-hidden="true" />
          </div>
          <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base, marginBottom: tokens.spacing[2] }}>
            1. Doorstep Start OTP protocol
          </h2>
          <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted, lineHeight: 1.55, margin: 0 }}>
            Never begin care without entering the patient&apos;s 4-digit OTP. The OTP confirms you are at the authorized address and records your arrival timestamp.
          </p>
        </Card>

        <Card padding="md">
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: tokens.radius.md,
              backgroundColor: tokens.colors.successBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: tokens.spacing[3],
            }}
          >
            <UserCheck size={20} color={tokens.colors.successText} aria-hidden="true" />
          </div>
          <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base, marginBottom: tokens.spacing[2] }}>
            2. Verify customer and location
          </h2>
          <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted, lineHeight: 1.55, margin: 0 }}>
            Verify the customer name and destination address in My Bookings before traveling. Do not accept off-app address redirections via phone call.
          </p>
        </Card>

        <Card padding="md">
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: tokens.radius.md,
              backgroundColor: tokens.colors.dangerBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: tokens.spacing[3],
            }}
          >
            <ShieldAlert size={20} color={tokens.colors.dangerText} aria-hidden="true" />
          </div>
          <h2 className="vit-h2" style={{ fontSize: tokens.fontSize.base, marginBottom: tokens.spacing[2] }}>
            3. Right to exit unsafe settings
          </h2>
          <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted, lineHeight: 1.55, margin: 0 }}>
            If a customer is intoxicated, abusive, or behaves inappropriately, terminate the visit and leave immediately, then log an urgent safety report.
          </p>
        </Card>
      </div>

      {/* Step-by-step Instructions */}
      <Card padding="lg">
        <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[4] }}>
          Step-by-step safety instructions
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3], fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, lineHeight: 1.55 }}>
          <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
            <span style={{ fontWeight: 700, color: tokens.colors.primary }}>A.</span>
            <span><strong>Pre-visit confirmation:</strong> Confirm the booking status is ACCEPTED and visit only the verified address shown on your booking card.</span>
          </div>
          <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
            <span style={{ fontWeight: 700, color: tokens.colors.primary }}>B.</span>
            <span><strong>Doorstep arrival:</strong> Request the patient&apos;s 4-digit Start OTP and enter it in the app before administering clinical care.</span>
          </div>
          <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
            <span style={{ fontWeight: 700, color: tokens.colors.primary }}>C.</span>
            <span><strong>De-escalation:</strong> In payment or scheduling disputes, remain calm and inform the patient that Vitlojas Operations will review records directly.</span>
          </div>
          <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
            <span style={{ fontWeight: 700, color: tokens.colors.primary }}>D.</span>
            <span><strong>Post-visit reporting:</strong> Mark completed sessions promptly and log any incident immediately via Report safety concern.</span>
          </div>
        </div>
      </Card>

      {/* Report Safety Concern Modal */}
      <Modal
        open={showReportModal}
        onClose={handleCloseModal}
        title="Report safety concern"
        description="Priority safety escalation to the Vitlojas incident response team"
        size="sm"
      >
        {reportSuccess ? (
          <div
            style={{
              backgroundColor: tokens.colors.successBg,
              padding: tokens.spacing[4],
              borderRadius: tokens.radius.md,
              border: `1px solid ${tokens.colors.successBorder}`,
              textAlign: 'center',
            }}
          >
            <CheckCircle2 size={32} color={tokens.colors.successText} style={{ margin: `0 auto ${tokens.spacing[2]}` }} aria-hidden="true" />
            <h3 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.successText, margin: `0 0 ${tokens.spacing[1]}` }}>
              Safety report logged
            </h3>
            <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.successText, margin: 0 }}>
              Reference Number: <strong>#{complaintRef}</strong>. Our incident response team has been alerted.
            </p>
          </div>
        ) : (
          <form ref={formRef} noValidate onSubmit={handleReportSafety} style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <Select
              label="Associated booking (optional)"
              value={selectedBookingId}
              onChange={(e) => setSelectedBookingId(e.target.value)}
              options={[
                { value: '', label: 'General safety issue' },
                ...reportableTargets.map((t) => ({
                  value: t.bookingId,
                  label: `#${t.bookingNumber} • ${t.targetUser?.name || 'Customer'} (${t.bookingDate})`,
                })),
              ]}
            />

            <div className="ui-field">
              <label htmlFor="safety-description" className="ui-label">
                Describe safety violation or threat
                <span className="ui-label__req" aria-hidden="true"> *</span>
              </label>
              <textarea
                id="safety-description"
                name="safety-description"
                rows={4}
                placeholder="Provide details about the incident, location, customer behavior, and any safety concerns..."
                value={safetyDescription}
                onChange={(e) => {
                  setSafetyDescription(e.target.value);
                  if (descriptionError) {
                    setDescriptionError(validateDescription(e.target.value));
                  }
                }}
                onBlur={() => setDescriptionError(validateDescription(safetyDescription))}
                aria-invalid={descriptionError ? 'true' : undefined}
                aria-describedby={descriptionError ? 'safety-description-err' : undefined}
                className={`ui-input${descriptionError ? ' ui-input--error' : ''}`}
                style={{ minHeight: '110px', height: 'auto', padding: tokens.spacing[3], resize: 'vertical' }}
              />
              {descriptionError && (
                <div id="safety-description-err" role="alert" className="ui-field-error">
                  {descriptionError}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2] }}>
              <Button type="button" variant="secondary" size="sm" onClick={handleCloseModal} disabled={submitting}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                loading={submitting}
                loadingText="Submitting..."
              >
                Submit emergency report
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default ProviderSafetyPage;
