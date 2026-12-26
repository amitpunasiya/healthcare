import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth, SelectableAccount } from '../../context/AuthContext';
import { FontFamily, FontSize, Palette, Radius, Shadow, Spacing, TouchTarget } from '../../theme/tokens';
import { Button, Card, OfflineBanner, useToast } from '../../components/ui';
import { Ionicons } from '@expo/vector-icons';
import { VitlojasLogo } from '../../components/common/VitlojasLogo';
import { extractIndianMobileDigits, isTenDigitMobile } from '../../utils/phoneUtils';
import {
  CLOUD_TUNNEL_URL,
  DEFAULT_API_PORT,
  FALLBACK_SERVER_IP,
  getApiBaseUrl,
  getSavedServerTarget,
  saveServerTarget,
  testServerConnection,
  getAutoDetectedHost,
  autoResolveWorkingServerUrl,
} from '../../api/client';

export const LoginScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const phoneInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const otpInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [selectedAccountType, setSelectedAccountType] = useState<'ALL' | 'CUSTOMER' | 'PROVIDER' | 'LAB' | 'LAB_EMPLOYEE'>('ALL');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [accounts, setAccounts] = useState<SelectableAccount[]>([]);
  const [accountSelectionToken, setAccountSelectionToken] = useState('');

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverTarget, setServerTarget] = useState(getAutoDetectedHost());
  const [activeUrl, setActiveUrl] = useState(getApiBaseUrl());
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const { sendLoginOtp, verifyLoginOtp } = useAuth();

  useEffect(() => {
    const loadTarget = async () => {
      try {
        const resolvedUrl = await autoResolveWorkingServerUrl();
        setServerTarget(resolvedUrl.replace(/\/api\/v1\/?$/, ''));
        setActiveUrl(resolvedUrl);
        const testRes = await testServerConnection(resolvedUrl);
        setTestResult(testRes);
      } catch {
        const saved = await getSavedServerTarget();
        setServerTarget(saved);
        const curr = getApiBaseUrl();
        setActiveUrl(curr);
        testServerConnection(curr).then(setTestResult).catch(() => {});
      }
    };
    loadTarget();
  }, []);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleTestConnection = async (targetToTest?: string) => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const res = await testServerConnection(targetToTest || serverTarget);
      setTestResult(res);
    } catch (err: any) {
      setTestResult({ ok: false, message: err.message || 'Connection test failed' });
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSelectPreset = async (target: string) => {
    setServerTarget(target);
    try {
      const newUrl = await saveServerTarget(target);
      setActiveUrl(newUrl);
      toast.success('Server target updated');
      handleTestConnection(newUrl);
    } catch {
      setTestResult({ ok: false, message: 'Failed to save preset' });
    }
  };

  const handleSaveServerTarget = async () => {
    if (!serverTarget.trim()) return;
    try {
      const newUrl = await saveServerTarget(serverTarget);
      setActiveUrl(newUrl);
      toast.success('Server target saved');
      handleTestConnection(newUrl);
    } catch {
      setTestResult({ ok: false, message: 'Failed to save server target' });
    }
  };

  const handleResetToAutoDetect = async () => {
    try {
      const newUrl = await autoResolveWorkingServerUrl();
      setServerTarget(newUrl.replace(/\/api\/v1\/?$/, ''));
      setActiveUrl(newUrl);
      toast.success('Auto-detected server');
      handleTestConnection(newUrl);
    } catch {
      setTestResult({ ok: false, message: 'Failed to auto-detect server' });
    }
  };

  const handlePhoneInput = (val: string) => {
    if (val.includes('@')) {
      setError('Email addresses cannot be used for login. Enter your registered mobile number.');
      return;
    }
    setError('');
    setPhone(extractIndianMobileDigits(val));
  };

  const handleSendOtp = async () => {
    const cleanPhone = extractIndianMobileDigits(phone);
    if (!isTenDigitMobile(cleanPhone)) {
      setError('Enter a valid 10-digit registered Indian mobile number.');
      phoneInputRef.current?.focus();
      return;
    }

    setError('');
    setDevOtp(null);
    setAccounts([]);
    setAccountSelectionToken('');
    setLoading(true);

    try {
      const roleParam = selectedAccountType !== 'ALL' ? selectedAccountType : undefined;
      const res = await sendLoginOtp(cleanPhone, roleParam);
      if (res.success) {
        setOtp('');
        setOtpSent(true);
        setCountdown(60);
        toast.success(`Verification code sent to +91 ${cleanPhone}`);
        if (__DEV__ && res.devOtp) {
          setDevOtp(res.devOtp);
        }
      } else {
        setError(res.message || 'Failed to send login OTP.');
        if (res.message?.includes('backend server') || res.message?.includes('Network')) {
          setShowServerConfig(true);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanPhone = extractIndianMobileDigits(phone);
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setError('Enter the 6-digit OTP sent to your registered mobile number.');
      otpInputRef.current?.focus();
      return;
    }

    setError('');
    setLoading(true);
    try {
      const roleParam = selectedAccountType !== 'ALL' ? selectedAccountType : undefined;
      const res = await verifyLoginOtp({
        phone: cleanPhone,
        otp: cleanOtp,
        expectedRole: roleParam,
      });

      if (res.requiresAccountSelection && Array.isArray(res.accounts) && res.accounts.length > 0) {
        setAccounts(res.accounts);
        setAccountSelectionToken(res.accountSelectionToken || '');
        setError('Multiple profiles are linked to this mobile number. Select one to continue:');
        return;
      }

      if (!res.success) {
        setError(res.message || 'Invalid or expired OTP.');
        if (res.message?.includes('backend server') || res.message?.includes('Network')) {
          setShowServerConfig(true);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAccount = async (accountId: string) => {
    const cleanPhone = extractIndianMobileDigits(phone);
    setError('');
    setLoading(true);
    try {
      const res = await verifyLoginOtp({
        phone: cleanPhone,
        accountId,
        accountSelectionToken,
      });
      if (!res.success) {
        setError(res.message || 'Failed to sign in with the selected profile.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleChangeNumber = () => {
    setOtpSent(false);
    setOtp('');
    setDevOtp(null);
    setCountdown(0);
    setAccounts([]);
    setAccountSelectionToken('');
    setError('');
  };

  const detectedHost = getAutoDetectedHost();
  const lanPreset = `http://${detectedHost || FALLBACK_SERVER_IP}:${DEFAULT_API_PORT}`;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + Spacing[4], Spacing[8]),
            paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.logoContainer}>
          <VitlojasLogo size="lg" variant="full" theme="light" subtitle="Home Healthcare Bookings" />
        </View>

        <OfflineBanner
          visible={Boolean(testResult && !testResult.ok)}
          onRetry={() => handleTestConnection()}
        />

        <Card padding="lg">
          <Text style={styles.formTitle}>Sign in to Vitlojas</Text>
          <Text style={styles.formSubtitle}>
            Select your account type and verify with an SMS OTP on your registered mobile number.
          </Text>

          <View style={styles.roleGrid}>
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
                <TouchableOpacity
                  key={opt.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setSelectedAccountType(active ? 'ALL' : opt.id);
                    setError('');
                  }}
                  style={[styles.roleChip, active && styles.roleChipActive]}
                >
                  <Text style={[styles.roleChipText, active && styles.roleChipTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {error ? (
            <View style={styles.errorBox} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle-outline" size={18} color={Palette.dangerText} />
              <View style={{ flex: 1 }}>
                <Text style={styles.errorText}>{error}</Text>
                {(error.includes('backend server') || error.includes('offline')) ? (
                  <Button
                    title="Configure Server Connection"
                    variant="danger"
                    size="sm"
                    onPress={() => setShowServerConfig(true)}
                    style={{ marginTop: Spacing[2] }}
                  />
                ) : null}
              </View>
            </View>
          ) : null}

          {!otpSent ? (
            <>
              <Text style={styles.inputLabel}>Registered Mobile Number</Text>
              <View style={[styles.phoneInputWrapper, error && !otpSent ? styles.inputErrorBorder : null]}>
                <View style={styles.countryPrefix}>
                  <Text style={styles.countryPrefixText}>+91</Text>
                </View>
                <TextInput
                  ref={phoneInputRef}
                  style={styles.phoneInput}
                  placeholder="10-digit mobile number"
                  placeholderTextColor={Palette.textSubtle}
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  autoComplete="tel"
                  maxLength={13}
                  value={phone}
                  onChangeText={handlePhoneInput}
                  editable={!loading}
                />
                {phone.length === 10 ? (
                  <Ionicons name="checkmark-circle" size={20} color={Palette.success} />
                ) : null}
              </View>

              <Text style={styles.infoCaption}>
                A 6-digit verification code will be sent via SMS to +91 {phone || 'XXXXXXXXXX'}.
              </Text>

              <Button
                title="Send Login OTP"
                variant="primary"
                size="lg"
                fullWidth
                loading={loading}
                loadingText="Sending OTP..."
                onPress={handleSendOtp}
              />
            </>
          ) : (
            <>
              {__DEV__ && devOtp ? (
                <View style={styles.devOtpBanner}>
                  <Ionicons name="key-outline" size={18} color={Palette.successText} />
                  <Text style={styles.devOtpText}>Dev OTP Preview: {devOtp}</Text>
                </View>
              ) : null}

              <View style={styles.sentPhoneBar}>
                <View style={styles.sentPhoneLeft}>
                  <Ionicons name="phone-portrait-outline" size={18} color={Palette.primary} />
                  <Text style={styles.sentPhoneText}>OTP sent to +91 {phone}</Text>
                </View>
                <TouchableOpacity
                  onPress={handleChangeNumber}
                  disabled={loading}
                  accessibilityRole="button"
                  style={styles.changeBtn}
                >
                  <Text style={styles.changePhoneLink}>Change</Text>
                </TouchableOpacity>
              </View>

              {accounts.length > 0 ? (
                <View style={styles.accountSelectSection}>
                  <Text style={styles.inputLabel}>Select Profile</Text>
                  {accounts.map((acc) => (
                    <TouchableOpacity
                      key={acc.id}
                      style={styles.accountCard}
                      onPress={() => handleSelectAccount(acc.id)}
                      disabled={loading}
                      accessibilityRole="button"
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.accountName}>{acc.fullName}</Text>
                        <Text style={styles.accountMeta}>
                          {acc.role} {acc.carePulseId ? `· ${acc.carePulseId}` : ''}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={Palette.primary} />
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <>
                  <Text style={styles.inputLabel}>6-Digit SMS OTP</Text>
                  <View style={styles.otpInputWrapper}>
                    <TextInput
                      ref={otpInputRef}
                      style={styles.otpInput}
                      placeholder="123456"
                      placeholderTextColor={Palette.textSubtle}
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      autoComplete="sms-otp"
                      maxLength={6}
                      value={otp}
                      onChangeText={(v) => {
                        setError('');
                        setOtp(v.replace(/\D/g, '').slice(0, 6));
                      }}
                      editable={!loading}
                      autoFocus
                    />
                  </View>

                  <Button
                    title="Verify OTP & Sign In"
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={loading}
                    loadingText="Verifying..."
                    onPress={handleVerifyOtp}
                  />

                  <View style={styles.resendRow}>
                    {countdown > 0 ? (
                      <Text style={styles.countdownText}>
                        Resend OTP in <Text style={styles.countdownBold}>{countdown}s</Text>
                      </Text>
                    ) : (
                      <TouchableOpacity
                        onPress={handleSendOtp}
                        disabled={loading}
                        accessibilityRole="button"
                        style={styles.minTouchLink}
                      >
                        <Text style={styles.resendLink}>Resend Login OTP</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              )}
            </>
          )}

          <View style={styles.registerRow}>
            <Text style={styles.registerText}>New to Vitlojas? </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Register')}
              accessibilityRole="button"
              style={styles.minTouchLink}
            >
              <Text style={styles.registerLink}>Create Account</Text>
            </TouchableOpacity>
          </View>
        </Card>

        <View style={styles.serverBox}>
          <TouchableOpacity
            style={styles.serverHeaderRow}
            onPress={() => setShowServerConfig(!showServerConfig)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showServerConfig }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2], flex: 1 }}>
              <Ionicons
                name={testResult?.ok ? 'wifi-outline' : 'cloud-offline-outline'}
                size={18}
                color={testResult?.ok ? Palette.success : Palette.danger}
              />
              <Text style={styles.serverHeaderText} numberOfLines={1}>
                Server: {activeUrl}
              </Text>
              {testResult ? (
                <View
                  style={[
                    styles.statusIndicatorDot,
                    { backgroundColor: testResult.ok ? Palette.success : Palette.danger },
                  ]}
                />
              ) : null}
            </View>
            <Ionicons
              name={showServerConfig ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={Palette.textMuted}
            />
          </TouchableOpacity>

          {showServerConfig ? (
            <View style={styles.serverContent}>
              <Text style={styles.serverSubtext}>
                Select or enter the backend server URL reachable from your device on Wi-Fi:
              </Text>

              <View style={styles.presetButtonsRow}>
                <TouchableOpacity
                  style={[styles.presetBtn, !activeUrl.includes('loca.lt') && styles.presetBtnActive]}
                  onPress={() => handleSelectPreset(lanPreset)}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name="home-outline"
                    size={14}
                    color={!activeUrl.includes('loca.lt') ? Palette.textInverse : Palette.text}
                  />
                  <Text style={[styles.presetBtnText, !activeUrl.includes('loca.lt') && styles.presetBtnTextActive]}>
                    Wi-Fi / LAN ({detectedHost || FALLBACK_SERVER_IP})
                  </Text>
                </TouchableOpacity>

                {CLOUD_TUNNEL_URL ? (
                  <TouchableOpacity
                    style={[styles.presetBtn, activeUrl.includes(CLOUD_TUNNEL_URL) && styles.presetBtnActive]}
                    onPress={() => handleSelectPreset(CLOUD_TUNNEL_URL)}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="cloud-outline"
                      size={14}
                      color={activeUrl.includes(CLOUD_TUNNEL_URL) ? Palette.textInverse : Palette.text}
                    />
                    <Text style={[styles.presetBtnText, activeUrl.includes(CLOUD_TUNNEL_URL) && styles.presetBtnTextActive]}>
                      Cloud Tunnel
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity style={styles.presetBtn} onPress={handleResetToAutoDetect} accessibilityRole="button">
                  <Ionicons name="refresh-outline" size={14} color={Palette.primary} />
                  <Text style={styles.presetBtnText}>Auto-Detect</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.serverInputRow}>
                <TextInput
                  style={styles.serverInput}
                  placeholder={`http://${FALLBACK_SERVER_IP}:${DEFAULT_API_PORT}`}
                  placeholderTextColor={Palette.textSubtle}
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={serverTarget}
                  onChangeText={setServerTarget}
                />
                <Button title="Save" size="sm" onPress={handleSaveServerTarget} />
              </View>

              <View style={styles.serverActionsRow}>
                <TouchableOpacity
                  style={styles.serverActionBtn}
                  onPress={() => handleTestConnection()}
                  disabled={testingConnection}
                  accessibilityRole="button"
                >
                  {testingConnection ? (
                    <ActivityIndicator size="small" color={Palette.primary} />
                  ) : (
                    <>
                      <Ionicons name="flash-outline" size={14} color={Palette.primary} />
                      <Text style={styles.serverActionBtnText}>Test Server</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.serverActionBtn}
                  onPress={handleResetToAutoDetect}
                  accessibilityRole="button"
                >
                  <Ionicons name="sync-outline" size={14} color={Palette.primary} />
                  <Text style={styles.serverActionBtnText}>Auto Resolve</Text>
                </TouchableOpacity>
              </View>

              {testResult ? (
                <View
                  style={[
                    styles.testResultBox,
                    { backgroundColor: testResult.ok ? Palette.successBg : Palette.dangerBg },
                  ]}
                >
                  <Ionicons
                    name={testResult.ok ? 'checkmark-circle-outline' : 'close-circle-outline'}
                    size={16}
                    color={testResult.ok ? Palette.successText : Palette.dangerText}
                  />
                  <Text
                    style={[
                      styles.testResultText,
                      { color: testResult.ok ? Palette.successText : Palette.dangerText },
                    ]}
                  >
                    {testResult.message}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing[4],
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: Spacing[6],
  },
  formTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[1],
  },
  formSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    marginBottom: Spacing[4],
    lineHeight: 20,
  },
  roleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing[2],
    marginBottom: Spacing[4],
  },
  roleChip: {
    width: '48%',
    minHeight: TouchTarget.minHeight,
    paddingVertical: Spacing[2],
    paddingHorizontal: Spacing[2],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleChipActive: {
    borderWidth: 1.5,
    borderColor: Palette.primary,
    backgroundColor: Palette.primaryLight,
  },
  roleChipText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textSecondary,
    textAlign: 'center',
  },
  roleChipTextActive: {
    color: Palette.primaryHover,
    fontWeight: '700',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Palette.dangerBg,
    borderWidth: 1,
    borderColor: Palette.dangerBorder,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    marginBottom: Spacing[4],
    gap: Spacing[2],
  },
  errorText: {
    fontFamily: FontFamily,
    color: Palette.dangerText,
    fontSize: FontSize.sm,
    fontWeight: '500',
    lineHeight: 20,
  },
  inputLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
    marginBottom: Spacing[2],
  },
  phoneInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    paddingRight: Spacing[3],
    minHeight: 48,
    marginBottom: Spacing[2],
    overflow: 'hidden',
  },
  inputErrorBorder: {
    borderColor: Palette.danger,
  },
  countryPrefix: {
    backgroundColor: Palette.surfaceSubtle,
    minHeight: 48,
    paddingHorizontal: Spacing[3],
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: Palette.border,
    marginRight: Spacing[3],
  },
  countryPrefixText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  phoneInput: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '500',
    color: Palette.text,
    minHeight: 48,
  },
  infoCaption: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginBottom: Spacing[4],
    lineHeight: 18,
  },
  devOtpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    paddingVertical: Spacing[2],
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    marginBottom: Spacing[3],
  },
  devOtpText: {
    fontFamily: FontFamily,
    color: Palette.successText,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  sentPhoneBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Palette.surfaceSubtle,
    paddingHorizontal: Spacing[3],
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    marginBottom: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  sentPhoneLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  sentPhoneText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
  },
  changeBtn: {
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    paddingHorizontal: Spacing[2],
  },
  changePhoneLink: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
  },
  otpInputWrapper: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    borderColor: Palette.primary,
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: Spacing[4],
    marginBottom: Spacing[4],
  },
  otpInput: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Palette.text,
    letterSpacing: 10,
    textAlign: 'center',
  },
  resendRow: {
    alignItems: 'center',
    marginTop: Spacing[3],
  },
  countdownText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
  },
  countdownBold: {
    fontWeight: '700',
    color: Palette.text,
  },
  resendLink: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
  },
  minTouchLink: {
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
    paddingHorizontal: Spacing[1],
  },
  accountSelectSection: {
    marginTop: Spacing[1],
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    padding: Spacing[3],
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surfaceSubtle,
    marginBottom: Spacing[2],
  },
  accountName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  accountMeta: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  registerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing[4],
  },
  registerText: {
    fontFamily: FontFamily,
    color: Palette.textMuted,
    fontSize: FontSize.sm,
  },
  registerLink: {
    fontFamily: FontFamily,
    color: Palette.primary,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  serverBox: {
    marginTop: Spacing[4],
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    overflow: 'hidden',
    ...Shadow.xs,
  },
  serverHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    backgroundColor: Palette.surfaceSubtle,
  },
  serverHeaderText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.text,
    flex: 1,
  },
  serverContent: {
    padding: Spacing[3],
    gap: Spacing[3],
    backgroundColor: Palette.surface,
  },
  serverSubtext: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    lineHeight: 18,
  },
  serverInputRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    alignItems: 'center',
  },
  serverInput: {
    flex: 1,
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.bg,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    paddingHorizontal: Spacing[3],
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
  },
  serverActionsRow: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
  serverActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[2],
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surfaceSubtle,
  },
  serverActionBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  testResultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    padding: Spacing[2],
    borderRadius: Radius.sm,
  },
  testResultText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    flex: 1,
  },
  statusIndicatorDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
  },
  presetButtonsRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    flexWrap: 'wrap',
  },
  presetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  presetBtnActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  presetBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.text,
  },
  presetBtnTextActive: {
    color: Palette.textInverse,
  },
});
