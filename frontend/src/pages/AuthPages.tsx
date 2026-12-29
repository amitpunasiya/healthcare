import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, Link, useParams } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ServiceCategory } from '../types';
import { getAdminPortalUrl } from '../utils/adminUrl';
import { FileUploadComponent } from '../components/FileUploadComponent';
import {
  Badge,
  Button,
  Card,
  Input,
  PasswordInput,
  Select,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Mail,
  Shield,
  Smartphone,
  User as UserIcon,
} from 'lucide-react';

/* ============================================================================
   1. LOGIN PAGE (Phone OTP + Role Selection + Multi-Account Picker)
   ============================================================================ */
export const LoginPage: React.FC = () => {
  const [selectedAccountType, setSelectedAccountType] = useState<'ALL' | 'CUSTOMER' | 'PROVIDER' | 'LAB' | 'LAB_EMPLOYEE'>('ALL');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [phoneFieldError, setPhoneFieldError] = useState('');
  const [otpFieldError, setOtpFieldError] = useState('');
  const [emailWarning, setEmailWarning] = useState('');
  const [accounts, setAccounts] = useState<any[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [accountSelectionToken, setAccountSelectionToken] = useState<string>('');

  const { user, token, loading: authLoading, sendLoginOtp, verifyLoginOtp } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectPath = searchParams.get('redirect') || '/';
  const sendFormRef = useRef<HTMLFormElement>(null);
  const verifyFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let timer: any;
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [countdown]);

  const navigateAfterAuth = (role?: string) => {
    const normalizedRole = String(role || '').toUpperCase().trim();
    if (normalizedRole === 'PROVIDER') {
      const target = redirectPath.startsWith('/provider') ? redirectPath : '/provider/dashboard';
      navigate(target, { replace: true });
    } else if (normalizedRole === 'CLINIC') {
      navigate('/clinic/dashboard', { replace: true });
    } else if (normalizedRole === 'LAB') {
      navigate('/lab/dashboard', { replace: true });
    } else if (normalizedRole === 'LAB_EMPLOYEE') {
      navigate('/employee/portal', { replace: true });
    } else if (normalizedRole === 'ADMIN') {
      window.location.href = getAdminPortalUrl();
    } else {
      const hasPendingBooking = sessionStorage.getItem('pending_booking_state');
      if (hasPendingBooking || redirectPath.includes('/book')) {
        navigate('/book', { replace: true });
      } else {
        const safeCustomerTarget =
          redirectPath &&
          !redirectPath.startsWith('/provider') &&
          !redirectPath.startsWith('/lab') &&
          !redirectPath.startsWith('/clinic') &&
          !redirectPath.startsWith('/employee')
            ? redirectPath
            : '/';
        navigate(safeCustomerTarget, { replace: true });
      }
    }
  };

  useEffect(() => {
    if (!authLoading && token && user?.role) {
      navigateAfterAuth(user.role);
    }
  }, [authLoading, token, user?.role]);

  const handlePhoneChange = (val: string) => {
    setErrorMsg('');
    if (val.includes('@')) {
      setEmailWarning(
        'Email cannot be used for login. Vitlojas login requires your registered 10-digit mobile number OTP.'
      );
    } else {
      setEmailWarning('');
    }
    const cleaned = val.replace(/[^\d+]/g, '');
    setPhone(cleaned);
    if (phoneFieldError && cleaned.replace(/\D/g, '').length === 10) {
      setPhoneFieldError('');
    }
  };

  const validatePhoneOnBlur = () => {
    if (emailWarning) return;
    const digits = phone.replace(/\D/g, '');
    if (phone.length > 0 && digits.length !== 10) {
      setPhoneFieldError('Enter a valid 10-digit Indian mobile number.');
    } else {
      setPhoneFieldError('');
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (phone.includes('@') || emailWarning) {
      setErrorMsg(
        'Email cannot be used for login. Vitlojas login requires your registered mobile number OTP.'
      );
      window.setTimeout(() => focusFirstInvalidField(sendFormRef.current, ['phone']), 0);
      return;
    }

    const digitsOnly = phone.replace(/\D/g, '');
    const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
    if (cleanNumber.length !== 10) {
      setPhoneFieldError('Please enter a valid 10-digit registered Indian mobile number.');
      window.setTimeout(() => focusFirstInvalidField(sendFormRef.current, ['phone']), 0);
      return;
    }

    setPhoneFieldError('');
    setLoading(true);
    setErrorMsg('');
    setDevOtp(null);
    setAccounts([]);
    setAccountSelectionToken('');

    try {
      const roleParam = selectedAccountType !== 'ALL' ? selectedAccountType : undefined;
      const res = await sendLoginOtp(cleanNumber, roleParam);
      if (res.success) {
        setOtpSent(true);
        setCountdown(60);
        if (res.devOtp) {
          setDevOtp(res.devOtp);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to send OTP. Ensure this number is registered.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAccountLogin = async (accId: string) => {
    setSelectedAccountId(accId);
    const digitsOnly = phone.replace(/\D/g, '');
    const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await verifyLoginOtp(cleanNumber, undefined, accId, accountSelectionToken);
      if (res.success && res.user) {
        navigateAfterAuth(res.user.role);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to sign in with selected profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountSelectionToken && (!otp || otp.trim().length < 4)) {
      setOtpFieldError('Enter the verification code sent to your mobile number.');
      window.setTimeout(() => focusFirstInvalidField(verifyFormRef.current, ['otp']), 0);
      return;
    }

    setOtpFieldError('');
    const digitsOnly = phone.replace(/\D/g, '');
    const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;

    setLoading(true);
    setErrorMsg('');

    try {
      const roleParam = selectedAccountType !== 'ALL' ? selectedAccountType : undefined;
      const res = await verifyLoginOtp(
        cleanNumber,
        otp ? otp.trim() : undefined,
        selectedAccountId || undefined,
        accountSelectionToken || undefined,
        roleParam
      );
      if (res.requiresAccountSelection && Array.isArray(res.accounts)) {
        setAccounts(res.accounts);
        if (res.accountSelectionToken) {
          setAccountSelectionToken(res.accountSelectionToken);
        }
        setErrorMsg('Multiple profiles found for this mobile number. Select the profile to sign in:');
        return;
      }

      if (res.success && res.user) {
        navigateAfterAuth(res.user.role);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Invalid or expired OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '500px' }}>
      <Card padding="lg">
        <div style={{ textAlign: 'center', marginBottom: spacing[6] }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '52px',
              height: '52px',
              borderRadius: radius.md,
              backgroundColor: colors.primaryLight,
              color: colors.primary,
              marginBottom: spacing[3],
            }}
          >
            <Smartphone size={24} strokeWidth={2} aria-hidden="true" />
          </div>
          <h1 className="vit-h1" style={{ fontSize: fontSize.xl, marginBottom: spacing[1] }}>
            Vitlojas Sign In
          </h1>
          <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: 0 }}>
            Select your account type and sign in via Mobile OTP
          </p>
        </div>

        {/* Account Type Selector */}
        <div
          data-testid="login-account-type-selector"
          role="group"
          aria-label="Account role preference"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: spacing[2], marginBottom: spacing[4] }}
        >
          {(
            [
              { id: 'CUSTOMER', label: 'Patient' },
              { id: 'PROVIDER', label: 'Healthcare Provider' },
              { id: 'LAB', label: 'Lab Owner' },
              { id: 'LAB_EMPLOYEE', label: 'Lab Employee' },
            ] as const
          ).map((opt) => {
            const active = selectedAccountType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                data-testid={`login-role-${opt.id.toLowerCase()}`}
                onClick={() => {
                  setSelectedAccountType(active ? 'ALL' : opt.id);
                  setErrorMsg('');
                }}
                style={{
                  minHeight: '44px',
                  padding: `${spacing[2]} ${spacing[3]}`,
                  borderRadius: radius.sm,
                  border: active ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                  backgroundColor: active ? colors.primaryLight : colors.surfaceSubtle,
                  color: active ? colors.primary : colors.textSecondary,
                  fontSize: fontSize.xs,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {emailWarning ? (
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
              display: 'flex',
              alignItems: 'flex-start',
              gap: spacing[2],
            }}
          >
            <AlertCircle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{emailWarning}</span>
          </div>
        ) : null}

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
              alignItems: 'flex-start',
              gap: spacing[2],
            }}
          >
            <AlertCircle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {devOtp ? (
          <div
            role="status"
            style={{
              backgroundColor: colors.successBg,
              border: `1px solid ${colors.successBorder}`,
              color: colors.successText,
              padding: `${spacing[3]} ${spacing[4]}`,
              borderRadius: radius.sm,
              marginBottom: spacing[4],
              fontSize: fontSize.sm,
              display: 'flex',
              alignItems: 'center',
              gap: spacing[2],
            }}
          >
            <KeyRound size={16} strokeWidth={2} aria-hidden="true" />
            <span>
              <strong>Test OTP Code:</strong>{' '}
              <span style={{ fontFamily: 'monospace', fontSize: fontSize.base, fontWeight: 800, letterSpacing: '2px', marginLeft: spacing[1] }}>
                {devOtp}
              </span>
            </span>
          </div>
        ) : null}

        {accounts.length > 0 ? (
          <div style={{ marginBottom: spacing[4] }}>
            <div
              style={{
                backgroundColor: colors.infoBg,
                border: `1px solid ${colors.infoBorder}`,
                borderRadius: radius.sm,
                padding: `${spacing[3]} ${spacing[4]}`,
                marginBottom: spacing[3],
                fontSize: fontSize.sm,
                color: colors.infoText,
                display: 'flex',
                alignItems: 'center',
                gap: spacing[2],
              }}
            >
              <UserIcon size={16} strokeWidth={2} aria-hidden="true" />
              <span>Multiple profiles found. Choose which profile to sign into:</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
              {accounts.map((acc) => (
                <Card
                  key={acc.id}
                  padding="sm"
                  onClick={() => !loading && handleSelectAccountLogin(acc.id)}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap' }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: spacing[1] }}>
                      <strong style={{ fontSize: fontSize.sm, color: colors.text }}>{acc.fullName}</strong>
                      <Badge variant="info">{acc.role}</Badge>
                    </div>
                    <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                      ID: <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{acc.carePulseId}</span> • {acc.email}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={loading && selectedAccountId === acc.id}
                    loadingText="Signing In..."
                    rightIcon={<ArrowRight size={14} strokeWidth={2} />}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!loading) void handleSelectAccountLogin(acc.id);
                    }}
                  >
                    Sign In
                  </Button>
                </Card>
              ))}
            </div>
            <div style={{ textAlign: 'center', marginTop: spacing[4] }}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setAccounts([]);
                  setOtpSent(false);
                  setOtp('');
                  setAccountSelectionToken('');
                }}
              >
                Use a different mobile number
              </Button>
            </div>
          </div>
        ) : !otpSent ? (
          <form ref={sendFormRef} onSubmit={handleSendOtp} noValidate>
            <div style={{ marginBottom: spacing[4] }}>
              <Input
                name="phone"
                label="Registered Mobile Number (+91)"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                required
                autoFocus
                maxLength={10}
                value={phone}
                error={phoneFieldError}
                helperText="Enter your 10-digit registered Indian phone number."
                placeholder="9876543210"
                onChange={(e) => handlePhoneChange(e.target.value)}
                onBlur={validatePhoneOnBlur}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={loading}
              loadingText="Sending OTP..."
              disabled={Boolean(emailWarning)}
            >
              Send Login OTP
            </Button>
          </form>
        ) : (
          <form ref={verifyFormRef} onSubmit={handleVerifyOtp} noValidate>
            <div
              style={{
                backgroundColor: colors.surfaceSubtle,
                padding: `${spacing[3]} ${spacing[4]}`,
                borderRadius: radius.sm,
                border: `1px solid ${colors.border}`,
                marginBottom: spacing[4],
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: spacing[2],
              }}
            >
              <span style={{ fontSize: fontSize.sm, color: colors.textSecondary }}>
                OTP sent to <strong>+91 {phone}</strong>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setOtpSent(false);
                  setOtp('');
                  setDevOtp(null);
                  setOtpFieldError('');
                }}
              >
                Change
              </Button>
            </div>

            <div style={{ marginBottom: spacing[4] }}>
              <Input
                name="otp"
                label="Enter 6-Digit OTP"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                autoFocus
                maxLength={6}
                value={otp}
                error={otpFieldError}
                placeholder="••••••"
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '');
                  setOtp(clean);
                  if (otpFieldError && clean.length >= 4) setOtpFieldError('');
                }}
                style={{ textAlign: 'center', fontSize: fontSize.xl, letterSpacing: '8px', fontWeight: 700 }}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={loading}
              loadingText="Verifying OTP..."
              style={{ marginBottom: spacing[3] }}
            >
              Verify OTP &amp; Log In
            </Button>

            <div style={{ textAlign: 'center' }}>
              {countdown > 0 ? (
                <span style={{ fontSize: fontSize.sm, color: colors.textMuted }}>
                  Resend OTP in <strong>{countdown}s</strong>
                </span>
              ) : (
                <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={() => void handleSendOtp()}>
                  Resend OTP
                </Button>
              )}
            </div>
          </form>
        )}

        <div
          style={{
            textAlign: 'center',
            marginTop: spacing[6],
            fontSize: fontSize.sm,
            color: colors.textMuted,
            paddingTop: spacing[4],
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          Don&apos;t have an account?{' '}
          <Link to="/auth/register" style={{ color: colors.primary, fontWeight: 700, textDecoration: 'none' }}>
            Register Now
          </Link>
        </div>
      </Card>
    </div>
  );
};

