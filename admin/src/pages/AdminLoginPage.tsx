import React, { useRef, useState } from 'react';
import adminApi from '../api/adminClient';
import { Lock, Mail, AlertCircle } from 'lucide-react';
import { VitlojasLogo } from '../components/VitlojasLogo';
import { Button, Card, Input, PasswordInput, focusFirstInvalidField } from '../components/ui';
import { tokens } from '../theme/tokens';

interface AdminLoginPageProps {
  onLoginSuccess: (token: string, user: any) => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ onLoginSuccess }) => {
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const validateEmail = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return 'Enter your administrator email address.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Enter a valid email address.';
    return '';
  };

  const validatePassword = (value: string) => {
    if (!value) return 'Enter your password.';
    return '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const eErr = validateEmail(email);
    const pErr = validatePassword(password);
    setEmailError(eErr);
    setPasswordError(pErr);

    if (eErr || pErr) {
      window.setTimeout(() => {
        focusFirstInvalidField(formRef.current, ['email', 'password']);
      }, 0);
      return;
    }

    setLoading(true);

    try {
      const res = await adminApi.post('/auth/login', {
        email: email.trim(),
        password,
      });

      if (res.data.success && res.data.token) {
        if (res.data.user?.role !== 'ADMIN') {
          setErrorMsg('Access denied. Only system administrators can sign in to this portal.');
          return;
        }

        localStorage.setItem('admin_token', res.data.token);
        onLoginSuccess(res.data.token, res.data.user);
      } else {
        setErrorMsg('Authentication failed. Check your credentials and try again.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Invalid email or password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: tokens.colors.bg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: tokens.spacing[4],
      }}
    >
      <div style={{ width: '100%', maxWidth: '420px' }}>
        <Card padding="lg">
          <div style={{ textAlign: 'center', marginBottom: tokens.spacing[6] }}>
            <div style={{ display: 'inline-block', marginBottom: tokens.spacing[3] }}>
              <VitlojasLogo size="lg" theme="light" variant="full" />
            </div>
            <h1
              style={{
                color: tokens.colors.text,
                fontSize: tokens.fontSize.xl,
                fontWeight: 700,
                margin: 0,
                lineHeight: 1.25,
              }}
            >
              Sign in to Admin Portal
            </h1>
            <p
              style={{
                color: tokens.colors.textMuted,
                fontSize: tokens.fontSize.sm,
                marginTop: tokens.spacing[1],
              }}
            >
              Enter your administrator credentials to continue.
            </p>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              style={{
                backgroundColor: tokens.colors.dangerBg,
                border: `1px solid ${tokens.colors.dangerBorder}`,
                color: tokens.colors.dangerText,
                padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
                borderRadius: tokens.radius.sm,
                marginBottom: tokens.spacing[4],
                fontSize: tokens.fontSize.sm,
                display: 'flex',
                alignItems: 'flex-start',
                gap: tokens.spacing[2],
              }}
            >
              <AlertCircle size={18} strokeWidth={2} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <form
            ref={formRef}
            onSubmit={handleSubmit}
            noValidate
            style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
          >
            <Input
              name="email"
              label="Administrator Email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(validateEmail(e.target.value));
              }}
              onBlur={() => setEmailError(validateEmail(email))}
              error={emailError}
              placeholder="admin@vitlojas.com"
              leftAdornment={<Mail size={18} strokeWidth={2} aria-hidden="true" />}
            />

            <PasswordInput
              name="password"
              label="Password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(validatePassword(e.target.value));
              }}
              onBlur={() => setPasswordError(validatePassword(password))}
              error={passwordError}
              placeholder="Enter password"
              leftAdornment={<Lock size={18} strokeWidth={2} aria-hidden="true" />}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={loading}
              loadingText="Signing in..."
            >
              Sign in to Admin Portal
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
};
