import React, { useState, useEffect } from 'react';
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
import { useAuth, SelectableAccount } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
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
  const [selectedAccountType, setSelectedAccountType] = useState<'ALL' | 'CUSTOMER' | 'PROVIDER' | 'LAB' | 'LAB_EMPLOYEE'>('ALL');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Multi-profile selection when multiple accounts share the same mobile number
  const [accounts, setAccounts] = useState<SelectableAccount[]>([]);
  const [accountSelectionToken, setAccountSelectionToken] = useState('');

  // Server IP / Connectivity Configuration
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverTarget, setServerTarget] = useState(getAutoDetectedHost());
  const [activeUrl, setActiveUrl] = useState(getApiBaseUrl());
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [saveNotice, setSaveNotice] = useState('');

  const { sendLoginOtp, verifyLoginOtp } = useAuth();

  useEffect(() => {
    const loadTarget = async () => {
      try {
        const resolvedUrl = await autoResolveWorkingServerUrl();
        setServerTarget(resolvedUrl.replace(/\/api\/v1\/?$/, ''));
        setActiveUrl(resolvedUrl);
        const testRes = await testServerConnection(resolvedUrl);
        setTestResult(testRes);
      } catch (e) {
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
      setSaveNotice('Server target updated');
      setTimeout(() => setSaveNotice(''), 3000);
      handleTestConnection(newUrl);
    } catch (e) {
      setTestResult({ ok: false, message: 'Failed to save preset' });
    }
  };

  const handleSaveServerTarget = async () => {
    if (!serverTarget.trim()) return;
    try {
      const newUrl = await saveServerTarget(serverTarget);
      setActiveUrl(newUrl);
      setSaveNotice('Server updated');
      setTimeout(() => setSaveNotice(''), 3000);
      handleTestConnection(newUrl);
    } catch (e) {
      setTestResult({ ok: false, message: 'Failed to save server target' });
    }
  };

  const handleResetToAutoDetect = async () => {
    try {
      const newUrl = await autoResolveWorkingServerUrl();
      setServerTarget(newUrl.replace(/\/api\/v1\/?$/, ''));
      setActiveUrl(newUrl);
      setSaveNotice('Auto-detected server');
      setTimeout(() => setSaveNotice(''), 3000);
      handleTestConnection(newUrl);
    } catch (e) {
      setTestResult({ ok: false, message: 'Failed to auto-detect server' });
    }
  };

  const handlePhoneInput = (val: string) => {
    if (val.includes('@')) {
      setError('Email / Gmail cannot be used for login. Please enter your registered mobile number.');
      return;
    }
    setError('');
    setPhone(extractIndianMobileDigits(val));
  };

  const handleSendOtp = async () => {
    const cleanPhone = extractIndianMobileDigits(phone);
    if (!isTenDigitMobile(cleanPhone)) {
      setError('Please enter a valid 10-digit registered Indian mobile number.');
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
      setError('Please enter the 6-digit OTP sent to your registered mobile number.');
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
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Vitlojas Logo */}
        <View style={styles.logoContainer}>
          <VitlojasLogo size="lg" variant="full" theme="light" subtitle="Your Health, Our Care." />
        </View>

        {/* Main OTP Login Card */}
        <View style={styles.card}>
          <Text style={styles.formTitle}>Vitlojas Secure Login</Text>
          <Text style={styles.formSubtitle}>
            Select your account type and sign in via SMS OTP on your registered mobile number
          </Text>

          {/* 4 Account Types: Patient, Healthcare Provider, Lab Owner, Lab Employee */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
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
                  onPress={() => {
                    setSelectedAccountType(active ? 'ALL' : opt.id);
                    setError('');
                  }}
                  style={{
                    width: '48%',
                    paddingVertical: 9,
                    paddingHorizontal: 8,
                    borderRadius: 10,
                    borderWidth: active ? 1.5 : 1,
                    borderColor: active ? '#0284c7' : '#e2e8f0',
                    backgroundColor: active ? '#e0f2fe' : '#f8fafc',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#0369a1' : '#334155' }}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={Colors.danger} />
              <View style={{ flex: 1 }}>
                <Text style={styles.errorText}>{error}</Text>
                {(error.includes('backend server') || error.includes('offline')) && (
                  <TouchableOpacity
                    style={styles.fixConnectionBtn}
                    onPress={() => setShowServerConfig(true)}
                  >
                    <Ionicons name="construct" size={14} color="#ffffff" />
                    <Text style={styles.fixConnectionBtnText}>Fix Server Connection</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ) : null}

          {!otpSent ? (
            <>
              <Text style={styles.inputLabel}>Registered Mobile Number</Text>
              <View style={styles.phoneInputWrapper}>
                <View style={styles.countryPrefix}>
                  <Text style={styles.countryPrefixText}>+91</Text>
                </View>
                <TextInput
                  style={styles.phoneInput}
                  placeholder="Enter 10-digit mobile number"
                  placeholderTextColor={Colors.textLight}
                  keyboardType="phone-pad"
                  maxLength={13}
                  value={phone}
                  onChangeText={handlePhoneInput}
                  editable={!loading}
                />
                {phone.length === 10 && (
                  <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
                )}
              </View>

              <Text style={styles.infoCaption}>
                A 6-digit verification code will be sent via SMS to +91 {phone || 'XXXXXXXXXX'}.
              </Text>

              <TouchableOpacity
                style={[styles.primaryBtn, loading && styles.btnDisabled]}
                onPress={handleSendOtp}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.primaryBtnText}>Send Login OTP</Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
              {__DEV__ && devOtp ? (
                <View style={styles.devOtpBanner}>
                  <Ionicons name="key-outline" size={18} color="#065f46" />
                  <Text style={styles.devOtpText}>Dev OTP Preview: {devOtp}</Text>
                </View>
              ) : null}

              <View style={styles.sentPhoneBar}>
                <View style={styles.sentPhoneLeft}>
                  <Ionicons name="phone-portrait-outline" size={16} color={Colors.primary} />
                  <Text style={styles.sentPhoneText}>OTP sent to +91 {phone}</Text>
                </View>
                <TouchableOpacity onPress={handleChangeNumber} disabled={loading}>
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
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.accountName}>{acc.fullName}</Text>
                        <Text style={styles.accountMeta}>
                          {acc.role} {acc.carePulseId ? `• ${acc.carePulseId}` : ''}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <>
                  <Text style={styles.inputLabel}>Enter 6-Digit SMS OTP</Text>
                  <View style={styles.otpInputWrapper}>
                    <TextInput
                      style={styles.otpInput}
                      placeholder="• • • • • •"
                      placeholderTextColor={Colors.textLight}
                      keyboardType="number-pad"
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

                  <TouchableOpacity
                    style={[styles.primaryBtn, loading && styles.btnDisabled]}
                    onPress={handleVerifyOtp}
                    disabled={loading}
                  >
                    {loading ? (
                      <ActivityIndicator color="#ffffff" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Verify OTP & Log In</Text>
                    )}
                  </TouchableOpacity>

                  <View style={styles.resendRow}>
                    {countdown > 0 ? (
                      <Text style={styles.countdownText}>
                        Resend OTP in <Text style={styles.countdownBold}>{countdown}s</Text>
                      </Text>
                    ) : (
                      <TouchableOpacity onPress={handleSendOtp} disabled={loading}>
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
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={styles.registerLink}>Register Now</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Server IP Configuration Panel */}
        <View style={styles.serverBox}>
          <TouchableOpacity
            style={styles.serverHeaderRow}
            onPress={() => setShowServerConfig(!showServerConfig)}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons
                name={testResult?.ok ? 'wifi' : 'cloud-offline-outline'}
                size={16}
                color={testResult?.ok ? Colors.success : Colors.danger}
              />
              <Text style={styles.serverHeaderText} numberOfLines={1}>
                Server: {activeUrl}
              </Text>
              {testResult && (
                <View
                  style={[
                    styles.statusIndicatorDot,
                    { backgroundColor: testResult.ok ? Colors.success : Colors.danger },
                  ]}
                />
              )}
            </View>
            <Ionicons
              name={showServerConfig ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={Colors.textMuted}
            />
          </TouchableOpacity>

          {showServerConfig && (
            <View style={styles.serverContent}>
              <Text style={styles.serverSubtext}>
                Select or enter the backend server URL reachable from your device on Wi-Fi:
              </Text>

              <View style={styles.presetButtonsRow}>
                <TouchableOpacity
                  style={[
                    styles.presetBtn,
                    !activeUrl.includes('loca.lt') && styles.presetBtnActive,
                  ]}
                  onPress={() => handleSelectPreset(lanPreset)}
                >
                  <Ionicons
                    name="home-outline"
                    size={13}
                    color={!activeUrl.includes('loca.lt') ? '#ffffff' : Colors.textMain}
                  />
                  <Text
                    style={[
                      styles.presetBtnText,
                      !activeUrl.includes('loca.lt') && styles.presetBtnTextActive,
                    ]}
                  >
                    Wi-Fi / LAN ({detectedHost || FALLBACK_SERVER_IP})
                  </Text>
                </TouchableOpacity>

                {CLOUD_TUNNEL_URL ? (
                  <TouchableOpacity
                    style={[
                      styles.presetBtn,
                      activeUrl.includes(CLOUD_TUNNEL_URL) && styles.presetBtnActive,
                    ]}
                    onPress={() => handleSelectPreset(CLOUD_TUNNEL_URL)}
                  >
                    <Ionicons
                      name="cloud-outline"
                      size={13}
                      color={activeUrl.includes(CLOUD_TUNNEL_URL) ? '#ffffff' : Colors.textMain}
                    />
                    <Text
                      style={[
                        styles.presetBtnText,
                        activeUrl.includes(CLOUD_TUNNEL_URL) && styles.presetBtnTextActive,
                      ]}
                    >
                      Cloud Tunnel
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity style={styles.presetBtn} onPress={handleResetToAutoDetect}>
                  <Ionicons name="refresh" size={13} color={Colors.primary} />
                  <Text style={styles.presetBtnText}>Auto-Detect</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.serverInputRow}>
                <TextInput
                  style={styles.serverInput}
                  placeholder={`http://${FALLBACK_SERVER_IP}:${DEFAULT_API_PORT}`}
                  placeholderTextColor={Colors.textLight}
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={serverTarget}
                  onChangeText={setServerTarget}
                />
                <TouchableOpacity style={styles.serverSaveBtn} onPress={handleSaveServerTarget}>
                  <Text style={styles.serverSaveBtnText}>Save</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.serverActionsRow}>
                <TouchableOpacity
                  style={styles.serverActionBtn}
                  onPress={() => handleTestConnection()}
                  disabled={testingConnection}
                >
                  {testingConnection ? (
                    <ActivityIndicator size="small" color={Colors.primary} />
                  ) : (
                    <>
                      <Ionicons name="flash-outline" size={14} color={Colors.primary} />
                      <Text style={styles.serverActionBtnText}>Test Server</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.serverActionBtn}
                  onPress={handleResetToAutoDetect}
                >
                  <Ionicons name="sparkles-outline" size={14} color={Colors.primary} />
                  <Text style={styles.serverActionBtnText}>Auto Resolve</Text>
                </TouchableOpacity>
              </View>

              {testResult && (
                <View
                  style={[
                    styles.testResultBox,
                    { backgroundColor: testResult.ok ? Colors.successLight : Colors.dangerLight },
                  ]}
                >
                  <Ionicons
                    name={testResult.ok ? 'checkmark-circle' : 'close-circle'}
                    size={16}
                    color={testResult.ok ? Colors.success : Colors.danger}
                  />
                  <Text
                    style={[
                      styles.testResultText,
                      { color: testResult.ok ? Colors.success : Colors.danger },
                    ]}
                  >
                    {testResult.message}
                  </Text>
                </View>
              )}

              {saveNotice ? <Text style={styles.saveNoticeText}>{saveNotice}</Text> : null}
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 32,
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 28,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  formTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 4,
  },
  formSubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginBottom: 20,
    lineHeight: 18,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.dangerLight,
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
    gap: 8,
  },
  errorText: {
    color: Colors.danger,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
    marginBottom: 8,
  },
  phoneInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.borderLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingRight: 14,
    height: 52,
    marginBottom: 10,
    overflow: 'hidden',
  },
  countryPrefix: {
    backgroundColor: '#e2e8f0',
    height: '100%',
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    marginRight: 12,
  },
  countryPrefixText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  phoneInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textMain,
  },
  infoCaption: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 18,
    lineHeight: 17,
  },
  devOtpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 14,
  },
  devOtpText: {
    color: '#065f46',
    fontSize: 13,
    fontWeight: '700',
  },
  sentPhoneBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.borderLight,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sentPhoneLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sentPhoneText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  changePhoneLink: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  otpInputWrapper: {
    backgroundColor: Colors.borderLight,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    height: 56,
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  otpInput: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.textMain,
    letterSpacing: 10,
    textAlign: 'center',
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  resendRow: {
    alignItems: 'center',
    marginTop: 14,
  },
  countdownText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  countdownBold: {
    fontWeight: '700',
    color: Colors.textMain,
  },
  resendLink: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  accountSelectSection: {
    marginTop: 4,
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.borderLight,
    marginBottom: 10,
  },
  accountName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  accountMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  registerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  registerText: {
    color: Colors.textMuted,
    fontSize: 14,
  },
  registerLink: {
    color: Colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  fixConnectionBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.danger,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  fixConnectionBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  serverBox: {
    marginTop: 18,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  serverHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: Colors.borderLight,
  },
  serverHeaderText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMain,
    flex: 1,
  },
  serverContent: {
    padding: 14,
    gap: 10,
    backgroundColor: Colors.surface,
  },
  serverSubtext: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 16,
  },
  serverInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  serverInput: {
    flex: 1,
    height: 42,
    backgroundColor: Colors.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    fontSize: 13,
    color: Colors.textMain,
  },
  serverSaveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 8,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  serverSaveBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  serverActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  serverActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  serverActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  testResultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 8,
  },
  testResultText: {
    fontSize: 12,
    fontWeight: '700',
  },
  saveNoticeText: {
    color: Colors.success,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  statusIndicatorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 4,
  },
  presetButtonsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  presetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: Colors.borderLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  presetBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  presetBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMain,
  },
  presetBtnTextActive: {
    color: '#ffffff',
  },
});