/* ============================================================================
   2. FORGOT PASSWORD PAGE (Passwordless Phone OTP Notice)
   ============================================================================ */
export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '480px' }}>
      <Card padding="lg" style={{ textAlign: 'center' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '52px',
            height: '52px',
            borderRadius: radius.md,
            backgroundColor: colors.primaryLight,
            color: colors.primary,
            marginBottom: spacing[3],
          }}
        >
          <Smartphone size={24} strokeWidth={2} aria-hidden="true" />
        </div>
        <h1 className="vit-h1" style={{ fontSize: fontSize.xl, marginBottom: spacing[2] }}>
          Passwordless Authentication
        </h1>
        <p style={{ color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 1.55, marginBottom: spacing[6] }}>
          Vitlojas uses mobile phone OTP verification for all logins. Passwords and password resets are not required.
        </p>
        <Button variant="primary" size="lg" fullWidth onClick={() => navigate('/auth/login')}>
          Go to Phone Login
        </Button>
      </Card>
    </div>
  );
};

/* ============================================================================
   3. RESET PASSWORD PAGE (with PasswordInput show/hide & inline validation)
   ============================================================================ */
export const ResetPasswordPage: React.FC = () => {
  const { token: urlToken } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const token = urlToken || searchParams.get('token') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);

  const validateField = (field: 'newPassword' | 'confirmPassword', val: string) => {
    if (field === 'newPassword' && val.length < 6) return 'New password must be at least 6 characters.';
    if (field === 'confirmPassword' && val !== newPassword) return 'Passwords do not match.';
    return '';
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!token) {
      setErrorMsg('Invalid or missing password reset token.');
      return;
    }

    const nextErrors: Record<string, string> = {};
    const e1 = validateField('newPassword', newPassword);
    if (e1) nextErrors.newPassword = e1;
    const e2 = validateField('confirmPassword', confirmPassword);
    if (e2) nextErrors.confirmPassword = e2;
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      window.setTimeout(() => focusFirstInvalidField(formRef.current, ['newPassword', 'confirmPassword']), 0);
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', { token, newPassword });
      if (res.data.success) {
        setSuccessMsg('Your password has been reset successfully. You can now sign in with your new password.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to reset password. Token may be invalid or expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '480px' }}>
      <Card padding="lg">
        <div style={{ textAlign: 'center', marginBottom: spacing[6] }}>
          <h1 className="vit-h1" style={{ fontSize: fontSize.xl, marginBottom: spacing[1] }}>Reset Password</h1>
          <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: 0 }}>
            Create a strong new password for your account.
          </p>
        </div>

        {successMsg ? (
          <div>
            <div
              role="status"
              style={{
                backgroundColor: colors.successBg,
                color: colors.successText,
                padding: spacing[4],
                borderRadius: radius.sm,
                marginBottom: spacing[4],
                fontSize: fontSize.sm,
                border: `1px solid ${colors.successBorder}`,
                display: 'flex',
                alignItems: 'center',
                gap: spacing[2],
              }}
            >
              <CheckCircle2 size={18} strokeWidth={2} aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
            <Button variant="primary" size="lg" fullWidth onClick={() => navigate('/auth/login')}>
              Proceed to Login
            </Button>
          </div>
        ) : (
          <form ref={formRef} onSubmit={handleReset} noValidate>
            {errorMsg ? (
              <div
                role="alert"
                style={{
                  backgroundColor: colors.dangerBg,
                  border: `1px solid ${colors.dangerBorder}`,
                  color: colors.dangerText,
                  padding: spacing[3],
                  borderRadius: radius.sm,
                  marginBottom: spacing[4],
                  fontSize: fontSize.sm,
                  display: 'flex',
                  alignItems: 'center',
                  gap: spacing[2],
                }}
              >
                <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
              <PasswordInput
                name="newPassword"
                label="New Password"
                required
                autoComplete="new-password"
                value={newPassword}
                error={fieldErrors.newPassword}
                placeholder="Minimum 6 characters"
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (fieldErrors.newPassword) {
                    setFieldErrors((p) => ({ ...p, newPassword: validateField('newPassword', e.target.value) }));
                  }
                }}
                onBlur={(e) => setFieldErrors((p) => ({ ...p, newPassword: validateField('newPassword', e.target.value) }))}
              />

              <PasswordInput
                name="confirmPassword"
                label="Confirm New Password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                error={fieldErrors.confirmPassword}
                placeholder="Re-enter new password"
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((p) => ({ ...p, confirmPassword: validateField('confirmPassword', e.target.value) }));
                  }
                }}
                onBlur={(e) => setFieldErrors((p) => ({ ...p, confirmPassword: validateField('confirmPassword', e.target.value) }))}
              />

              <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} loadingText="Resetting Password...">
                Reset Password
              </Button>
            </div>
          </form>
        )}

        <div
          style={{
            textAlign: 'center',
            marginTop: spacing[6],
            fontSize: fontSize.sm,
            paddingTop: spacing[4],
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          <Link to="/auth/login" style={{ color: colors.textMuted, textDecoration: 'none', fontWeight: 600 }}>
            Back to Sign In
          </Link>
        </div>
      </Card>
    </div>
  );
};

