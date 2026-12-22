import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  TextInput,
  ActivityIndicator,
  Linking,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { ProviderHeader } from '../../components/provider/ProviderHeader';
import { useAuth } from '../../context/AuthContext';
import api, {
  getApiBaseUrl,
  getSavedServerTarget,
  saveServerTarget,
  resetServerTargetToDefault,
  testServerConnection,
  getAutoDetectedHost,
} from '../../api/client';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const ProviderSettingsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout, refreshUser } = useAuth();
  const [isAvailable, setIsAvailable] = useState(false);
  const [notifSound, setNotifSound] = useState(true);
  const [smsAlerts, setSmsAlerts] = useState(true);

  // Change Mobile Number Modal State
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneStep, setPhoneStep] = useState<'phone' | 'otp'>('phone');
  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false);
  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  // Registration Progress State
  const [regBreakdown, setRegBreakdown] = useState<any>(null);

  // Server IP / Connectivity
  const [serverTarget, setServerTarget] = useState(getAutoDetectedHost());
  const [activeUrl, setActiveUrl] = useState(getApiBaseUrl());
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      if (user?.id) {
        const cached = await AsyncStorage.getItem(`@carepulse_provider_availability_${user.id}`);
        if (cached !== null) setIsAvailable(cached === 'true');
      }
      const saved = await getSavedServerTarget();
      setServerTarget(saved);
      setActiveUrl(getApiBaseUrl());

      const res = await api.get('/provider/availability');
      if (res.data?.success && res.data.isAvailable !== undefined) {
        setIsAvailable(res.data.isAvailable);
      }

      try {
        const progRes = await api.get('/providers/registration-progress');
        if (progRes.data?.success) {
          setRegBreakdown(progRes.data.breakdown);
        }
      } catch (_) {}
    } catch (e) {
      // silent
    }
  };

  const handleToggleAvailability = async (newVal: boolean) => {
    setIsAvailable(newVal);
    try {
      const res = await api.patch('/provider/availability', { isAvailable: newVal });
      if (res.data?.success) {
        if (user?.id) {
          await AsyncStorage.setItem(
            `@carepulse_provider_availability_${user.id}`,
            String(res.data.isAvailable ?? newVal)
          );
        }
      }
    } catch (err: any) {
      setIsAvailable(!newVal);
      Alert.alert('Error', err.response?.data?.message || 'Failed to update availability.');
    }
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const res = await testServerConnection(serverTarget);
      setTestResult(res);
    } catch (err: any) {
      setTestResult({ ok: false, message: 'Connection test failed' });
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSaveServer = async () => {
    try {
      const newUrl = await saveServerTarget(serverTarget);
      setActiveUrl(newUrl);
      Alert.alert('Saved', 'Server target address updated!');
      handleTestConnection();
    } catch (e) {
      Alert.alert('Error', 'Failed to save server target.');
    }
  };

  const handleResetServer = async () => {
    try {
      const newUrl = await resetServerTargetToDefault();
      setServerTarget(getAutoDetectedHost());
      setActiveUrl(newUrl);
      Alert.alert('Reset', 'Server settings reset to default auto-detection.');
      handleTestConnection();
    } catch (e) {
      Alert.alert('Error', 'Failed to reset settings.');
    }
  };

  // Resend timer countdown
  useEffect(() => {
    let interval: any;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handleSendPhoneOtp = async () => {
    const cleaned = newPhone.replace(/\D/g, '').slice(-10);
    if (cleaned.length !== 10) {
      Alert.alert('Invalid Number', 'Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (cleaned === user?.phone) {
      Alert.alert('Same Number', 'New number cannot be the same as your current registered number.');
      return;
    }

    setSendingPhoneOtp(true);
    try {
      const res = await api.post('/auth/change-phone/send-otp', { newPhone: cleaned });
      if (res.data?.success) {
        setPhoneStep('otp');
        setResendTimer(60);
        Alert.alert('OTP Sent', res.data.message || `Verification OTP sent to +91 ${cleaned}`);
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to send OTP.');
    } finally {
      setSendingPhoneOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    const cleaned = newPhone.replace(/\D/g, '').slice(-10);
    if (!phoneOtp || phoneOtp.trim().length < 4) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit verification code received on SMS.');
      return;
    }

    setVerifyingPhoneOtp(true);
    try {
      const res = await api.post('/auth/change-phone/verify-otp', {
        newPhone: cleaned,
        otp: phoneOtp.trim(),
      });
      if (res.data?.success) {
        Alert.alert('Success', 'Registered mobile number updated successfully!');
        if (refreshUser) await refreshUser();
        setShowPhoneModal(false);
        setPhoneStep('phone');
        setNewPhone('');
        setPhoneOtp('');
      }
    } catch (err: any) {
      Alert.alert('Verification Failed', err.response?.data?.message || 'Invalid or expired OTP.');
    } finally {
      setVerifyingPhoneOtp(false);
    }
  };

  const handleLogoutAllDevices = () => {
    Alert.alert(
      'Sign Out of All Devices',
      'Are you sure you want to log out from all active sessions across all devices? You will need to log in again using your registered mobile number and OTP.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out All Devices',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post('/auth/logout-all');
            } catch (_) {}
            await logout();
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out of your provider portal?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: () => logout(),
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <ProviderHeader
        title="Settings"
        subtitle="App Preferences & Connectivity"
        navigation={navigation}
        showBack={true}
        currentRoute="ProviderSettings"
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Complete Your Registration Card */}
        {regBreakdown && (
          <View
            style={[
              styles.card,
              {
                borderColor: regBreakdown.progressPercentage === 100 ? '#bbf7d0' : '#fed7aa',
                backgroundColor: regBreakdown.progressPercentage === 100 ? '#f0fdf4' : '#fffaf5',
              },
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons
                  name={regBreakdown.progressPercentage === 100 ? 'shield-checkmark' : 'alert-circle'}
                  size={22}
                  color={regBreakdown.progressPercentage === 100 ? '#16a34a' : '#ea580c'}
                />
                <View>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a' }}>
                    Complete Your Registration
                  </Text>
                  <Text style={{ fontSize: 11, color: '#64748b' }}>
                    Status: <Text style={{ fontWeight: '700', color: regBreakdown.status === 'VERIFIED' ? '#16a34a' : '#ea580c' }}>{regBreakdown.status}</Text>
                  </Text>
                </View>
              </View>

              <Text style={{ fontSize: 18, fontWeight: '900', color: regBreakdown.progressPercentage >= 80 ? '#16a34a' : '#ea580c' }}>
                {regBreakdown.progressPercentage}%
              </Text>
            </View>

            {/* Progress Bar */}
            <View style={{ height: 6, backgroundColor: '#e2e8f0', borderRadius: 999, overflow: 'hidden', marginVertical: 6 }}>
              <View
                style={{
                  height: '100%',
                  width: `${regBreakdown.progressPercentage}%`,
                  backgroundColor: regBreakdown.progressPercentage >= 80 ? '#16a34a' : '#ea580c',
                  borderRadius: 999,
                }}
              />
            </View>

            {/* Completed Steps */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginVertical: 6 }}>
              {['PERSONAL', 'PROFESSIONAL', 'DOCUMENTS', 'BANK', 'SUBMISSION'].map((stepKey) => {
                const isDone = regBreakdown.completedSections?.includes(stepKey);
                return (
                  <View
                    key={stepKey}
                    style={{
                      paddingVertical: 2,
                      paddingHorizontal: 6,
                      borderRadius: 4,
                      backgroundColor: isDone ? '#dcfce7' : '#ffffff',
                      borderWidth: 1,
                      borderColor: isDone ? '#bbf7d0' : '#e2e8f0',
                    }}
                  >
                    <Text style={{ fontSize: 9, fontWeight: '700', color: isDone ? '#166534' : '#94a3b8' }}>
                      {isDone ? '✓ ' : '○ '}
                      {stepKey}
                    </Text>
                  </View>
                );
              })}
            </View>

            {regBreakdown.missingRequirements?.length > 0 && (
              <Text style={{ fontSize: 11, color: '#c2410c', marginTop: 4 }}>
                <Text style={{ fontWeight: '700' }}>Pending: </Text>
                {regBreakdown.missingRequirements.slice(0, 2).join(', ')}
                {regBreakdown.missingRequirements.length > 2 ? ` +${regBreakdown.missingRequirements.length - 2} more` : ''}
              </Text>
            )}

            <TouchableOpacity
              style={{
                marginTop: 10,
                backgroundColor: Colors.primary,
                paddingVertical: 8,
                borderRadius: 8,
                flexDirection: 'row',
                justifyContent: 'center',
                alignItems: 'center',
                gap: 6,
              }}
              onPress={() =>
                navigation.navigate('RegistrationCompletionDashboard', {
                  step: regBreakdown.firstIncompleteStep || 1,
                })
              }
            >
              <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 13 }}>
                Continue Registration
              </Text>
              <Ionicons name="arrow-forward" size={14} color="#ffffff" />
            </TouchableOpacity>
          </View>
        )}

        {/* Availability Toggle Section */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="radio-outline" size={20} color={Colors.primary} />
            <Text style={styles.cardTitle}>Duty Availability</Text>
          </View>
          <View style={styles.settingRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingLabel}>Ready to Work Mode</Text>
              <Text style={styles.settingSub}>
                When active, your profile is marked as live and receives incoming home visit requests.
              </Text>
            </View>
            <Switch
              value={isAvailable}
              onValueChange={handleToggleAvailability}
              thumbColor={isAvailable ? Colors.success : '#f4f3f4'}
              trackColor={{ false: '#cbd5e1', true: Colors.successLight }}
            />
          </View>
        </View>

        {/* Notifications */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="notifications-outline" size={20} color={Colors.primary} />
            <Text style={styles.cardTitle}>Notifications & Alerts</Text>
          </View>

          <View style={styles.settingRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingLabel}>Loud Chime on New Request</Text>
              <Text style={styles.settingSub}>Plays an audible alert when a new request arrives.</Text>
            </View>
            <Switch
              value={notifSound}
              onValueChange={setNotifSound}
              thumbColor={notifSound ? Colors.primary : '#f4f3f4'}
              trackColor={{ false: '#cbd5e1', true: Colors.primaryLight }}
            />
          </View>

          <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingLabel}>SMS Alerts</Text>
              <Text style={styles.settingSub}>Receive text alerts for confirmed scheduled bookings.</Text>
            </View>
            <Switch
              value={smsAlerts}
              onValueChange={setSmsAlerts}
              thumbColor={smsAlerts ? Colors.primary : '#f4f3f4'}
              trackColor={{ false: '#cbd5e1', true: Colors.primaryLight }}
            />
          </View>
        </View>

        {/* Server & Connectivity Settings */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="wifi-outline" size={20} color={Colors.primary} />
            <Text style={styles.cardTitle}>Network & Server Settings</Text>
          </View>

          <Text style={styles.settingSub}>Active Base API URL: {activeUrl}</Text>

          <View style={styles.serverInputRow}>
            <TextInput
              style={styles.serverInput}
              value={serverTarget}
              onChangeText={setServerTarget}
              placeholder="192.168.x.x or tunnel URL"
            />
            <TouchableOpacity style={styles.saveServerBtn} onPress={handleSaveServer}>
              <Text style={styles.saveServerBtnText}>Save</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.serverActionsRow}>
            <TouchableOpacity
              style={styles.testBtn}
              onPress={handleTestConnection}
              disabled={testingConnection}
            >
              {testingConnection ? (
                <ActivityIndicator size="small" color={Colors.primary} />
              ) : (
                <>
                  <Ionicons name="flash-outline" size={14} color={Colors.primary} />
                  <Text style={styles.testBtnText}>Test Connection</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.resetBtn} onPress={handleResetServer}>
              <Ionicons name="refresh-outline" size={14} color={Colors.textMuted} />
              <Text style={styles.resetBtnText}>Auto-Detect</Text>
            </TouchableOpacity>
          </View>

          {testResult && (
            <View
              style={[
                styles.testResultBox,
                { backgroundColor: testResult.ok ? '#d1fae5' : '#fee2e2' },
              ]}
            >
              <Ionicons
                name={testResult.ok ? 'checkmark-circle' : 'alert-circle'}
                size={16}
                color={testResult.ok ? '#065f46' : Colors.danger}
              />
              <Text
                style={[
                  styles.testResultText,
                  { color: testResult.ok ? '#065f46' : '#991b1b' },
                ]}
              >
                {testResult.message}
              </Text>
            </View>
          )}
        </View>

        {/* Security & Registered Mobile */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="shield-checkmark-outline" size={20} color={Colors.primary} />
            <Text style={styles.cardTitle}>Security & Registered Phone</Text>
          </View>

          <TouchableOpacity
            style={styles.linkRow}
            onPress={() => {
              setShowPhoneModal(true);
              setPhoneStep('phone');
              setNewPhone('');
              setPhoneOtp('');
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <Ionicons name="phone-portrait-outline" size={18} color="#0284c7" />
              <View style={{ flex: 1 }}>
                <Text style={styles.linkText}>Change Registered Mobile Number</Text>
                <Text style={{ fontSize: 11, color: Colors.textMuted, marginTop: 2 }}>
                  Current: +91 {user?.phone || 'Not set'} (SMS OTP Verified)
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textLight} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.linkRow, { borderBottomWidth: 0 }]}
            onPress={handleLogoutAllDevices}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <Ionicons name="log-out-outline" size={18} color="#dc2626" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.linkText, { color: '#dc2626' }]}>Sign Out of All Devices</Text>
                <Text style={{ fontSize: 11, color: Colors.textMuted, marginTop: 2 }}>
                  Revoke sessions across all browsers & phones
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#fca5a5" />
          </TouchableOpacity>
        </View>

        {/* Support & Legal */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="help-buoy-outline" size={20} color={Colors.primary} />
            <Text style={styles.cardTitle}>Help & Support</Text>
          </View>

          <TouchableOpacity
            style={styles.linkRow}
            onPress={() => navigation.navigate('HelpCenter')}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="help-buoy" size={18} color={Colors.primary} />
              <Text style={styles.linkText}>Help Center & AI Assistant</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textLight} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkRow}
            onPress={() =>
              navigation.navigate('ReportIssue', {
                reportType: 'CUSTOMER_COMPLAINT',
              })
            }
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="alert-circle-outline" size={18} color="#dc2626" />
              <Text style={[styles.linkText, { color: '#dc2626' }]}>Report a Customer / Problem</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textLight} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkRow}
            onPress={() => navigation.navigate('MySupportRequests')}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="folder-open-outline" size={18} color="#9333ea" />
              <Text style={styles.linkText}>My Support Requests</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textLight} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkRow}
            onPress={() => navigation.navigate('ShareInvite')}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="gift-outline" size={18} color="#16a34a" />
              <Text style={[styles.linkText, { color: '#16a34a' }]}>Share & Invite Colleagues & Patients</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textLight} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.linkRow, { borderBottomWidth: 0 }]}
            onPress={() => Alert.alert('Platform Policies', 'Vitlojas Provider Agreement v1.0 (2026). Standard platform commission is 20%.')}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="document-text-outline" size={18} color={Colors.primary} />
              <Text style={styles.linkText}>Terms & Commission Policies</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textLight} />
          </TouchableOpacity>
        </View>

        {/* Logout Button */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
          <Ionicons name="log-out-outline" size={20} color={Colors.danger} />
          <Text style={styles.logoutBtnText}>Sign Out of Vitlojas Provider</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Change Registered Mobile Number Modal */}
      <Modal
        visible={showPhoneModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPhoneModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="phone-portrait" size={22} color={Colors.primary} />
                <Text style={styles.modalTitle}>Change Mobile Number</Text>
              </View>
              <TouchableOpacity onPress={() => setShowPhoneModal(false)}>
                <Ionicons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              {phoneStep === 'phone'
                ? 'Enter your new 10-digit Indian mobile number. We will send an SMS verification OTP.'
                : `Enter the 6-digit SMS OTP sent to +91 ${newPhone}`}
            </Text>

            {phoneStep === 'phone' ? (
              <View style={{ marginTop: 14 }}>
                <Text style={styles.inputLabel}>New 10-Digit Mobile Number</Text>
                <View style={styles.phoneInputRow}>
                  <Text style={styles.countryCode}>+91</Text>
                  <TextInput
                    style={styles.phoneTextInput}
                    value={newPhone}
                    onChangeText={(val) => setNewPhone(val.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Enter 10-digit number"
                    keyboardType="phone-pad"
                    maxLength={10}
                    placeholderTextColor="#94a3b8"
                    autoFocus
                  />
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
                  <TouchableOpacity
                    style={[styles.modalBtn, { backgroundColor: '#f1f5f9' }]}
                    onPress={() => setShowPhoneModal(false)}
                  >
                    <Text style={[styles.modalBtnText, { color: '#475569' }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.modalBtn,
                      { backgroundColor: newPhone.length === 10 ? Colors.primary : '#cbd5e1' },
                    ]}
                    onPress={handleSendPhoneOtp}
                    disabled={sendingPhoneOtp || newPhone.length !== 10}
                  >
                    <Text style={[styles.modalBtnText, { color: '#ffffff' }]}>
                      {sendingPhoneOtp ? 'Sending OTP...' : 'Send SMS OTP'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ marginTop: 14 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.inputLabel}>6-Digit SMS OTP</Text>
                  <TouchableOpacity onPress={() => setPhoneStep('phone')}>
                    <Text style={{ fontSize: 12, color: Colors.primary, fontWeight: '700' }}>Change</Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={styles.otpInput}
                  value={phoneOtp}
                  onChangeText={(val) => setPhoneOtp(val.replace(/\D/g, '').slice(0, 6))}
                  placeholder="• • • • • •"
                  keyboardType="numeric"
                  maxLength={6}
                  placeholderTextColor="#94a3b8"
                  autoFocus
                />

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text style={{ fontSize: 11, color: '#64748b' }}>Sent to +91 {newPhone}</Text>
                  {resendTimer > 0 ? (
                    <Text style={{ fontSize: 11, color: '#94a3b8' }}>Resend in {resendTimer}s</Text>
                  ) : (
                    <TouchableOpacity onPress={handleSendPhoneOtp} disabled={sendingPhoneOtp}>
                      <Text style={{ fontSize: 11, color: Colors.primary, fontWeight: '700' }}>Resend OTP</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
                  <TouchableOpacity
                    style={[styles.modalBtn, { backgroundColor: '#f1f5f9' }]}
                    onPress={() => setPhoneStep('phone')}
                  >
                    <Text style={[styles.modalBtnText, { color: '#475569' }]}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.modalBtn,
                      { backgroundColor: phoneOtp.length >= 4 ? Colors.primary : '#cbd5e1' },
                    ]}
                    onPress={handleVerifyPhoneOtp}
                    disabled={verifyingPhoneOtp || phoneOtp.length < 4}
                  >
                    <Text style={[styles.modalBtnText, { color: '#ffffff' }]}>
                      {verifyingPhoneOtp ? 'Verifying...' : 'Verify & Update'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: 16,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
    gap: 12,
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  settingSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
    lineHeight: 16,
  },
  serverInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  serverInput: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: Colors.textMain,
  },
  saveServerBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveServerBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  serverActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  testBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    paddingVertical: 8,
    borderRadius: 8,
  },
  testBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  resetBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#f1f5f9',
    paddingVertical: 8,
    borderRadius: 8,
  },
  resetBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  testResultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 8,
    marginTop: 10,
  },
  testResultText: {
    fontSize: 11,
    fontWeight: '700',
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMain,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fee2e2',
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 10,
  },
  logoutBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.danger,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 400,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
  },
  modalSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 18,
    marginTop: 4,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
    marginBottom: 6,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    overflow: 'hidden',
  },
  countryCode: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontWeight: '700',
    color: Colors.textMuted,
    backgroundColor: '#f1f5f9',
    fontSize: 14,
  },
  phoneTextInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textMain,
  },
  otpInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingVertical: 12,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 8,
    backgroundColor: '#f8fafc',
    color: Colors.textMain,
    marginTop: 6,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
