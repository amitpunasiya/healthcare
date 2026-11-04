import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link, useParams } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { UserRole, ServiceCategory } from '../types';

export const LoginPage: React.FC = () => {
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [emailWarning, setEmailWarning] = useState('');
  const [accounts, setAccounts] = useState<any[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [accountSelectionToken, setAccountSelectionToken] = useState<string>('');

  const { sendLoginOtp, verifyLoginOtp } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectPath = searchParams.get('redirect') || '/';

  useEffect(() => {
    let timer: any;
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [countdown]);

  const navigateAfterAuth = (role?: string) => {
    if (role === 'CUSTOMER' || !role) {
      const hasPendingBooking = sessionStorage.getItem('pending_booking_state');
      if (hasPendingBooking || redirectPath.includes('/book')) {
        navigate('/book');
      } else {
        navigate(redirectPath === '/' ? '/customer/dashboard' : redirectPath);
      }
    } else if (role === 'PROVIDER') navigate('/provider/dashboard');
    else if (role === 'CLINIC') navigate('/clinic/dashboard');
    else if (role === 'LAB') navigate('/lab/dashboard');
    else if (role === 'ADMIN') window.location.href = 'http://localhost:5174';
  };

  const handlePhoneChange = (val: string) => {
    setErrorMsg('');
    if (val.includes('@')) {
      setEmailWarning('Gmail ID / Email cannot be used for login. Vitlojas login is strictly permitted via registered mobile number OTP.');
    } else {
      setEmailWarning('');
    }
    // Keep only numbers and plus prefix
    const cleaned = val.replace(/[^\d+]/g, '');
    setPhone(cleaned);
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (phone.includes('@') || emailWarning) {
      setErrorMsg('Gmail ID / Email cannot be used for login. Vitlojas login is strictly permitted via registered mobile number OTP.');
      return;
    }

    const digitsOnly = phone.replace(/\D/g, '');
    const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
    if (cleanNumber.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit registered Indian mobile number.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setDevOtp(null);
    setAccounts([]);
    setAccountSelectionToken('');

    try {
      const res = await sendLoginOtp(cleanNumber);
      if (res.success) {
        setOtpSent(true);
        setCountdown(60);
        if (res.devOtp) {
          setDevOtp(res.devOtp);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to send OTP. Please ensure this number is registered.');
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
      setErrorMsg('Please enter the 6-digit verification code sent to your phone.');
      return;
    }

    const digitsOnly = phone.replace(/\D/g, '');
    const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;

    setLoading(true);
    setErrorMsg('');

    try {
      const res = await verifyLoginOtp(
        cleanNumber,
        otp ? otp.trim() : undefined,
        selectedAccountId || undefined,
        accountSelectionToken || undefined
      );
      if (res.requiresAccountSelection && Array.isArray(res.accounts)) {
        setAccounts(res.accounts);
        if (res.accountSelectionToken) {
          setAccountSelectionToken(res.accountSelectionToken);
        }
        setErrorMsg('Multiple profiles found for this mobile number. Click on the profile you wish to sign into:');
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
    <div className="container" style={{ padding: '4rem 1.5rem', maxWidth: '480px' }}>
      <div className="card" style={{ padding: '2.5rem', borderRadius: '18px', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01)' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '56px',
            height: '56px',
            borderRadius: '16px',
            backgroundColor: '#eff6ff',
            color: 'var(--primary)',
            marginBottom: '1rem',
            fontSize: '1.5rem'
          }}>
            📱
          </div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.4rem' }}>
            Vitlojas Secure Login
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            Login using your registered mobile number via Phone OTP
          </p>
        </div>

        {emailWarning && (
          <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.85rem 1rem', borderRadius: '10px', marginBottom: '1.25rem', fontSize: '0.85rem', lineHeight: '1.4' }}>
            🚫 <strong>Gmail ID Disabled for Login:</strong> {emailWarning}
          </div>
        )}

        {errorMsg && (
          <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1.25rem', fontSize: '0.875rem' }}>
            ⚠️ {errorMsg}
          </div>
        )}

        {devOtp && (
          <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
            🔑 <strong>Test OTP Code:</strong> <span style={{ fontFamily: 'monospace', fontSize: '1.1rem', fontWeight: 700, letterSpacing: '2px', marginLeft: '6px' }}>{devOtp}</span>
          </div>
        )}

        {accounts.length > 0 ? (
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '0.85rem 1rem', marginBottom: '1rem', fontSize: '0.85rem', color: '#1e40af' }}>
              👤 <strong>Multiple profiles found:</strong> Please select which profile you want to sign into with this mobile number.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  onClick={() => !loading && handleSelectAccountLogin(acc.id)}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '12px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.05)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#cbd5e1')}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
                      <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>{acc.fullName}</strong>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: '4px', backgroundColor: '#e0f2fe', color: '#0369a1' }}>
                        {acc.role}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      ID: <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{acc.carePulseId}</span> • {acc.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    className="btn btn-primary"
                    style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem', borderRadius: '8px' }}
                  >
                    {loading && selectedAccountId === acc.id ? 'Signing In...' : 'Sign In →'}
                  </button>
                </div>
              ))}
            </div>
            <div style={{ textAlign: 'center', marginTop: '1.25rem' }}>
              <button
                type="button"
                onClick={() => { setAccounts([]); setOtpSent(false); setOtp(''); setAccountSelectionToken(''); }}
                style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '0.85rem', cursor: 'pointer', textDecoration: 'underline' }}
              >
                Use a different mobile number
              </button>
            </div>
          </div>
        ) : !otpSent ? (
          <form onSubmit={handleSendOtp}>
            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                Registered Mobile Number
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{
                  padding: '0.65rem 0.85rem',
                  backgroundColor: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  color: '#334155'
                }}>
                  +91
                </span>
                <input
                  type="tel"
                  required
                  autoFocus
                  maxLength={10}
                  value={phone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  className="form-input"
                  style={{ flex: 1, letterSpacing: '0.5px' }}
                  placeholder="9876543210"
                />
              </div>
              <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                Enter your 10-digit registered Indian phone number.
              </small>
            </div>

            <button
              type="submit"
              disabled={loading || Boolean(emailWarning)}
              className="btn btn-primary"
              style={{ width: '100%', padding: '0.75rem', fontWeight: 700, borderRadius: '10px' }}
            >
              {loading ? 'Sending OTP...' : 'Send Login OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp}>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', color: '#475569' }}>
                OTP sent to <strong>+91 {phone}</strong>
              </span>
              <button
                type="button"
                onClick={() => { setOtpSent(false); setOtp(''); setDevOtp(null); }}
                style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
              >
                Change
              </button>
            </div>

            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                Enter 6-Digit OTP
              </label>
              <input
                type="text"
                required
                autoFocus
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                className="form-input"
                style={{ textAlign: 'center', fontSize: '1.5rem', letterSpacing: '8px', fontWeight: 700 }}
                placeholder="••••••"
              />
            </div>

            <button
              type="submit"
              disabled={loading || otp.length < 4}
              className="btn btn-primary"
              style={{ width: '100%', padding: '0.75rem', fontWeight: 700, borderRadius: '10px', marginBottom: '1rem' }}
            >
              {loading ? 'Verifying OTP...' : 'Verify OTP & Log In'}
            </button>

            <div style={{ textAlign: 'center' }}>
              {countdown > 0 ? (
                <span style={{ fontSize: '0.825rem', color: '#64748b' }}>
                  Resend OTP in <strong>{countdown}s</strong>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={loading}
                  style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.825rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Resend OTP
                </button>
              )}
            </div>
          </form>
        )}

        <div style={{ textAlign: 'center', marginTop: '1.75rem', fontSize: '0.875rem', color: 'var(--text-muted)', paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9' }}>
          Don't have an account?{' '}
          <Link to="/auth/register" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none' }}>
            Register Now
          </Link>
        </div>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div className="container" style={{ padding: '4rem 1.5rem', maxWidth: '480px' }}>
      <div className="card" style={{ padding: '2.5rem', borderRadius: '16px', textAlign: 'center' }}>
        <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>📱</div>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
          Passwordless Authentication
        </h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', lineHeight: '1.5', marginBottom: '1.5rem' }}>
          Vitlojas uses secure, instant phone number OTP for all logins. Passwords and password resets are no longer needed.
        </p>
        <button onClick={() => navigate('/auth/login')} className="btn btn-primary" style={{ width: '100%', fontWeight: 700 }}>
          Go to Phone Login
        </button>
      </div>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const { token: urlToken } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const token = urlToken || searchParams.get('token') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const navigate = useNavigate();

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!token) {
      setErrorMsg('Invalid or missing password reset token.');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const res = await api.post('/auth/reset-password', {
        token,
        newPassword,
      });

      if (res.data.success) {
        setSuccessMsg('Your password has been reset successfully! You can now log in with your new password.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to reset password. Token may be invalid or expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container" style={{ padding: '4rem 1.5rem', maxWidth: '480px' }}>
      <div className="card" style={{ padding: '2.5rem', borderRadius: '16px' }}>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800, textAlign: 'center', marginBottom: '0.5rem', color: 'var(--text-main)' }}>
          Reset Password
        </h2>
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '2rem' }}>
          Create a strong new password for your account.
        </p>

        {successMsg ? (
          <div>
            <div style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '1rem', borderRadius: '10px', marginBottom: '1.5rem', fontSize: '0.875rem', border: '1px solid #bbf7d0', textAlign: 'center' }}>
              ✅ {successMsg}
            </div>
            <button
              type="button"
              onClick={() => navigate('/auth/login')}
              className="btn btn-primary"
              style={{ width: '100%', fontWeight: 700 }}
            >
              Proceed to Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleReset}>
            {errorMsg && (
              <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
                ⚠️ {errorMsg}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">New Password</label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="form-input"
                placeholder="••••••••"
                minLength={6}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Confirm New Password</label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="form-input"
                placeholder="••••••••"
                minLength={6}
              />
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary" style={{ width: '100%', marginTop: '1.25rem', fontWeight: 700 }}>
              {loading ? 'Resetting Password...' : 'Reset Password'}
            </button>
          </form>
        )}

        <div style={{ textAlign: 'center', marginTop: '1.75rem', fontSize: '0.9rem', paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9' }}>
          <Link to="/auth/login" style={{ color: 'var(--text-muted)', textDecoration: 'none', fontWeight: 600 }}>
            ← Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};

import { FileUploadComponent } from '../components/FileUploadComponent';

export type RegistrationType = 'PATIENT' | 'PHYSIOTHERAPY' | 'OCCUPATIONAL_THERAPY' | 'LAB_TEST' | 'ELDER_CARE';

export const RegisterPage: React.FC = () => {
  const [selectedType, setSelectedType] = useState<RegistrationType>('PATIENT');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [providerGender, setProviderGender] = useState<'MALE' | 'FEMALE' | 'UNDISCLOSED'>('UNDISCLOSED');

  // Categories fetched from backend for mapping provider categories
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
  const [ownerAadhaarDocId, setOwnerAadhaarDocId] = useState<string | null>(null);
  const [ownerPanDocId, setOwnerPanDocId] = useState<string | null>(null);

  // Lab Qualification
  const [dmltQualification, setDmltQualification] = useState('DMLT / B.Sc MLT');
  const [dmltCertNumber, setDmltCertNumber] = useState('');
  const [dmltCertDocId, setDmltCertDocId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const {
    login,
    sendRegisterPhoneOtp,
    verifyRegisterPhoneOtp,
    sendRegisterEmailOtp,
    verifyRegisterEmailOtp,
  } = useAuth();
  const navigate = useNavigate();

  // Dual Verification State
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState('');
  const [phoneDevOtp, setPhoneDevOtp] = useState<string | null>(null);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneCountdown, setPhoneCountdown] = useState(0);
  const [phoneError, setPhoneError] = useState('');

  const [emailOtp, setEmailOtp] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailVerificationToken, setEmailVerificationToken] = useState('');
  const [emailDevOtp, setEmailDevOtp] = useState<string | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailCountdown, setEmailCountdown] = useState(0);
  const [emailError, setEmailError] = useState('');

  useEffect(() => {
    let timer: any;
    if (phoneCountdown > 0) timer = setTimeout(() => setPhoneCountdown(phoneCountdown - 1), 1000);
    return () => clearTimeout(timer);
  }, [phoneCountdown]);

  useEffect(() => {
    let timer: any;
    if (emailCountdown > 0) timer = setTimeout(() => setEmailCountdown(emailCountdown - 1), 1000);
    return () => clearTimeout(timer);
  }, [emailCountdown]);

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
      }
    } catch (err: any) {
      setPhoneError(err.response?.data?.message || 'Invalid or expired phone OTP.');
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleSendEmailOtp = async () => {
    setEmailError('');
    const gmailRegex = /^[a-zA-Z0-9._%+-]+@(gmail|googlemail)\.com$/i;
    if (!email || !gmailRegex.test(email.trim())) {
      setEmailError('Gmail ID is mandatory. Only valid Gmail addresses (@gmail.com) are accepted.');
      return;
    }

    setEmailLoading(true);
    setEmailDevOtp(null);
    try {
      const res = await sendRegisterEmailOtp(email.trim().toLowerCase());
      if (res.success) {
        setEmailOtpSent(true);
        setEmailCountdown(30);
        if (res.devOtp) setEmailDevOtp(res.devOtp);
      }
    } catch (err: any) {
      setEmailError(err.response?.data?.message || 'Failed to send Gmail OTP. This Gmail ID might already be registered.');
    } finally {
      setEmailLoading(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    setEmailError('');
    if (!emailOtp || emailOtp.trim().length < 4) {
      setEmailError('Enter the 6-digit OTP sent to your Gmail inbox.');
      return;
    }

    setEmailLoading(true);
    try {
      const res = await verifyRegisterEmailOtp(email.trim().toLowerCase(), emailOtp.trim());
      if (res.success) {
        setEmailVerified(true);
        setEmailVerificationToken(res.emailVerificationToken);
      }
    } catch (err: any) {
      setEmailError(err.response?.data?.message || 'Invalid or expired Gmail OTP.');
    } finally {
      setEmailLoading(false);
    }
  };

  // Load Categories on mount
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
    fetchCategories();
  }, []);

  const resetFormFields = (newType: RegistrationType) => {
    setEmail('');
    setPassword('');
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

    // Reset OTP verification
    setPhoneOtp('');
    setPhoneOtpSent(false);
    setPhoneVerified(false);
    setPhoneVerificationToken('');
    setPhoneDevOtp(null);
    setPhoneError('');
    setEmailOtp('');
    setEmailOtpSent(false);
    setEmailVerified(false);
    setEmailVerificationToken('');
    setEmailDevOtp(null);
    setEmailError('');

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
      errors.fullName = selectedType === 'LAB_TEST' ? 'Contact Person Name is required' : 'Full Name is required';
    }

    const gmailRegex = /^[a-zA-Z0-9._%+-]+@(gmail|googlemail)\.com$/i;
    if (!email || !email.trim() || !gmailRegex.test(email.trim())) {
      errors.email = 'Gmail ID is mandatory. Only valid Gmail addresses (@gmail.com) are accepted';
    } else if (!emailVerified) {
      errors.email = 'Gmail ID must be verified via OTP before registration';
    }

    const indianPhoneRegex = /^[6-9]\d{9}$/;
    const digitsOnly = phone.replace(/\D/g, '');
    const cleanNumber = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
    if (!cleanNumber || !indianPhoneRegex.test(cleanNumber)) {
      errors.phone = 'Please enter a valid 10-digit Indian mobile number';
    } else if (!phoneVerified) {
      errors.phone = 'Mobile number must be verified via Phone OTP before registration';
    }

    if (selectedType === 'PHYSIOTHERAPY' || selectedType === 'OCCUPATIONAL_THERAPY' || selectedType === 'ELDER_CARE') {
      if (!collegeName.trim()) errors.collegeName = 'College / University Name is required';

      if (courseStatus === 'COMPLETED' && !degreeDocId) {
        errors.degreeDocId = 'Physiotherapy/Degree Document upload is required for completed status';
      }

      if (!aadhaarDocId) errors.aadhaarDocId = 'Aadhaar Card document upload is required';
      if (!panDocId) errors.panDocId = 'PAN Card document upload is required';

      if (selectedType === 'ELDER_CARE' && isNurse) {
        if (!nursingQualification.trim()) errors.nursingQualification = 'Nursing Qualification is required';
        if (!nursingDegreeDocId) errors.nursingDegreeDocId = 'Nursing Degree/Diploma document upload is required';
      }
    } else if (selectedType === 'LAB_TEST') {
      if (!labName.trim()) errors.labName = 'Laboratory Name is required';
      if (!addressLine1.trim()) errors.addressLine1 = 'Laboratory Address is required';
      if (!city.trim()) errors.city = 'City is required';
      if (!state.trim()) errors.state = 'State is required';

      const indianPincodeRegex = /^[1-9][0-9]{5}$/;
      if (!pincode.trim() || !indianPincodeRegex.test(pincode.trim())) {
        errors.pincode = 'Please enter a valid 6-digit Indian PIN code';
      }

      if (!ownerFullName.trim()) errors.ownerFullName = 'Owner Full Name is required';
      if (!ownerAadhaarDocId) errors.ownerAadhaarDocId = 'Owner Aadhaar Card document upload is required';
      if (!ownerPanDocId) errors.ownerPanDocId = 'Owner PAN Card document upload is required';
      if (!dmltCertDocId) errors.dmltCertDocId = 'DMLT Qualification Certificate document upload is required';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!phoneVerified) {
      setErrorMsg('Mobile number must be verified via Phone OTP before registration.');
      return;
    }

    if (!emailVerified) {
      setErrorMsg('Gmail ID must be verified via OTP before registration.');
      return;
    }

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
          password,
          phone: cleanNumber,
          fullName: fullName.trim(),
          phoneVerificationToken,
          emailVerificationToken,
          phoneOtp,
          emailOtp,
        };
      } else if (selectedType === 'PHYSIOTHERAPY' || selectedType === 'OCCUPATIONAL_THERAPY' || selectedType === 'ELDER_CARE') {
        endpoint = '/auth/register/provider';

        let targetCategorySlug = 'physiotherapy';
        if (selectedType === 'OCCUPATIONAL_THERAPY') targetCategorySlug = 'occupational-therapy';
        if (selectedType === 'ELDER_CARE') targetCategorySlug = 'elder-care';

        const matchedCategory = categories.find(
          (c) =>
            c.slug === targetCategorySlug ||
            c.slug.includes(targetCategorySlug.split('-')[0]) ||
            c.name.toLowerCase().includes(targetCategorySlug.split('-')[0])
        );

        payload = {
          email: cleanEmail,
          password,
          fullName: fullName.trim(),
          phone: cleanNumber,
          category: matchedCategory?._id || categories[0]?._id,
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
          emailVerificationToken,
          phoneOtp,
          emailOtp,
        };
      } else if (selectedType === 'LAB_TEST') {
        endpoint = '/auth/register/lab';
        payload = {
          email: cleanEmail,
          password,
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
          ownerAadhaarDocId,
          ownerPanDocId,
          dmltQualification: dmltQualification.trim(),
          dmltCertNumber: dmltCertNumber.trim(),
          dmltCertDocId,
          homeSampleCollectionAvailable: true,
          labVisitAvailable: true,
          homeCollectionFee: 150,
          phoneVerificationToken,
          emailVerificationToken,
          phoneOtp,
          emailOtp,
        };
      }

      const res = await api.post(endpoint, payload);
      if (res.data.success) {
        login(res.data.token, res.data.user);
        if (selectedType === 'PATIENT') {
          navigate('/customer/dashboard');
        } else if (selectedType === 'LAB_TEST') {
          navigate('/lab/dashboard');
        } else {
          navigate('/provider/dashboard');
        }
      }
    } catch (err: any) {
      if (err.response?.data?.message) {
        setErrorMsg(err.response.data.message);
      } else {
        setErrorMsg('Registration failed. Please check mandatory fields and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const renderFieldError = (fieldKey: string) => {
    if (!fieldErrors[fieldKey]) return null;
    return (
      <span style={{ color: '#dc2626', fontSize: '0.8rem', marginTop: '0.25rem', display: 'block', fontWeight: 600 }}>
        ⚠️ {fieldErrors[fieldKey]}
      </span>
    );
  };

  return (
    <div className="container" style={{ padding: '3rem 1.25rem', maxWidth: '720px' }}>
      <div className="card" style={{ padding: '2.25rem 2rem', borderRadius: '20px' }}>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800, textAlign: 'center', marginBottom: '0.4rem', color: 'var(--text-main)' }}>
          Create Healthcare Account
        </h2>
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
          Select category to register on Vitlojas Marketplace
        </p>

        {/* Category Tabs */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))',
          gap: '0.35rem',
          marginBottom: '1.75rem',
          backgroundColor: '#f1f5f9',
          padding: '0.35rem',
          borderRadius: '14px',
        }}>
          <button type="button" onClick={() => handleTypeChange('PATIENT')} style={{ padding: '0.6rem 0.35rem', borderRadius: '10px', fontWeight: 700, fontSize: '0.785rem', backgroundColor: selectedType === 'PATIENT' ? 'white' : 'transparent', color: selectedType === 'PATIENT' ? 'var(--primary)' : 'var(--text-muted)', border: 'none', cursor: 'pointer' }}>
            Patient
          </button>
          <button type="button" onClick={() => handleTypeChange('PHYSIOTHERAPY')} style={{ padding: '0.6rem 0.35rem', borderRadius: '10px', fontWeight: 700, fontSize: '0.785rem', backgroundColor: selectedType === 'PHYSIOTHERAPY' ? 'white' : 'transparent', color: selectedType === 'PHYSIOTHERAPY' ? 'var(--primary)' : 'var(--text-muted)', border: 'none', cursor: 'pointer' }}>
            Physiotherapy
          </button>
          <button type="button" onClick={() => handleTypeChange('OCCUPATIONAL_THERAPY')} style={{ padding: '0.6rem 0.35rem', borderRadius: '10px', fontWeight: 700, fontSize: '0.785rem', backgroundColor: selectedType === 'OCCUPATIONAL_THERAPY' ? 'white' : 'transparent', color: selectedType === 'OCCUPATIONAL_THERAPY' ? 'var(--primary)' : 'var(--text-muted)', border: 'none', cursor: 'pointer' }}>
            Occupational Therapy
          </button>
          <button type="button" onClick={() => handleTypeChange('LAB_TEST')} style={{ padding: '0.6rem 0.35rem', borderRadius: '10px', fontWeight: 700, fontSize: '0.785rem', backgroundColor: selectedType === 'LAB_TEST' ? 'white' : 'transparent', color: selectedType === 'LAB_TEST' ? 'var(--primary)' : 'var(--text-muted)', border: 'none', cursor: 'pointer' }}>
            Lab Test
          </button>
          <button type="button" onClick={() => handleTypeChange('ELDER_CARE')} style={{ padding: '0.6rem 0.35rem', borderRadius: '10px', fontWeight: 700, fontSize: '0.785rem', backgroundColor: selectedType === 'ELDER_CARE' ? 'white' : 'transparent', color: selectedType === 'ELDER_CARE' ? 'var(--primary)' : 'var(--text-muted)', border: 'none', cursor: 'pointer' }}>
            Elder Care
          </button>
        </div>

        {selectedType !== 'PATIENT' && (
          <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '0.75rem 1rem', borderRadius: '12px', fontSize: '0.85rem', color: '#1e40af', marginBottom: '1.5rem' }}>
            <strong>Mandatory Document Verification:</strong> Your account will be assigned <strong>PENDING VERIFICATION</strong> status until Admin verifies your attached certificates and credentials.
          </div>
        )}

        {errorMsg && (
          <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
            ⚠️ {errorMsg}
          </div>
        )}

        <form key={selectedType} noValidate onSubmit={handleRegister}>
          {/* MANDATORY DUAL-VERIFIED ACCOUNT CREATION FIELDS */}
          <div style={{ backgroundColor: '#f8fafc', padding: '1.5rem', borderRadius: '16px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem' }}>
              <div>
                <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  Mandatory Account Credentials
                </h4>
                <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0.2rem 0 0 0' }}>
                  Mobile number and Gmail ID are both required, verified via OTP, and unique across Vitlojas.
                </p>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label" style={{ fontWeight: 700 }}>
                {selectedType === 'LAB_TEST' ? 'Contact Person Name' : 'Full Name'} *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => { setFullName(e.target.value); clearFieldError('fullName'); }}
                className="form-input"
                placeholder="Full Legal Name"
              />
              {renderFieldError('fullName')}
            </div>

            {/* FIELD 1: MANDATORY MOBILE NUMBER & OTP VERIFICATION */}
            <div style={{
              backgroundColor: phoneVerified ? '#f0fdf4' : '#ffffff',
              border: phoneVerified ? '1px solid #86efac' : '1px solid #cbd5e1',
              borderRadius: '12px',
              padding: '1.1rem',
              marginBottom: '1.25rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <label className="form-label" style={{ fontWeight: 700, margin: 0, color: '#0f172a' }}>
                  📱 Mobile Number (Mandatory) *
                </label>
                {phoneVerified && (
                  <span style={{ backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.75rem', fontWeight: 800, padding: '0.25rem 0.6rem', borderRadius: '20px', border: '1px solid #bbf7d0' }}>
                    ✓ Mobile Verified
                  </span>
                )}
              </div>

              {!phoneVerified ? (
                <>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <span style={{ padding: '0.65rem 0.85rem', backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '8px', fontWeight: 700, fontSize: '0.9rem', color: '#334155' }}>
                      +91
                    </span>
                    <input
                      type="tel"
                      maxLength={10}
                      value={phone}
                      disabled={phoneLoading || phoneOtpSent}
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(/\D/g, '');
                        setPhone(cleaned);
                        clearFieldError('phone');
                      }}
                      className="form-input"
                      placeholder="9876543210"
                      style={{ flex: 1 }}
                    />
                    {!phoneOtpSent ? (
                      <button
                        type="button"
                        onClick={handleSendPhoneOtp}
                        disabled={phoneLoading || phone.length !== 10}
                        className="btn btn-secondary"
                        style={{ padding: '0.65rem 1rem', fontSize: '0.85rem', fontWeight: 700, whiteSpace: 'nowrap' }}
                      >
                        {phoneLoading ? 'Sending...' : 'Send OTP'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setPhoneOtpSent(false); setPhoneOtp(''); setPhoneDevOtp(null); }}
                        style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        Change
                      </button>
                    )}
                  </div>
                  {renderFieldError('phone')}
                  {phoneError && (
                    <div style={{ color: '#dc2626', fontSize: '0.8rem', marginTop: '0.4rem', fontWeight: 600 }}>
                      ⚠️ {phoneError}
                    </div>
                  )}

                  {phoneDevOtp && (
                    <div style={{ backgroundColor: '#ecfdf5', color: '#065f46', padding: '0.4rem 0.75rem', borderRadius: '6px', fontSize: '0.8rem', marginTop: '0.5rem' }}>
                      🔑 Test Phone OTP: <strong>{phoneDevOtp}</strong>
                    </div>
                  )}

                  {phoneOtpSent && (
                    <div style={{ marginTop: '0.75rem', padding: '0.75rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <input
                          type="text"
                          maxLength={6}
                          value={phoneOtp}
                          onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, ''))}
                          placeholder="Enter 6-digit Phone OTP"
                          className="form-input"
                          style={{ flex: 1, letterSpacing: '4px', fontWeight: 700, textAlign: 'center' }}
                        />
                        <button
                          type="button"
                          onClick={handleVerifyPhoneOtp}
                          disabled={phoneLoading || phoneOtp.length < 4}
                          className="btn btn-primary"
                          style={{ padding: '0.65rem 1.1rem', fontSize: '0.85rem', fontWeight: 700 }}
                        >
                          {phoneLoading ? 'Verifying...' : 'Verify Phone'}
                        </button>
                      </div>
                      <div style={{ marginTop: '0.4rem', fontSize: '0.75rem', color: '#64748b' }}>
                        {phoneCountdown > 0 ? (
                          <span>Resend in {phoneCountdown}s</span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSendPhoneOtp}
                            style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                          >
                            Resend Phone OTP
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#166534' }}>
                    +91 {phone}
                  </span>
                  <button
                    type="button"
                    onClick={() => { setPhoneVerified(false); setPhoneOtpSent(false); setPhoneVerificationToken(''); }}
                    style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '0.8rem', textDecoration: 'underline', cursor: 'pointer' }}
                  >
                    Change Number
                  </button>
                </div>
              )}
            </div>

            {/* FIELD 2: MANDATORY GMAIL ID & OTP VERIFICATION */}
            <div style={{
              backgroundColor: emailVerified ? '#f0fdf4' : '#ffffff',
              border: emailVerified ? '1px solid #86efac' : '1px solid #cbd5e1',
              borderRadius: '12px',
              padding: '1.1rem',
              marginBottom: '1.25rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <label className="form-label" style={{ fontWeight: 700, margin: 0, color: '#0f172a' }}>
                  ✉️ Gmail ID (Mandatory) *
                </label>
                {emailVerified && (
                  <span style={{ backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.75rem', fontWeight: 800, padding: '0.25rem 0.6rem', borderRadius: '20px', border: '1px solid #bbf7d0' }}>
                    ✓ Gmail Verified
                  </span>
                )}
              </div>

              {!emailVerified ? (
                <>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input
                      type="email"
                      value={email}
                      disabled={emailLoading || emailOtpSent}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError('email');
                      }}
                      className="form-input"
                      placeholder="yourname@gmail.com"
                      style={{ flex: 1 }}
                    />
                    {!emailOtpSent ? (
                      <button
                        type="button"
                        onClick={handleSendEmailOtp}
                        disabled={emailLoading || !email.includes('@')}
                        className="btn btn-secondary"
                        style={{ padding: '0.65rem 1rem', fontSize: '0.85rem', fontWeight: 700, whiteSpace: 'nowrap' }}
                      >
                        {emailLoading ? 'Sending...' : 'Send OTP'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setEmailOtpSent(false); setEmailOtp(''); setEmailDevOtp(null); }}
                        style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        Change
                      </button>
                    )}
                  </div>
                  <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>
                    Only personal Google Gmail addresses (@gmail.com) are accepted.
                  </small>
                  {renderFieldError('email')}
                  {emailError && (
                    <div style={{ color: '#dc2626', fontSize: '0.8rem', marginTop: '0.4rem', fontWeight: 600 }}>
                      ⚠️ {emailError}
                    </div>
                  )}

                  {emailDevOtp && (
                    <div style={{ backgroundColor: '#ecfdf5', color: '#065f46', padding: '0.4rem 0.75rem', borderRadius: '6px', fontSize: '0.8rem', marginTop: '0.5rem' }}>
                      🔑 Test Gmail OTP: <strong>{emailDevOtp}</strong>
                    </div>
                  )}

                  {emailOtpSent && (
                    <div style={{ marginTop: '0.75rem', padding: '0.75rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <input
                          type="text"
                          maxLength={6}
                          value={emailOtp}
                          onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, ''))}
                          placeholder="Enter 6-digit Gmail OTP"
                          className="form-input"
                          style={{ flex: 1, letterSpacing: '4px', fontWeight: 700, textAlign: 'center' }}
                        />
                        <button
                          type="button"
                          onClick={handleVerifyEmailOtp}
                          disabled={emailLoading || emailOtp.length < 4}
                          className="btn btn-primary"
                          style={{ padding: '0.65rem 1.1rem', fontSize: '0.85rem', fontWeight: 700 }}
                        >
                          {emailLoading ? 'Verifying...' : 'Verify Gmail'}
                        </button>
                      </div>
                      <div style={{ marginTop: '0.4rem', fontSize: '0.75rem', color: '#64748b' }}>
                        {emailCountdown > 0 ? (
                          <span>Resend in {emailCountdown}s</span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSendEmailOtp}
                            style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                          >
                            Resend Gmail OTP
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#166534' }}>
                    {email}
                  </span>
                  <button
                    type="button"
                    onClick={() => { setEmailVerified(false); setEmailOtpSent(false); setEmailVerificationToken(''); }}
                    style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '0.8rem', textDecoration: 'underline', cursor: 'pointer' }}
                  >
                    Change Email
                  </button>
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 600 }}>Password (Optional)</label>
              <input
                type="password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); clearFieldError('password'); }}
                className="form-input"
                placeholder="Optional - Vitlojas login uses secure Phone OTP"
              />
              <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>
                Note: All logins across Vitlojas are authenticated exclusively via your registered mobile number OTP.
              </small>
              {renderFieldError('password')}
            </div>
          </div>

          {/* 1, 2, 4. HEALTHCARE PROVIDER FORM (Physiotherapy, Occupational Therapy, Elder Care) */}
          {(selectedType === 'PHYSIOTHERAPY' || selectedType === 'OCCUPATIONAL_THERAPY' || selectedType === 'ELDER_CARE') && (
            <>
              {/* SECTION: GENDER SELECTION FOR SAFE MATCHING */}
              <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '14px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '0.4rem', color: '#0f172a' }}>
                  👤 Provider Gender
                </h4>
                <p style={{ fontSize: '0.825rem', color: '#64748b', marginBottom: '1rem' }}>
                  Used for safe patient-provider matching during home visit bookings. Only explicitly disclosed genders are eligible for same-gender requests.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                  {[
                    { id: 'MALE', label: 'Male', icon: '👨‍⚕️' },
                    { id: 'FEMALE', label: 'Female', icon: '👩‍⚕️' },
                    { id: 'UNDISCLOSED', label: 'Prefer not to disclose', icon: '🛡️' },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.6rem',
                        padding: '0.75rem 1rem',
                        borderRadius: '10px',
                        border: providerGender === opt.id ? '2px solid #0284c7' : '1px solid #cbd5e1',
                        backgroundColor: providerGender === opt.id ? '#f0f9ff' : '#ffffff',
                        cursor: 'pointer',
                        fontWeight: providerGender === opt.id ? 700 : 500,
                        fontSize: '0.875rem',
                        color: providerGender === opt.id ? '#0369a1' : '#334155',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <input
                        type="radio"
                        name="providerGender"
                        value={opt.id}
                        checked={providerGender === opt.id}
                        onChange={() => setProviderGender(opt.id as any)}
                        style={{ display: 'none' }}
                      />
                      <span>{opt.icon}</span>
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* SECTION: EDUCATION */}
              <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '14px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
                  🎓 Education & Degree Information
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">College / University Name *</label>
                    <input type="text" value={collegeName} onChange={(e) => setCollegeName(e.target.value)} className="form-input" placeholder="e.g. AIIMS / City Medical College" />
                    {renderFieldError('collegeName')}
                  </div>
                  <div className="form-group">
                    <label className="form-label">College ID / Student ID Number</label>
                    <input type="text" value={studentIdNumber} onChange={(e) => setStudentIdNumber(e.target.value)} className="form-input" placeholder="e.g. STU-2021-88" />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Course Name *</label>
                    <input type="text" value={courseName} onChange={(e) => setCourseName(e.target.value)} className="form-input" placeholder="e.g. B.P.T / M.P.T / Nursing Diploma" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Start Year</label>
                    <input type="number" value={startYear} onChange={(e) => setStartYear(Number(e.target.value))} className="form-input" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Completion Year</label>
                    <input type="number" value={completionYear} onChange={(e) => setCompletionYear(Number(e.target.value))} className="form-input" />
                  </div>
                </div>

                <div className="form-group" style={{ marginTop: '0.5rem' }}>
                  <label className="form-label">Course Status *</label>
                  <div style={{ display: 'flex', gap: '1rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 600 }}>
                      <input type="radio" name="courseStatus" value="COMPLETED" checked={courseStatus === 'COMPLETED'} onChange={() => setCourseStatus('COMPLETED')} />
                      Completed
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 600 }}>
                      <input type="radio" name="courseStatus" value="CURRENTLY_STUDYING" checked={courseStatus === 'CURRENTLY_STUDYING'} onChange={() => setCourseStatus('CURRENTLY_STUDYING')} />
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
                    onUploadSuccess={(docId) => setDegreeDocId(docId)}
                  />
                ) : (
                  <FileUploadComponent
                    label="College / Student ID Document"
                    documentType="STUDENT_ID"
                    required
                    currentDocId={studentIdDocId}
                    onUploadSuccess={(docId) => setStudentIdDocId(docId)}
                  />
                )}
                {renderFieldError('degreeDocId')}
              </div>

              {/* SECTION: EXPERIENCE */}
              <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '14px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
                  💼 Professional Healthcare Experience
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Experience Type</label>
                    <select value={experienceType} onChange={(e) => setExperienceType(e.target.value as any)} className="form-select">
                      <option value="FRESHER">Fresher / No Experience</option>
                      <option value="MONTHS">Experience in Months</option>
                      <option value="YEARS">Experience in Years</option>
                    </select>
                  </div>

                  {experienceType !== 'FRESHER' && (
                    <div className="form-group">
                      <label className="form-label">Exact Experience ({experienceType})</label>
                      <input type="number" min={1} value={experienceValue} onChange={(e) => setExperienceValue(Number(e.target.value))} className="form-input" />
                    </div>
                  )}
                </div>

                {experienceType !== 'FRESHER' && (
                  <div style={{ marginTop: '1rem' }}>
                    <label className="form-label" style={{ marginBottom: '0.5rem' }}>Workplace Experience History (Clinic / Hospital Name)</label>
                    {workplaces.map((wp, idx) => (
                      <div key={idx} style={{ padding: '1rem', backgroundColor: '#f8fafc', borderRadius: '12px', marginBottom: '0.75rem', border: '1px solid #cbd5e1' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>Workplace #{idx + 1}</span>
                          {workplaces.length > 1 && (
                            <button type="button" onClick={() => removeWorkplaceRow(idx)} style={{ color: '#ef4444', fontWeight: 700, fontSize: '0.8rem' }}>
                              Remove
                            </button>
                          )}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
                          <input type="text" placeholder="Clinic / Hospital Name" value={wp.facilityName} onChange={(e) => updateWorkplace(idx, 'facilityName', e.target.value)} className="form-input" style={{ fontSize: '0.85rem' }} />
                          <input type="number" placeholder="From Year (e.g. 2021)" value={wp.fromYear} onChange={(e) => updateWorkplace(idx, 'fromYear', Number(e.target.value))} className="form-input" style={{ fontSize: '0.85rem' }} />
                          <input type="number" placeholder="To Year (e.g. 2024)" value={wp.toYear} onChange={(e) => updateWorkplace(idx, 'toYear', Number(e.target.value))} className="form-input" style={{ fontSize: '0.85rem' }} />
                        </div>
                        <div style={{ marginTop: '0.75rem' }}>
                          <FileUploadComponent
                            label="Experience Certificate Document"
                            documentType="EXPERIENCE_CERT"
                            currentDocId={wp.certificateDocId}
                            onUploadSuccess={(docId) => updateWorkplace(idx, 'certificateDocId', docId)}
                          />
                        </div>
                      </div>
                    ))}

                    <button type="button" onClick={addWorkplaceRow} className="btn btn-outline btn-sm" style={{ fontWeight: 700, marginTop: '0.25rem' }}>
                      + Add Experience Workplace
                    </button>
                  </div>
                )}
              </div>

              {/* SECTION: ELDER CARE NURSE LOGIC */}
              {selectedType === 'ELDER_CARE' && (
                <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '14px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
                  <h4 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '0.75rem', color: '#0f172a' }}>
                    🩺 Nursing Qualification Details
                  </h4>
                  <div className="form-group">
                    <label className="form-label">Are you a Nurse?</label>
                    <div style={{ display: 'flex', gap: '1.5rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 700 }}>
                        <input type="radio" name="isNurse" value="yes" checked={isNurse} onChange={() => setIsNurse(true)} />
                        Yes (Certified Nurse)
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 700 }}>
                        <input type="radio" name="isNurse" value="no" checked={!isNurse} onChange={() => setIsNurse(false)} />
                        No (Caregiver / Elder Care Assistant)
                      </label>
                    </div>
                  </div>

                  {isNurse && (
                    <div style={{ padding: '1rem', backgroundColor: '#f0fdf4', borderRadius: '12px', border: '1px solid #bbf7d0', marginTop: '0.75rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                        <div className="form-group">
                          <label className="form-label">Nursing Qualification *</label>
                          <input type="text" placeholder="e.g. GNM / B.Sc Nursing" value={nursingQualification} onChange={(e) => setNursingQualification(e.target.value)} className="form-input" />
                          {renderFieldError('nursingQualification')}
                        </div>
                        <div className="form-group">
                          <label className="form-label">Nursing Registration Number</label>
                          <input type="text" placeholder="e.g. NURS-2022-9988" value={nursingRegistrationNumber} onChange={(e) => setNursingRegistrationNumber(e.target.value)} className="form-input" />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                        <FileUploadComponent
                          label="Nursing Degree / Diploma Document"
                          documentType="NURSING_DEGREE"
                          required
                          currentDocId={nursingDegreeDocId}
                          onUploadSuccess={(docId) => setNursingDegreeDocId(docId)}
                        />
                        <FileUploadComponent
                          label="Nursing Registration Certificate Document"
                          documentType="NURSING_REG"
                          currentDocId={nursingRegDocId}
                          onUploadSuccess={(docId) => setNursingRegDocId(docId)}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SECTION: IDENTITY & FINANCIAL DOCUMENTS */}
              <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '14px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
                  🆔 Identity & Financial Documents
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                  <div>
                    <FileUploadComponent
                      label="Aadhaar Card Document"
                      documentType="AADHAAR"
                      required
                      currentDocId={aadhaarDocId}
                      onUploadSuccess={(docId) => setAadhaarDocId(docId)}
                    />
                    {renderFieldError('aadhaarDocId')}
                  </div>
                  <div>
                    <FileUploadComponent
                      label="PAN Card Document"
                      documentType="PAN"
                      required
                      currentDocId={panDocId}
                      onUploadSuccess={(docId) => setPanDocId(docId)}
                    />
                    {renderFieldError('panDocId')}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* 3. LAB TEST / LABORATORY FORM */}
          {selectedType === 'LAB_TEST' && (
            <>
              {/* SECTION: LAB DETAILS */}
              <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '14px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
                  🧪 Laboratory Center Information
                </h4>
                <div className="form-group">
                  <label className="form-label">Laboratory Name *</label>
                  <input type="text" value={labName} onChange={(e) => setLabName(e.target.value)} className="form-input" placeholder="e.g. Apex Diagnostic & Pathology Lab" />
                  {renderFieldError('labName')}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Laboratory Registration / License Number</label>
                    <input type="text" value={labCertNumber} onChange={(e) => setLabCertNumber(e.target.value)} className="form-input" placeholder="e.g. LAB-REG-2023-889" />
                  </div>
                  <FileUploadComponent
                    label="Laboratory Registration Certificate"
                    documentType="LAB_CERT"
                    currentDocId={labCertDocId}
                    onUploadSuccess={(docId) => setLabCertDocId(docId)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Complete Laboratory Address *</label>
                  <input type="text" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} className="form-input" placeholder="Plot No, Street Name, Landmark" />
                  {renderFieldError('addressLine1')}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">City *</label>
                    <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="form-input" placeholder="e.g. Indore" />
                    {renderFieldError('city')}
                  </div>
                  <div className="form-group">
                    <label className="form-label">District</label>
                    <input type="text" value={district} onChange={(e) => setDistrict(e.target.value)} className="form-input" placeholder="e.g. Indore District" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">State *</label>
                    <input type="text" value={state} onChange={(e) => setState(e.target.value)} className="form-input" placeholder="e.g. Madhya Pradesh" />
                    {renderFieldError('state')}
                  </div>
                  <div className="form-group">
                    <label className="form-label">Pincode *</label>
                    <input type="text" value={pincode} onChange={(e) => setPincode(e.target.value)} className="form-input" placeholder="452001" maxLength={6} />
                    {renderFieldError('pincode')}
                  </div>
                </div>
              </div>

              {/* SECTION: OWNER DETAILS */}
              <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '14px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
                  👤 Laboratory Owner Identity Details
                </h4>
                <div className="form-group">
                  <label className="form-label">Owner Full Name *</label>
                  <input type="text" value={ownerFullName} onChange={(e) => setOwnerFullName(e.target.value)} className="form-input" placeholder="Lab Owner Name" />
                  {renderFieldError('ownerFullName')}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                  <div>
                    <FileUploadComponent
                      label="Owner Aadhaar Card Document"
                      documentType="OWNER_AADHAAR"
                      required
                      currentDocId={ownerAadhaarDocId}
                      onUploadSuccess={(docId) => setOwnerAadhaarDocId(docId)}
                    />
                    {renderFieldError('ownerAadhaarDocId')}
                  </div>
                  <div>
                    <FileUploadComponent
                      label="Owner PAN Card Document"
                      documentType="OWNER_PAN"
                      required
                      currentDocId={ownerPanDocId}
                      onUploadSuccess={(docId) => setOwnerPanDocId(docId)}
                    />
                    {renderFieldError('ownerPanDocId')}
                  </div>
                </div>
              </div>

              {/* SECTION: QUALIFICATION */}
              <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '14px', marginBottom: '1.5rem', border: '1px solid #e2e8f0' }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '1rem', color: '#0f172a' }}>
                  🔬 DMLT Technician / Director Qualification
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">DMLT Qualification / Degree</label>
                    <input type="text" value={dmltQualification} onChange={(e) => setDmltQualification(e.target.value)} className="form-input" placeholder="e.g. DMLT / B.Sc MLT" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">DMLT Certificate Number</label>
                    <input type="text" value={dmltCertNumber} onChange={(e) => setDmltCertNumber(e.target.value)} className="form-input" placeholder="e.g. DMLT-IND-8877" />
                  </div>
                </div>

                <FileUploadComponent
                  label="DMLT Degree / Certificate Document"
                  documentType="DMLT_CERT"
                  required
                  currentDocId={dmltCertDocId}
                  onUploadSuccess={(docId) => setDmltCertDocId(docId)}
                />
                {renderFieldError('dmltCertDocId')}
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary btn-lg"
            style={{ width: '100%', marginTop: '1.5rem', fontWeight: 800 }}
          >
            {loading ? 'Creating Account...' : selectedType === 'PATIENT' ? 'Create Patient Account' : `Register as ${selectedType.replace(/_/g, ' ')} Specialist`}
          </button>
        </form>
      </div>
    </div>
  );
};

export const ChangePasswordPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!currentPassword) {
      setErrorMsg('Current Password is required.');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMsg('New Password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('New Password and Confirm New Password do not match.');
      return;
    }

    setLoading(true);

    try {
      const res = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });

      if (res.data.success) {
        setSuccessMsg(res.data.message || 'Password changed successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to change password. Please check your current password.');
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="container" style={{ padding: '4rem 1.5rem', maxWidth: '480px' }}>
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '1rem' }}>Authentication Required</h3>
          <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>Please log in to change your account password.</p>
          <button onClick={() => navigate('/auth/login')} className="btn btn-primary">
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '4rem 1.5rem', maxWidth: '480px' }}>
      <div className="card" style={{ padding: '2.5rem', borderRadius: '16px' }}>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800, textAlign: 'center', marginBottom: '0.5rem', color: 'var(--text-main)' }}>
          Change Password
        </h2>
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '2rem' }}>
          Update security credentials for <strong>{user.email}</strong>
        </p>

        {successMsg && (
          <div style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '1rem', borderRadius: '10px', marginBottom: '1.5rem', fontSize: '0.875rem', border: '1px solid #bbf7d0' }}>
            ✅ {successMsg}
          </div>
        )}

        {errorMsg && (
          <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
            ⚠️ {errorMsg}
          </div>
        )}

        <form onSubmit={handleChangePassword}>
          <div className="form-group">
            <label className="form-label">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="form-input"
              placeholder="Enter current password"
            />
          </div>

          <div className="form-group">
            <label className="form-label">New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="form-input"
              placeholder="Minimum 6 characters"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="form-input"
              placeholder="Re-enter new password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '1.25rem', fontWeight: 700 }}
          >
            {loading ? 'Updating Password...' : 'Update Password'}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '1.75rem', fontSize: '0.9rem', paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9' }}>
          <button
            type="button"
            onClick={() => navigate(-1)}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer' }}
          >
            ← Back
          </button>
        </div>
      </div>
    </div>
  );
};