/* ============================================================================
   4. REGISTER PAGE (Patient + Partner Verticals + Dual Phone Verification)
   ============================================================================ */
export type RegistrationType = 'PATIENT' | 'PHYSIOTHERAPY' | 'OCCUPATIONAL_THERAPY' | 'LAB_TEST' | 'ELDER_CARE';

const ACCOUNT_TYPES: Array<{ id: RegistrationType; label: string }> = [
  { id: 'PATIENT', label: 'Patient' },
  { id: 'PHYSIOTHERAPY', label: 'Physiotherapy' },
  { id: 'OCCUPATIONAL_THERAPY', label: 'Occupational Therapy' },
  { id: 'LAB_TEST', label: 'Laboratory Test' },
  { id: 'ELDER_CARE', label: 'Elder Care' },
];

export const RegisterPage: React.FC = () => {
  const [selectedType, setSelectedType] = useState<RegistrationType>('PATIENT');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [providerGender, setProviderGender] = useState<'MALE' | 'FEMALE' | 'UNDISCLOSED'>('UNDISCLOSED');
  const [categories, setCategories] = useState<ServiceCategory[]>([]);

  // Education Details
  const [collegeName, setCollegeName] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');
  const [courseName, setCourseName] = useState('');
  const [startYear, setStartYear] = useState<number>(2020);
  const [completionYear, setCompletionYear] = useState<number>(2024);
  const [courseStatus, setCourseStatus] = useState<'CURRENTLY_STUDYING' | 'COMPLETED'>('COMPLETED');
  const [degreeDocId, setDegreeDocId] = useState<string | null>(null);
  const [studentIdDocId, setStudentIdDocId] = useState<string | null>(null);

  // Experience Details
  const [experienceType, setExperienceType] = useState<'FRESHER' | 'MONTHS' | 'YEARS'>('YEARS');
  const [experienceValue, setExperienceValue] = useState<number>(3);
  const [workplaces, setWorkplaces] = useState<Array<{ facilityName: string; fromYear: number; toYear: number; certificateDocId?: string }>>([
    { facilityName: '', fromYear: 2021, toYear: 2024 },
  ]);

  // Identity Documents
  const [profilePhotoDocId, setProfilePhotoDocId] = useState<string | null>(null);
  const [aadhaarDocId, setAadhaarDocId] = useState<string | null>(null);
  const [panDocId, setPanDocId] = useState<string | null>(null);

  // Elder Care - Nurse Specific
  const [isNurse, setIsNurse] = useState<boolean>(false);
  const [nursingQualification, setNursingQualification] = useState('');
  const [nursingRegistrationNumber, setNursingRegistrationNumber] = useState('');
  const [nursingDegreeDocId, setNursingDegreeDocId] = useState<string | null>(null);
  const [nursingRegDocId, setNursingRegDocId] = useState<string | null>(null);

  // Lab Specific Details
  const [labName, setLabName] = useState('');
  const [labCertNumber, setLabCertNumber] = useState('');
  const [labCertDocId, setLabCertDocId] = useState<string | null>(null);
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');

  // Lab Owner Details
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerDob, setOwnerDob] = useState('');
  const [ownerPhotoDocId, setOwnerPhotoDocId] = useState<string | null>(null);
  const [ownerAadhaarDocId, setOwnerAadhaarDocId] = useState<string | null>(null);
  const [ownerPanDocId, setOwnerPanDocId] = useState<string | null>(null);

  // Lab Qualification
  const [dmltQualification, setDmltQualification] = useState('DMLT / B.Sc MLT');
  const [dmltCertNumber, setDmltCertNumber] = useState('');
  const [dmltCertDocId, setDmltCertDocId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { login, sendRegisterPhoneOtp, verifyRegisterPhoneOtp } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  // SMS Phone OTP Verification State
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState('');
  const [phoneDevOtp, setPhoneDevOtp] = useState<string | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneCountdown, setPhoneCountdown] = useState(0);
  const [phoneError, setPhoneError] = useState('');

  useEffect(() => {
    let timer: any;
    if (phoneCountdown > 0) timer = setTimeout(() => setPhoneCountdown(phoneCountdown - 1), 1000);
    return () => clearTimeout(timer);
  }, [phoneCountdown]);

  const handleSendPhoneOtp = async () => {
    setPhoneError('');
    const digitsOnly = phone.replace(/\D/g, '');
    const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
    if (cleanNumber.length !== 10) {
      setPhoneError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setPhoneLoading(true);
    setPhoneDevOtp(null);
    try {
      const res = await sendRegisterPhoneOtp(cleanNumber);
      if (res.success) {
        setPhoneOtpSent(true);
        setPhoneCountdown(30);
        if (res.devOtp) setPhoneDevOtp(res.devOtp);
        toast.info('Verification OTP sent to your mobile number.');
      }
    } catch (err: any) {
      setPhoneError(err.response?.data?.message || 'Failed to send phone OTP. This number might already be registered.');
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    setPhoneError('');
    if (!phoneOtp || phoneOtp.trim().length < 4) {
      setPhoneError('Enter the 6-digit OTP sent to your mobile number.');
      return;
    }

    setPhoneLoading(true);
    try {
      const digitsOnly = phone.replace(/\D/g, '');
      const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
      const res = await verifyRegisterPhoneOtp(cleanNumber, phoneOtp.trim());
      if (res.success) {
        setPhoneVerified(true);
        setPhoneVerificationToken(res.phoneVerificationToken);
        clearFieldError('phone');
        toast.success('Mobile number verified.');
      }
    } catch (err: any) {
      setPhoneError(err.response?.data?.message || 'Invalid or expired phone OTP.');
    } finally {
      setPhoneLoading(false);
    }
  };

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const res = await api.get('/services/categories');
        if (res.data.success && Array.isArray(res.data.categories) && res.data.categories.length > 0) {
          setCategories(res.data.categories);
        }
      } catch (err) {
        console.error('Failed to load categories', err);
      }
    };
    void fetchCategories();
  }, []);

  const resetFormFields = (newType: RegistrationType) => {
    setEmail('');
    setPhone('');
    setFullName('');
    setCollegeName('');
    setStudentIdNumber('');
    setCourseName('');
    setCourseStatus('COMPLETED');
    setDegreeDocId(null);
    setStudentIdDocId(null);
    setExperienceType('YEARS');
    setExperienceValue(3);
    setWorkplaces([{ facilityName: '', fromYear: 2021, toYear: 2024 }]);
    setAadhaarDocId(null);
    setPanDocId(null);
    setProfilePhotoDocId(null);
    setOwnerPhotoDocId(null);
    setIsNurse(false);
    setNursingQualification('');
    setNursingRegistrationNumber('');
    setNursingDegreeDocId(null);
    setNursingRegDocId(null);
    setLabName('');
    setLabCertNumber('');
    setLabCertDocId(null);
    setAddressLine1('');
    setCity('');
    setDistrict('');
    setState('');
    setPincode('');
    setOwnerFullName('');
    setOwnerAadhaarDocId(null);
    setOwnerPanDocId(null);
    setDmltQualification('DMLT / B.Sc MLT');
    setDmltCertNumber('');
    setDmltCertDocId(null);
    setProviderGender('UNDISCLOSED');
    setErrorMsg('');
    setFieldErrors({});

    setPhoneOtp('');
    setPhoneOtpSent(false);
    setPhoneVerified(false);
    setPhoneVerificationToken('');
    setPhoneDevOtp(null);
    setPhoneError('');

    if (newType === 'PHYSIOTHERAPY') setCourseName('B.P.T (Bachelor of Physiotherapy)');
    else if (newType === 'OCCUPATIONAL_THERAPY') setCourseName('B.O.T (Bachelor of Occupational Therapy)');
    else if (newType === 'ELDER_CARE') setCourseName('Elder Care & Nursing Assistant');
  };

  const handleTypeChange = (type: RegistrationType) => {
    setSelectedType(type);
    resetFormFields(type);
  };

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validateSingleField = (field: string, val: string) => {
    let err = '';
    if (field === 'fullName' && !val.trim()) {
      err = selectedType === 'LAB_TEST' ? 'Contact Person Name is required.' : 'Full Name is required.';
    } else if (field === 'email') {
      const gmailRegex = /^[a-zA-Z0-9._%+-]+@(gmail|googlemail)\.com$/i;
      if (!val.trim() || !gmailRegex.test(val.trim())) {
        err = 'Gmail ID is mandatory. Only @gmail.com addresses are accepted.';
      }
    } else if (field === 'collegeName' && !val.trim()) {
      err = 'College / University Name is required.';
    } else if (field === 'nursingQualification' && selectedType === 'ELDER_CARE' && isNurse && !val.trim()) {
      err = 'Nursing Qualification is required.';
    } else if (field === 'labName' && !val.trim()) {
      err = 'Laboratory Name is required.';
    } else if (field === 'addressLine1' && !val.trim()) {
      err = 'Laboratory Address is required.';
    } else if (field === 'city' && !val.trim()) {
      err = 'City is required.';
    } else if (field === 'state' && !val.trim()) {
      err = 'State is required.';
    } else if (field === 'pincode') {
      if (!/^[1-9][0-9]{5}$/.test(val.trim())) {
        err = 'Enter a valid 6-digit Indian PIN code.';
      }
    } else if (field === 'ownerFullName' && !val.trim()) {
      err = 'Owner Full Name is required.';
    }

    setFieldErrors((prev) => {
      if (!err && !prev[field]) return prev;
      const next = { ...prev };
      if (err) next[field] = err;
      else delete next[field];
      return next;
    });
  };

  const addWorkplaceRow = () => {
    setWorkplaces((prev) => [...prev, { facilityName: '', fromYear: 2022, toYear: 2024 }]);
  };

  const removeWorkplaceRow = (index: number) => {
    setWorkplaces((prev) => prev.filter((_, i) => i !== index));
  };

  const updateWorkplace = (index: number, field: string, value: any) => {
    setWorkplaces((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!fullName || !fullName.trim()) {
      errors.fullName = selectedType === 'LAB_TEST' ? 'Contact Person Name is required.' : 'Full Name is required.';
    }

    const gmailRegex = /^[a-zA-Z0-9._%+-]+@(gmail|googlemail)\.com$/i;
    if (!email || !email.trim() || !gmailRegex.test(email.trim())) {
      errors.email = 'Gmail ID is mandatory. Only valid Gmail addresses (@gmail.com) are accepted.';
    }

    const indianPhoneRegex = /^[6-9]\d{9}$/;
    const digitsOnly = phone.replace(/\D/g, '');
    const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
    if (!cleanNumber || !indianPhoneRegex.test(cleanNumber)) {
      errors.phone = 'Please enter a valid 10-digit Indian mobile number.';
    } else if (!phoneVerified) {
      errors.phone = 'Mobile number must be verified via Phone OTP before registration.';
    }

    if (selectedType === 'PHYSIOTHERAPY' || selectedType === 'OCCUPATIONAL_THERAPY' || selectedType === 'ELDER_CARE') {
      if (!collegeName.trim()) errors.collegeName = 'College / University Name is required.';

      if (courseStatus === 'COMPLETED' && !degreeDocId) {
        errors.degreeDocId = 'Degree Certificate document upload is required for completed status.';
      }
      if (courseStatus === 'CURRENTLY_STUDYING' && !studentIdDocId) {
        errors.degreeDocId = 'College / Student ID document upload is required for currently studying status.';
      }

      if (!profilePhotoDocId) errors.profilePhotoDocId = 'Profile photograph upload is required.';
      if (!aadhaarDocId) errors.aadhaarDocId = 'Aadhaar Card document upload is required.';
      if (!panDocId) errors.panDocId = 'PAN Card document upload is required.';

      if (selectedType === 'ELDER_CARE' && isNurse) {
        if (!nursingQualification.trim()) errors.nursingQualification = 'Nursing Qualification is required.';
        if (!nursingDegreeDocId) errors.nursingDegreeDocId = 'Nursing Degree/Diploma document upload is required.';
      }
    } else if (selectedType === 'LAB_TEST') {
      if (!labName.trim()) errors.labName = 'Laboratory Name is required.';
      if (!addressLine1.trim()) errors.addressLine1 = 'Laboratory Address is required.';
      if (!city.trim()) errors.city = 'City is required.';
      if (!state.trim()) errors.state = 'State is required.';

      const indianPincodeRegex = /^[1-9][0-9]{5}$/;
      if (!pincode.trim() || !indianPincodeRegex.test(pincode.trim())) {
        errors.pincode = 'Please enter a valid 6-digit Indian PIN code.';
      }

      if (!ownerFullName.trim()) errors.ownerFullName = 'Owner Full Name is required.';
      if (!ownerPhotoDocId) errors.ownerPhotoDocId = 'Owner profile photograph upload is required.';
      if (!ownerAadhaarDocId) errors.ownerAadhaarDocId = 'Owner Aadhaar Card document upload is required.';
      if (!ownerPanDocId) errors.ownerPanDocId = 'Owner PAN Card document upload is required.';
      if (!dmltCertDocId) errors.dmltCertDocId = 'DMLT Qualification Certificate document upload is required.';
    }

    setFieldErrors(errors);
    const messages = Object.values(errors);
    if (messages.length > 0) {
      setErrorMsg(messages[0]);
      window.setTimeout(() => {
        focusFirstInvalidField(formRef.current, [
          'fullName',
          'phone',
          'email',
          'collegeName',
          'nursingQualification',
          'labName',
          'addressLine1',
          'city',
          'state',
          'pincode',
          'ownerFullName',
        ]);
      }, 0);
      return false;
    }
    return true;
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!validateForm()) return;

    setLoading(true);
    const digitsOnly = phone.replace(/\D/g, '');
    const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
    const cleanEmail = email.trim().toLowerCase();

    try {
      let endpoint = '/auth/register/customer';
      let payload: any = {};

      if (selectedType === 'PATIENT') {
        payload = {
          email: cleanEmail,
          phone: cleanNumber,
          fullName: fullName.trim(),
          phoneVerificationToken,
          ...(phoneOtp && /^\d{6}$/.test(phoneOtp.trim()) ? { phoneOtp: phoneOtp.trim() } : {}),
        };
      } else if (selectedType === 'PHYSIOTHERAPY' || selectedType === 'OCCUPATIONAL_THERAPY' || selectedType === 'ELDER_CARE') {
        endpoint = '/auth/register/provider';

        let targetCategorySlug = 'physiotherapy';
        if (selectedType === 'OCCUPATIONAL_THERAPY') targetCategorySlug = 'occupational-therapy';
        if (selectedType === 'ELDER_CARE') targetCategorySlug = 'elder-care';

        let catList = categories;
        if (!catList || catList.length === 0) {
          try {
            const catRes = await api.get('/services/categories');
            if (catRes.data?.success && Array.isArray(catRes.data.categories)) {
              catList = catRes.data.categories;
              setCategories(catList);
            }
          } catch {
            // handled on server directory sync
          }
        }

        const matchedCategory = catList.find(
          (c) =>
            c.slug === targetCategorySlug ||
            c.slug.includes(targetCategorySlug.split('-')[0]) ||
            c.name.toLowerCase().includes(targetCategorySlug.split('-')[0])
        );
        const resolvedCatId = matchedCategory?._id || catList[0]?._id;

        payload = {
          email: cleanEmail,
          fullName: fullName.trim(),
          phone: cleanNumber,
          category: resolvedCatId,
          categoryId: resolvedCatId,
          qualification: courseName || selectedType.replace(/_/g, ' '),
          education: {
            collegeName: collegeName.trim(),
            studentIdNumber: studentIdNumber.trim(),
            courseName: courseName.trim(),
            startYear: Number(startYear),
            completionYear: Number(completionYear),
            courseStatus,
          },
          degreeDocId: courseStatus === 'COMPLETED' ? degreeDocId : undefined,
          studentIdDocId: courseStatus === 'CURRENTLY_STUDYING' ? studentIdDocId : undefined,
          experienceType,
          experienceValue: Number(experienceValue),
          experienceWorkplaces: experienceType !== 'FRESHER' ? workplaces : [],
          aadhaarDocId,
          panDocId,
          profilePhotoDocId: profilePhotoDocId || undefined,
          selfieDocId: profilePhotoDocId || undefined,
          isNurse: selectedType === 'ELDER_CARE' ? isNurse : false,
          nursingDetails:
            selectedType === 'ELDER_CARE' && isNurse
              ? {
                  qualification: nursingQualification.trim(),
                  registrationNumber: nursingRegistrationNumber.trim(),
                  degreeDocId: nursingDegreeDocId,
                  registrationDocId: nursingRegDocId,
                }
              : undefined,
          chargesPerSession: 800,
          homeVisitAvailable: true,
          clinicVisitAvailable: true,
          gender: providerGender,
          phoneVerificationToken,
          ...(phoneOtp && /^\d{6}$/.test(phoneOtp.trim()) ? { phoneOtp: phoneOtp.trim() } : {}),
        };
      } else if (selectedType === 'LAB_TEST') {
        endpoint = '/auth/register/lab';
        payload = {
          email: cleanEmail,
          labName: labName.trim(),
          labCertNumber: labCertNumber.trim(),
          labCertDocId,
          contactPerson: fullName.trim(),
          phone: cleanNumber,
          addressLine1: addressLine1.trim(),
          city: city.trim(),
          district: district.trim(),
          state: state.trim(),
          pincode: pincode.trim(),
          ownerFullName: ownerFullName.trim(),
          ownerDob: ownerDob || undefined,
          ownerPhotoDocId: ownerPhotoDocId || undefined,
          profilePhotoDocId: ownerPhotoDocId || undefined,
          ownerAadhaarDocId,
          ownerPanDocId,
          dmltQualification: dmltQualification.trim(),
          dmltCertNumber: dmltCertNumber.trim(),
          dmltCertDocId,
          homeSampleCollectionAvailable: true,
          labVisitAvailable: true,
          homeCollectionFee: 150,
          phoneVerificationToken,
          ...(phoneOtp && /^\d{6}$/.test(phoneOtp.trim()) ? { phoneOtp: phoneOtp.trim() } : {}),
        };
      }

      const res = await api.post(endpoint, payload);
      if (res.data.success) {
        toast.success('Account created successfully.');
        const registrationName =
          selectedType === 'LAB_TEST' ? ownerFullName.trim() || fullName.trim() : fullName.trim();
        login(res.data.token, {
          ...res.data.user,
          ...(registrationName ? { fullName: registrationName } : {}),
          ...(selectedType === 'LAB_TEST' && labName.trim() ? { labName: labName.trim() } : {}),
        });
        if (selectedType === 'PATIENT') {
          navigate('/');
        } else if (selectedType === 'LAB_TEST') {
          navigate('/lab/dashboard');
        } else {
          navigate('/provider/dashboard');
        }
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Registration failed. Check all required fields and try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const renderFieldError = (fieldKey: string) => {
    if (!fieldErrors[fieldKey]) return null;
    return (
      <div role="alert" className="ui-field__error">
        <AlertCircle size={14} strokeWidth={2} aria-hidden="true" />
        <span>{fieldErrors[fieldKey]}</span>
      </div>
    );
  };

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '760px' }}>
      <Card padding="lg">
        <div className="vit-page-header vit-page-header--center" style={{ marginBottom: spacing[4] }}>
          <h1 className="vit-h1" style={{ fontSize: fontSize.xl }}>Create Healthcare Account</h1>
          <p className="vit-subtitle" style={{ fontSize: fontSize.sm }}>
            Select an account category to register on Vitlojas
          </p>
        </div>

        {/* Category Tabs */}
        <div
          role="group"
          aria-label="Registration account category"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 125px), 1fr))',
            gap: spacing[1],
            marginBottom: spacing[6],
            backgroundColor: colors.surfaceSubtle,
            padding: spacing[1],
            borderRadius: radius.md,
            border: `1px solid ${colors.border}`,
          }}
        >
          {ACCOUNT_TYPES.map((tab) => {
            const active = selectedType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleTypeChange(tab.id)}
                style={{
                  minHeight: '44px',
                  padding: `${spacing[2]} ${spacing[2]}`,
                  borderRadius: radius.sm,
                  fontWeight: 700,
                  fontSize: fontSize.xs,
                  backgroundColor: active ? colors.surface : 'transparent',
                  color: active ? colors.primary : colors.textSecondary,
                  border: active ? `1px solid ${colors.primaryBorder}` : '1px solid transparent',
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {selectedType !== 'PATIENT' ? (
          <div
            style={{
              backgroundColor: colors.infoBg,
              border: `1px solid ${colors.infoBorder}`,
              padding: `${spacing[3]} ${spacing[4]}`,
              borderRadius: radius.md,
              fontSize: fontSize.sm,
              color: colors.infoText,
              marginBottom: spacing[4],
              display: 'flex',
              alignItems: 'flex-start',
              gap: spacing[2],
            }}
          >
            <Shield size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>
              <strong>Document Verification Required:</strong> Partner accounts remain in{' '}
              <strong>PENDING VERIFICATION</strong> until our team reviews attached certificates and identity records.
            </span>
          </div>
        ) : null}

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
            <AlertCircle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <form ref={formRef} key={selectedType} noValidate onSubmit={handleRegister}>
          {/* Account Credentials */}
          <Card padding="md" variant="subtle" style={{ marginBottom: spacing[4] }}>
            <div style={{ borderBottom: `1px solid ${colors.border}`, paddingBottom: spacing[3], marginBottom: spacing[4] }}>
              <h2 className="vit-h2" style={{ fontSize: fontSize.base, margin: 0 }}>
                Account Credentials
              </h2>
              <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: `${spacing[1]} 0 0 0` }}>
                Mobile number and Gmail ID are required and unique across Vitlojas.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
              <Input
                name="fullName"
                label={selectedType === 'LAB_TEST' ? 'Contact Person Name' : 'Full Legal Name'}
                type="text"
                required
                autoComplete="name"
                value={fullName}
                error={fieldErrors.fullName}
                placeholder="Enter full name"
                onChange={(e) => {
                  setFullName(e.target.value);
                  clearFieldError('fullName');
                }}
                onBlur={(e) => validateSingleField('fullName', e.target.value)}
              />

              {/* Phone & OTP Verification */}
              <div
                style={{
                  backgroundColor: phoneVerified ? colors.successBg : colors.surface,
                  border: `1px solid ${phoneVerified ? colors.successBorder : colors.borderStrong}`,
                  borderRadius: radius.md,
                  padding: spacing[4],
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: spacing[2],
                    marginBottom: spacing[2],
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text, display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
                    <Smartphone size={15} strokeWidth={2} aria-hidden="true" />
                    Mobile Number (+91) <span style={{ color: colors.dangerText }}>*</span>
                  </span>
                  {phoneVerified ? <Badge variant="success">Verified</Badge> : null}
                </div>

                {!phoneVerified ? (
                  <>
                    <div style={{ display: 'flex', gap: spacing[2], alignItems: 'flex-start', flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: '180px' }}>
                        <Input
                          name="phone"
                          label="10-Digit Mobile Number"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          maxLength={10}
                          value={phone}
                          error={fieldErrors.phone}
                          disabled={phoneLoading || phoneOtpSent}
                          placeholder="9876543210"
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/\D/g, '');
                            setPhone(cleaned);
                            clearFieldError('phone');
                          }}
                        />
                      </div>

                      <div style={{ paddingTop: '24px' }}>
                        {!phoneOtpSent ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="md"
                            loading={phoneLoading}
                            loadingText="Sending..."
                            disabled={phone.length !== 10}
                            onClick={() => void handleSendPhoneOtp()}
                          >
                            Send OTP
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="md"
                            onClick={() => {
                              setPhoneOtpSent(false);
                              setPhoneOtp('');
                              setPhoneDevOtp(null);
                            }}
                          >
                            Change Number
                          </Button>
                        )}
                      </div>
                    </div>

                    {phoneError ? (
                      <div role="alert" className="ui-field__error" style={{ marginTop: spacing[2] }}>
                        <AlertCircle size={14} strokeWidth={2} aria-hidden="true" />
                        <span>{phoneError}</span>
                      </div>
                    ) : null}

                    {phoneDevOtp ? (
                      <div
                        role="status"
                        style={{
                          backgroundColor: colors.successBg,
                          border: `1px solid ${colors.successBorder}`,
                          color: colors.successText,
                          padding: `${spacing[2]} ${spacing[3]}`,
                          borderRadius: radius.xs,
                          fontSize: fontSize.xs,
                          marginTop: spacing[2],
                        }}
                      >
                        Test Phone OTP: <strong>{phoneDevOtp}</strong>
                      </div>
                    ) : null}

                    {phoneOtpSent ? (
                      <div
                        style={{
                          marginTop: spacing[3],
                          padding: spacing[3],
                          backgroundColor: colors.surfaceSubtle,
                          borderRadius: radius.sm,
                          border: `1px solid ${colors.border}`,
                        }}
                      >
                        <div style={{ display: 'flex', gap: spacing[2], alignItems: 'flex-end', flexWrap: 'wrap' }}>
                          <div style={{ flex: 1, minWidth: '160px' }}>
                            <Input
                              label="6-Digit Mobile OTP"
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={6}
                              value={phoneOtp}
                              onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, ''))}
                              placeholder="123456"
                              style={{ textAlign: 'center', letterSpacing: '4px', fontWeight: 700 }}
                            />
                          </div>
                          <Button
                            type="button"
                            variant="primary"
                            size="md"
                            loading={phoneLoading}
                            loadingText="Verifying..."
                            disabled={phoneOtp.length < 4}
                            onClick={() => void handleVerifyPhoneOtp()}
                          >
                            Verify Phone
                          </Button>
                        </div>
                        <div style={{ marginTop: spacing[2], fontSize: fontSize.xs, color: colors.textMuted }}>
                          {phoneCountdown > 0 ? (
                            <span>Resend in {phoneCountdown}s</span>
                          ) : (
                            <Button type="button" variant="ghost" size="sm" onClick={() => void handleSendPhoneOtp()}>
                              Resend Phone OTP
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] }}>
                    <span style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.successText }}>
                      +91 {phone}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setPhoneVerified(false);
                        setPhoneOtpSent(false);
                        setPhoneVerificationToken('');
                      }}
                    >
                      Change Number
                    </Button>
                  </div>
                )}
              </div>

              <Input
                name="email"
                label="Gmail Address"
                type="email"
                autoComplete="email"
                required
                value={email}
                error={fieldErrors.email}
                leftAdornment={<Mail size={16} strokeWidth={2} aria-hidden="true" />}
                helperText="Only @gmail.com addresses are accepted for profile updates."
                placeholder="yourname@gmail.com"
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
                onBlur={(e) => validateSingleField('email', e.target.value)}
              />
            </div>
          </Card>

          {/* Provider Forms (Physio / OT / Elder Care) */}
          {(selectedType === 'PHYSIOTHERAPY' || selectedType === 'OCCUPATIONAL_THERAPY' || selectedType === 'ELDER_CARE') ? (
            <>
              <Card padding="md" style={{ marginBottom: spacing[4] }}>
                <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[1] }}>
                  Provider Gender
                </h2>
                <p style={{ fontSize: fontSize.xs, color: colors.textMuted, margin: `0 0 ${spacing[3]} 0` }}>
                  Used for safe patient-provider matching during home visit bookings.
                </p>
                <div
                  role="radiogroup"
                  aria-label="Provider gender"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 160px), 1fr))', gap: spacing[2] }}
                >
                  {(
                    [
                      { id: 'MALE', label: 'Male' },
                      { id: 'FEMALE', label: 'Female' },
                      { id: 'UNDISCLOSED', label: 'Prefer not to disclose' },
                    ] as const
                  ).map((opt) => {
                    const checked = providerGender === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        onClick={() => setProviderGender(opt.id)}
                        style={{
                          minHeight: '44px',
                          padding: `${spacing[2]} ${spacing[3]}`,
                          borderRadius: radius.sm,
                          border: checked ? `2px solid ${colors.primary}` : `1px solid ${colors.borderStrong}`,
                          backgroundColor: checked ? colors.primaryLight : colors.surface,
                          fontWeight: checked ? 700 : 500,
                          fontSize: fontSize.sm,
                          color: checked ? colors.primary : colors.textSecondary,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </Card>

              <Card padding="md" style={{ marginBottom: spacing[4] }}>
                <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[4] }}>
                  Education &amp; Degree Information
                </h2>

                <div className="vit-grid--2" style={{ marginBottom: spacing[4] }}>
                  <Input
                    name="collegeName"
                    label="College / University Name"
                    type="text"
                    required
                    value={collegeName}
                    error={fieldErrors.collegeName}
                    placeholder="e.g. AIIMS / City Medical College"
                    onChange={(e) => {
                      setCollegeName(e.target.value);
                      clearFieldError('collegeName');
                    }}
                    onBlur={(e) => validateSingleField('collegeName', e.target.value)}
                  />
                  <Input
                    name="studentIdNumber"
                    label="College / Student ID Number"
                    type="text"
                    value={studentIdNumber}
                    placeholder="e.g. STU-2021-88"
                    onChange={(e) => setStudentIdNumber(e.target.value)}
                  />
                </div>

                <div className="vit-grid" style={{ marginBottom: spacing[4] }}>
                  <Input
                    label="Course Name"
                    type="text"
                    value={courseName}
                    placeholder="e.g. B.P.T / M.P.T / Nursing Diploma"
                    onChange={(e) => setCourseName(e.target.value)}
                  />
                  <Input
                    label="Start Year"
                    type="number"
                    inputMode="numeric"
                    value={startYear}
                    onChange={(e) => setStartYear(Number(e.target.value))}
                  />
                  <Input
                    label="Completion Year"
                    type="number"
                    inputMode="numeric"
                    value={completionYear}
                    onChange={(e) => setCompletionYear(Number(e.target.value))}
                  />
                </div>

                <div style={{ marginBottom: spacing[4] }}>
                  <div style={{ fontSize: fontSize.sm, fontWeight: 600, color: colors.text, marginBottom: spacing[2] }}>
                    Course Status <span style={{ color: colors.dangerText }}>*</span>
                  </div>
                  <div style={{ display: 'flex', gap: spacing[4], flexWrap: 'wrap' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[2], minHeight: '44px', cursor: 'pointer', fontSize: fontSize.sm, fontWeight: 600 }}>
                      <input
                        type="radio"
                        name="courseStatus"
                        value="COMPLETED"
                        checked={courseStatus === 'COMPLETED'}
                        onChange={() => setCourseStatus('COMPLETED')}
                        style={{ accentColor: colors.primary }}
                      />
                      Completed
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[2], minHeight: '44px', cursor: 'pointer', fontSize: fontSize.sm, fontWeight: 600 }}>
                      <input
                        type="radio"
                        name="courseStatus"
                        value="CURRENTLY_STUDYING"
                        checked={courseStatus === 'CURRENTLY_STUDYING'}
                        onChange={() => setCourseStatus('CURRENTLY_STUDYING')}
                        style={{ accentColor: colors.primary }}
                      />
                      Currently Studying
                    </label>
                  </div>
                </div>

                {courseStatus === 'COMPLETED' ? (
                  <FileUploadComponent
                    label="Degree / Certificate Document"
                    documentType="DEGREE"
                    required
                    currentDocId={degreeDocId}
                    onUploadSuccess={(docId) => {
                      setDegreeDocId(docId);
                      clearFieldError('degreeDocId');
                    }}
                  />
                ) : (
                  <FileUploadComponent
                    label="College / Student ID Document"
                    documentType="STUDENT_ID"
                    required
                    currentDocId={studentIdDocId}
                    onUploadSuccess={(docId) => {
                      setStudentIdDocId(docId);
                      clearFieldError('degreeDocId');
                    }}
                  />
                )}
                {renderFieldError('degreeDocId')}
              </Card>

              <Card padding="md" style={{ marginBottom: spacing[4] }}>
                <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[4] }}>
                  Professional Experience
                </h2>
                <div className="vit-grid--2" style={{ marginBottom: spacing[4] }}>
                  <Select
                    label="Experience Type"
                    value={experienceType}
                    onChange={(e) => setExperienceType(e.target.value as any)}
                    options={[
                      { value: 'FRESHER', label: 'Fresher / No Experience' },
                      { value: 'MONTHS', label: 'Experience in Months' },
                      { value: 'YEARS', label: 'Experience in Years' },
                    ]}
                  />
                  {experienceType !== 'FRESHER' ? (
                    <Input
                      label={`Exact Experience (${experienceType})`}
                      type="number"
                      min={1}
                      value={experienceValue}
                      onChange={(e) => setExperienceValue(Number(e.target.value))}
                    />
                  ) : null}
                </div>

                {experienceType !== 'FRESHER' ? (
                  <div>
                    <div style={{ fontSize: fontSize.sm, fontWeight: 600, color: colors.text, marginBottom: spacing[2] }}>
                      Workplace History (Clinic / Hospital Name)
                    </div>
                    {workplaces.map((wp, idx) => (
                      <Card key={idx} padding="sm" variant="subtle" style={{ marginBottom: spacing[3] }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing[2] }}>
                          <span style={{ fontWeight: 700, fontSize: fontSize.sm }}>Workplace #{idx + 1}</span>
                          {workplaces.length > 1 ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeWorkplaceRow(idx)}
                              style={{ color: colors.dangerText }}
                            >
                              Remove
                            </Button>
                          ) : null}
                        </div>
                        <div className="vit-grid" style={{ marginBottom: spacing[3] }}>
                          <Input
                            label="Facility Name"
                            type="text"
                            placeholder="Clinic / Hospital Name"
                            value={wp.facilityName}
                            onChange={(e) => updateWorkplace(idx, 'facilityName', e.target.value)}
                          />
                          <Input
                            label="From Year"
                            type="number"
                            placeholder="2021"
                            value={wp.fromYear}
                            onChange={(e) => updateWorkplace(idx, 'fromYear', Number(e.target.value))}
                          />
                          <Input
                            label="To Year"
                            type="number"
                            placeholder="2024"
                            value={wp.toYear}
                            onChange={(e) => updateWorkplace(idx, 'toYear', Number(e.target.value))}
                          />
                        </div>
                        <FileUploadComponent
                          label="Experience Certificate Document"
                          documentType="EXPERIENCE_CERT"
                          currentDocId={wp.certificateDocId}
                          onUploadSuccess={(docId) => updateWorkplace(idx, 'certificateDocId', docId)}
                        />
                      </Card>
                    ))}
                    <Button type="button" variant="secondary" size="sm" onClick={addWorkplaceRow}>
                      + Add Experience Workplace
                    </Button>
                  </div>
                ) : null}
              </Card>

              {selectedType === 'ELDER_CARE' ? (
                <Card padding="md" style={{ marginBottom: spacing[4] }}>
                  <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[2] }}>
                    Nursing Qualification Details
                  </h2>
                  <div style={{ marginBottom: spacing[3] }}>
                    <div style={{ fontSize: fontSize.sm, fontWeight: 600, marginBottom: spacing[2] }}>Are you a Nurse?</div>
                    <div style={{ display: 'flex', gap: spacing[4], flexWrap: 'wrap' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[2], minHeight: '44px', cursor: 'pointer', fontSize: fontSize.sm, fontWeight: 600 }}>
                        <input type="radio" name="isNurse" value="yes" checked={isNurse} onChange={() => setIsNurse(true)} style={{ accentColor: colors.primary }} />
                        Yes (Certified Nurse)
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[2], minHeight: '44px', cursor: 'pointer', fontSize: fontSize.sm, fontWeight: 600 }}>
                        <input type="radio" name="isNurse" value="no" checked={!isNurse} onChange={() => setIsNurse(false)} style={{ accentColor: colors.primary }} />
                        No (Caregiver / Elder Care Assistant)
                      </label>
                    </div>
                  </div>

                  {isNurse ? (
                    <Card padding="md" variant="subtle" style={{ backgroundColor: colors.successBg, borderColor: colors.successBorder }}>
                      <div className="vit-grid--2" style={{ marginBottom: spacing[4] }}>
                        <Input
                          name="nursingQualification"
                          label="Nursing Qualification"
                          type="text"
                          required
                          placeholder="e.g. GNM / B.Sc Nursing"
                          value={nursingQualification}
                          error={fieldErrors.nursingQualification}
                          onChange={(e) => {
                            setNursingQualification(e.target.value);
                            clearFieldError('nursingQualification');
                          }}
                          onBlur={(e) => validateSingleField('nursingQualification', e.target.value)}
                        />
                        <Input
                          label="Nursing Registration Number"
                          type="text"
                          placeholder="e.g. NURS-2022-9988"
                          value={nursingRegistrationNumber}
                          onChange={(e) => setNursingRegistrationNumber(e.target.value)}
                        />
                      </div>

                      <div className="vit-grid--2">
                        <div>
                          <FileUploadComponent
                            label="Nursing Degree / Diploma Document"
                            documentType="NURSING_DEGREE"
                            required
                            currentDocId={nursingDegreeDocId}
                            onUploadSuccess={(docId) => {
                              setNursingDegreeDocId(docId);
                              clearFieldError('nursingDegreeDocId');
                            }}
                          />
                          {renderFieldError('nursingDegreeDocId')}
                        </div>
                        <FileUploadComponent
                          label="Nursing Registration Certificate Document"
                          documentType="NURSING_REG"
                          currentDocId={nursingRegDocId}
                          onUploadSuccess={(docId) => setNursingRegDocId(docId)}
                        />
                      </div>
                    </Card>
                  ) : null}
                </Card>
              ) : null}

              <Card padding="md" style={{ marginBottom: spacing[4] }}>
                <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[4] }}>
                  Identity &amp; Financial Documents
                </h2>
                <div style={{ marginBottom: spacing[4] }}>
                  <FileUploadComponent
                    label="Profile Photograph"
                    documentType="PROFILE_PHOTO"
                    required
                    imageOnly
                    currentDocId={profilePhotoDocId}
                    onUploadSuccess={(docId) => {
                      setProfilePhotoDocId(docId);
                      clearFieldError('profilePhotoDocId');
                    }}
                    onRemove={() => setProfilePhotoDocId(null)}
                  />
                  {renderFieldError('profilePhotoDocId')}
                </div>
                <div className="vit-grid--2">
                  <div>
                    <FileUploadComponent
                      label="Aadhaar Card Document"
                      documentType="AADHAAR"
                      required
                      currentDocId={aadhaarDocId}
                      onUploadSuccess={(docId) => {
                        setAadhaarDocId(docId);
                        clearFieldError('aadhaarDocId');
                      }}
                    />
                    {renderFieldError('aadhaarDocId')}
                  </div>
                  <div>
                    <FileUploadComponent
                      label="PAN Card Document"
                      documentType="PAN"
                      required
                      currentDocId={panDocId}
                      onUploadSuccess={(docId) => {
                        setPanDocId(docId);
                        clearFieldError('panDocId');
                      }}
                    />
                    {renderFieldError('panDocId')}
                  </div>
                </div>
              </Card>
            </>
          ) : null}

          {/* Lab Form */}
          {selectedType === 'LAB_TEST' ? (
            <>
              <Card padding="md" style={{ marginBottom: spacing[4] }}>
                <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[4] }}>
                  Laboratory Center Information
                </h2>

                <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
                  <Input
                    name="labName"
                    label="Laboratory Name"
                    type="text"
                    required
                    value={labName}
                    error={fieldErrors.labName}
                    placeholder="e.g. Apex Diagnostic & Pathology Lab"
                    onChange={(e) => {
                      setLabName(e.target.value);
                      clearFieldError('labName');
                    }}
                    onBlur={(e) => validateSingleField('labName', e.target.value)}
                  />

                  <div className="vit-grid--2">
                    <Input
                      label="Laboratory Registration / License Number"
                      type="text"
                      value={labCertNumber}
                      placeholder="e.g. LAB-REG-2023-889"
                      onChange={(e) => setLabCertNumber(e.target.value)}
                    />
                    <FileUploadComponent
                      label="Laboratory Registration Certificate"
                      documentType="LAB_CERT"
                      currentDocId={labCertDocId}
                      onUploadSuccess={(docId) => setLabCertDocId(docId)}
                    />
                  </div>

                  <Input
                    name="addressLine1"
                    label="Complete Laboratory Address"
                    type="text"
                    required
                    autoComplete="street-address"
                    value={addressLine1}
                    error={fieldErrors.addressLine1}
                    placeholder="Plot No, Street Name, Landmark"
                    onChange={(e) => {
                      setAddressLine1(e.target.value);
                      clearFieldError('addressLine1');
                    }}
                    onBlur={(e) => validateSingleField('addressLine1', e.target.value)}
                  />

                  <div className="vit-grid--2">
                    <Input
                      name="city"
                      label="City"
                      type="text"
                      required
                      value={city}
                      error={fieldErrors.city}
                      placeholder="e.g. Indore"
                      onChange={(e) => {
                        setCity(e.target.value);
                        clearFieldError('city');
                      }}
                      onBlur={(e) => validateSingleField('city', e.target.value)}
                    />
                    <Input
                      label="District"
                      type="text"
                      value={district}
                      placeholder="e.g. Indore District"
                      onChange={(e) => setDistrict(e.target.value)}
                    />
                    <Input
                      name="state"
                      label="State"
                      type="text"
                      required
                      value={state}
                      error={fieldErrors.state}
                      placeholder="e.g. Madhya Pradesh"
                      onChange={(e) => {
                        setState(e.target.value);
                        clearFieldError('state');
                      }}
                      onBlur={(e) => validateSingleField('state', e.target.value)}
                    />
                    <Input
                      name="pincode"
                      label="Pincode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      required
                      maxLength={6}
                      value={pincode}
                      error={fieldErrors.pincode}
                      placeholder="452001"
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setPincode(clean);
                        clearFieldError('pincode');
                      }}
                      onBlur={(e) => validateSingleField('pincode', e.target.value)}
                    />
                  </div>
                </div>
              </Card>

              <Card padding="md" style={{ marginBottom: spacing[4] }}>
                <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[4] }}>
                  Laboratory Owner Identity Details
                </h2>

                <div className="vit-grid--2" style={{ marginBottom: spacing[4] }}>
                  <Input
                    name="ownerFullName"
                    label="Owner Full Name"
                    type="text"
                    required
                    value={ownerFullName}
                    error={fieldErrors.ownerFullName}
                    placeholder="Lab Owner Name"
                    onChange={(e) => {
                      setOwnerFullName(e.target.value);
                      clearFieldError('ownerFullName');
                    }}
                    onBlur={(e) => validateSingleField('ownerFullName', e.target.value)}
                  />
                  <Input
                    label="Owner Date of Birth (Optional)"
                    type="date"
                    value={ownerDob}
                    onChange={(e) => setOwnerDob(e.target.value)}
                  />
                </div>

                <div style={{ marginBottom: spacing[4] }}>
                  <FileUploadComponent
                    label="Owner Profile Photograph"
                    documentType="PROFILE_PHOTO"
                    required
                    imageOnly
                    currentDocId={ownerPhotoDocId}
                    onUploadSuccess={(docId) => {
                      setOwnerPhotoDocId(docId);
                      clearFieldError('ownerPhotoDocId');
                    }}
                    onRemove={() => setOwnerPhotoDocId(null)}
                  />
                  {renderFieldError('ownerPhotoDocId')}
                </div>

                <div className="vit-grid--2">
                  <div>
                    <FileUploadComponent
                      label="Owner Aadhaar Card Document"
                      documentType="OWNER_AADHAAR"
                      required
                      currentDocId={ownerAadhaarDocId}
                      onUploadSuccess={(docId) => {
                        setOwnerAadhaarDocId(docId);
                        clearFieldError('ownerAadhaarDocId');
                      }}
                    />
                    {renderFieldError('ownerAadhaarDocId')}
                  </div>
                  <div>
                    <FileUploadComponent
                      label="Owner PAN Card Document"
                      documentType="OWNER_PAN"
                      required
                      currentDocId={ownerPanDocId}
                      onUploadSuccess={(docId) => {
                        setOwnerPanDocId(docId);
                        clearFieldError('ownerPanDocId');
                      }}
                    />
                    {renderFieldError('ownerPanDocId')}
                  </div>
                </div>
              </Card>

              <Card padding="md" style={{ marginBottom: spacing[4] }}>
                <h2 className="vit-h2" style={{ fontSize: fontSize.base, marginBottom: spacing[4] }}>
                  DMLT Technician / Director Qualification
                </h2>
                <div className="vit-grid--2" style={{ marginBottom: spacing[4] }}>
                  <Input
                    label="DMLT Qualification / Degree"
                    type="text"
                    value={dmltQualification}
                    placeholder="e.g. DMLT / B.Sc MLT"
                    onChange={(e) => setDmltQualification(e.target.value)}
                  />
                  <Input
                    label="DMLT Certificate Number"
                    type="text"
                    value={dmltCertNumber}
                    placeholder="e.g. DMLT-IND-8877"
                    onChange={(e) => setDmltCertNumber(e.target.value)}
                  />
                </div>

                <FileUploadComponent
                  label="DMLT Degree / Certificate Document"
                  documentType="DMLT_CERT"
                  required
                  currentDocId={dmltCertDocId}
                  onUploadSuccess={(docId) => {
                    setDmltCertDocId(docId);
                    clearFieldError('dmltCertDocId');
                  }}
                />
                {renderFieldError('dmltCertDocId')}
              </Card>
            </>
          ) : null}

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
              }}
            >
              {errorMsg}
            </div>
          ) : null}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={loading}
            loadingText="Creating Account..."
          >
            {selectedType === 'PATIENT'
              ? 'Create Patient Account'
              : `Register as ${selectedType.replace(/_/g, ' ')} Specialist`}
          </Button>
        </form>
      </Card>
    </div>
  );
};

/* ============================================================================
   5. CHANGE PASSWORD PAGE (with PasswordInput show/hide & inline validation)
   ============================================================================ */
export const ChangePasswordPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const validateField = (field: 'currentPassword' | 'newPassword' | 'confirmPassword', val: string): string => {
    if (field === 'currentPassword' && !val) return 'Current Password is required.';
    if (field === 'newPassword' && val.length < 6) return 'New Password must be at least 6 characters.';
    if (field === 'confirmPassword' && val !== newPassword) return 'Passwords do not match.';
    return '';
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const nextErrors: Record<string, string> = {};
    const eCurr = validateField('currentPassword', currentPassword);
    if (eCurr) nextErrors.currentPassword = eCurr;
    const eNew = validateField('newPassword', newPassword);
    if (eNew) nextErrors.newPassword = eNew;
    const eConf = validateField('confirmPassword', confirmPassword);
    if (eConf) nextErrors.confirmPassword = eConf;
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      window.setTimeout(() => {
        focusFirstInvalidField(formRef.current, ['currentPassword', 'newPassword', 'confirmPassword']);
      }, 0);
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });

      if (res.data.success) {
        setSuccessMsg(res.data.message || 'Password changed successfully.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to change password. Check your current password.');
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="vit-page vit-page--narrow" style={{ maxWidth: '480px' }}>
        <Card padding="lg" style={{ textAlign: 'center' }}>
          <h1 className="vit-h1" style={{ fontSize: fontSize.xl, marginBottom: spacing[2] }}>
            Authentication Required
          </h1>
          <p style={{ color: colors.textMuted, fontSize: fontSize.sm, marginBottom: spacing[4] }}>
            Please sign in to change your account password.
          </p>
          <Button variant="primary" onClick={() => navigate('/auth/login')}>
            Go to Login
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '480px' }}>
      <Card padding="lg">
        <div style={{ textAlign: 'center', marginBottom: spacing[6] }}>
          <h1 className="vit-h1" style={{ fontSize: fontSize.xl, marginBottom: spacing[1] }}>
            Change Password
          </h1>
          <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: 0 }}>
            Update credentials for <strong>{user.email}</strong>
          </p>
        </div>

        {successMsg ? (
          <div
            role="status"
            style={{
              backgroundColor: colors.successBg,
              color: colors.successText,
              padding: spacing[4],
              borderRadius: radius.sm,
              marginBottom: spacing[4],
              fontSize: fontSize.sm,
              border: `1px solid ${colors.successBorder}`,
              display: 'flex',
              alignItems: 'center',
              gap: spacing[2],
            }}
          >
            <CheckCircle2 size={18} strokeWidth={2} aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        ) : null}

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
              display: 'flex',
              alignItems: 'center',
              gap: spacing[2],
            }}
          >
            <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <form ref={formRef} onSubmit={handleChangePassword} noValidate>
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
            <PasswordInput
              name="currentPassword"
              label="Current Password"
              required
              autoComplete="current-password"
              value={currentPassword}
              error={fieldErrors.currentPassword}
              placeholder="Enter current password"
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (fieldErrors.currentPassword) {
                  setFieldErrors((p) => ({ ...p, currentPassword: validateField('currentPassword', e.target.value) }));
                }
              }}
              onBlur={(e) => setFieldErrors((p) => ({ ...p, currentPassword: validateField('currentPassword', e.target.value) }))}
            />

            <PasswordInput
              name="newPassword"
              label="New Password"
              required
              autoComplete="new-password"
              value={newPassword}
              error={fieldErrors.newPassword}
              placeholder="Minimum 6 characters"
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (fieldErrors.newPassword) {
                  setFieldErrors((p) => ({ ...p, newPassword: validateField('newPassword', e.target.value) }));
                }
              }}
              onBlur={(e) => setFieldErrors((p) => ({ ...p, newPassword: validateField('newPassword', e.target.value) }))}
            />

            <PasswordInput
              name="confirmPassword"
              label="Confirm New Password"
              required
              autoComplete="new-password"
              value={confirmPassword}
              error={fieldErrors.confirmPassword}
              placeholder="Re-enter new password"
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((p) => ({ ...p, confirmPassword: validateField('confirmPassword', e.target.value) }));
                }
              }}
              onBlur={(e) => setFieldErrors((p) => ({ ...p, confirmPassword: validateField('confirmPassword', e.target.value) }))}
            />

            <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} loadingText="Updating Password...">
              Update Password
            </Button>
          </div>
        </form>

        <div
          style={{
            textAlign: 'center',
            marginTop: spacing[6],
            paddingTop: spacing[4],
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          <Button type="button" variant="ghost" size="sm" leftIcon={<ArrowLeft size={15} strokeWidth={2} />} onClick={() => navigate(-1)}>
            Back
          </Button>
        </div>
      </Card>
    </div>
  );
};
