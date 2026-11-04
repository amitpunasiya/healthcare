import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Switch,
  Image,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api, {
  getApiBaseUrl,
  getSavedServerTarget,
  saveServerTarget,
  resetServerTargetToDefault,
  testServerConnection,
  getAutoDetectedHost,
} from '../../api/client';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';

export const ProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, token, logout } = useAuth();
  const [serverTarget, setServerTarget] = useState(getAutoDetectedHost());
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyCarePulseId = async (idToCopy?: string) => {
    if (!idToCopy) return;
    try {
      await Clipboard.setStringAsync(idToCopy);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
      Alert.alert('Vitlojas ID Copied', `Copied ${idToCopy} to clipboard! You can share this ID with Vitlojas support.`);
    } catch (e) {
      Alert.alert('Vitlojas ID', idToCopy);
    }
  };

  // Ready to Work Availability for Providers
  const [isAvailable, setIsAvailable] = useState<boolean>(false);
  const [updatingAvailability, setUpdatingAvailability] = useState<boolean>(false);

  useEffect(() => {
    const loadAvailability = async () => {
      if (user?.role === 'PROVIDER' && user?.id) {
        try {
          const cached = await AsyncStorage.getItem(`@carepulse_provider_availability_${user.id}`);
          if (cached !== null) {
            setIsAvailable(cached === 'true');
          }
          const res = await api.get('/provider/availability');
          if (res.data?.success && res.data.isAvailable !== undefined) {
            setIsAvailable(res.data.isAvailable);
            await AsyncStorage.setItem(
              `@carepulse_provider_availability_${user.id}`,
              String(res.data.isAvailable)
            );
          }
        } catch (e) {
          console.log('[PROFILE] Failed to load provider availability:', e);
        }
      }
    };
    loadAvailability();
  }, [user?.id, user?.role]);

  const handleToggleAvailability = async (newVal: boolean) => {
    setUpdatingAvailability(true);
    const prevVal = isAvailable;
    setIsAvailable(newVal);

    try {
      const res = await api.patch('/provider/availability', { isAvailable: newVal });
      if (res.data?.success) {
        const confirmedVal = res.data.isAvailable ?? newVal;
        setIsAvailable(confirmedVal);
        if (user?.id) {
          await AsyncStorage.setItem(
            `@carepulse_provider_availability_${user.id}`,
            String(confirmedVal)
          );
        }
        Alert.alert(
          confirmedVal ? '🟢 Ready to Work' : '⚪ Not Available',
          confirmedVal
            ? 'You are now available for new bookings.'
            : 'You are now unavailable for new bookings.'
        );
      } else {
        throw new Error(res.data?.message || 'Unable to update availability');
      }
    } catch (err: any) {
      setIsAvailable(prevVal);
      Alert.alert(
        'Availability Error',
        err.response?.data?.message || 'Unable to update availability. Please try again.'
      );
    } finally {
      setUpdatingAvailability(false);
    }
  };

  useEffect(() => {
    const loadTarget = async () => {
      const target = await getSavedServerTarget();
      setServerTarget(target);
    };
    loadTarget();
  }, []);

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const result = await testServerConnection(serverTarget);
      setTestResult(result);
    } catch (err: any) {
      setTestResult({ ok: false, message: err.message || 'Connection test failed' });
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSaveTarget = async () => {
    if (!serverTarget.trim()) return;
    try {
      const updatedUrl = await saveServerTarget(serverTarget);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
      Alert.alert('Server Target Updated', `API requests will now connect to:\n${updatedUrl}`);
    } catch (e) {
      Alert.alert('Error', 'Could not save server target');
    }
  };

  const handleResetDefault = async () => {
    try {
      const updatedUrl = await resetServerTargetToDefault();
      setServerTarget(getAutoDetectedHost());
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
      Alert.alert('Reset Successful', `Reset to auto-detected server:\n${updatedUrl}`);
    } catch (e) {
      Alert.alert('Error', 'Could not reset server settings');
    }
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out from CarePulse?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  // Provider Selfie Doc ID
  const selfieDocId =
    user?.profile?.selfieDocId?._id ||
    (typeof user?.profile?.selfieDocId === 'string' ? user?.profile?.selfieDocId : null);
  const selfieUri =
    selfieDocId && token ? `${getApiBaseUrl()}/documents/view/${selfieDocId}` : null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile Header */}
      <View style={styles.profileCard}>
        <View style={styles.avatarCircle}>
          {selfieUri ? (
            <Image
              source={{
                uri: selfieUri,
                headers: { Authorization: `Bearer ${token}` },
              }}
              style={styles.avatarImage}
              resizeMode="cover"
            />
          ) : (
            <Text style={styles.avatarInitials}>
              {(user?.fullName || 'U').slice(0, 2).toUpperCase()}
            </Text>
          )}
        </View>
        <Text style={styles.userName}>{user?.fullName || 'CarePulse User'}</Text>
        <Text style={styles.userEmail}>{user?.email || 'user@example.com'}</Text>

        <View style={styles.badgeRow}>
          <View style={styles.roleBadge}>
            <Text style={styles.roleBadgeText}>ROLE: {user?.role || 'CUSTOMER'}</Text>
          </View>
          {user?.verificationStatus ? (
            <View style={styles.verBadge}>
              <Text style={styles.verBadgeText}>{user.verificationStatus}</Text>
            </View>
          ) : null}
        </View>

        {/* Vitlojas ID Card with Copy Button */}
        <View style={styles.carePulseIdCard}>
          <View style={styles.carePulseIdLeft}>
            <View style={styles.carePulseIdIcon}>
              <Ionicons name="finger-print" size={18} color={Colors.primary} />
            </View>
            <View>
              <Text style={styles.carePulseIdLabel}>VITLOJAS ID</Text>
              <Text style={styles.carePulseIdValue}>{user?.carePulseId || 'CP-USER'}</Text>
            </View>
          </View>
          {user?.carePulseId ? (
            <TouchableOpacity
              style={styles.carePulseCopyBtn}
              onPress={() => handleCopyCarePulseId(user.carePulseId)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={copiedId ? 'checkmark-circle' : 'copy-outline'}
                size={15}
                color={copiedId ? '#16a34a' : Colors.primary}
              />
              <Text style={[styles.carePulseCopyText, copiedId && { color: '#16a34a' }]}>
                {copiedId ? 'Copied' : 'Copy'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Provider Verification & Live Selfie Status */}
      {user?.role === 'PROVIDER' && (
        <View style={styles.card}>
          <View style={styles.verCardHeader}>
            <Ionicons name="shield-checkmark-outline" size={20} color={Colors.primary} />
            <Text style={styles.sectionTitle}>Verification & Provider Selfie</Text>
          </View>
          <View style={styles.selfieVerRow}>
            {selfieUri ? (
              <Image
                source={{
                  uri: selfieUri,
                  headers: { Authorization: `Bearer ${token}` },
                }}
                style={styles.selfieVerThumb}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.selfieVerPlaceholder}>
                <Ionicons name="camera-outline" size={26} color={Colors.primary} />
              </View>
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.selfieVerTitle}>Provider Live Selfie</Text>
              <Text style={styles.selfieVerDesc}>
                {user?.verificationStatus === 'VERIFIED'
                  ? 'Identity & live selfie verified by Admin'
                  : user?.verificationStatus === 'REJECTED'
                  ? 'Selfie or documents rejected during review'
                  : 'Live selfie submitted, under Admin review'}
              </Text>
              <View style={styles.statusPillSmall}>
                <Text style={styles.statusPillSmallText}>
                  STATUS: {user?.verificationStatus || 'PENDING_VERIFICATION'}
                </Text>
              </View>
            </View>
          </View>
          {user?.rejectionReason ? (
            <View style={styles.rejectionBox}>
              <Text style={styles.rejectionTitle}>Rejection Reason:</Text>
              <Text style={styles.rejectionText}>{user.rejectionReason}</Text>
            </View>
          ) : null}
        </View>
      )}

      {/* Work Availability Card (Providers only) */}
      {user?.role === 'PROVIDER' && (
        <View style={styles.card}>
          <View style={styles.availCardHeader}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.sectionTitle}>Work Availability</Text>
              <Text style={styles.sectionSubtitle}>
                Control whether you receive new customer bookings
              </Text>
            </View>
            {updatingAvailability ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <Switch
                value={isAvailable}
                onValueChange={handleToggleAvailability}
                trackColor={{ false: '#e2e8f0', true: '#86efac' }}
                thumbColor={isAvailable ? '#16a34a' : '#94a3b8'}
                ios_backgroundColor="#e2e8f0"
                style={{ transform: [{ scaleX: 1.15 }, { scaleY: 1.15 }] }}
              />
            )}
          </View>

          <TouchableOpacity
            style={[
              styles.availBadgeButton,
              isAvailable ? styles.availBadgeButtonOn : styles.availBadgeButtonOff,
            ]}
            activeOpacity={0.8}
            onPress={() => handleToggleAvailability(!isAvailable)}
            disabled={updatingAvailability}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.availBadgeButtonText,
                    { color: isAvailable ? '#16a34a' : '#475569' },
                  ]}
                >
                  {isAvailable ? '🟢 Ready to Work' : '⚪ Not Available'}
                </Text>
                <Text style={styles.availBadgeSubtitle}>
                  {isAvailable
                    ? "You're available to receive new bookings"
                    : "You won't receive new booking requests"}
                </Text>
              </View>
              <Ionicons
                name={isAvailable ? 'checkmark-circle' : 'close-circle-outline'}
                size={22}
                color={isAvailable ? '#16a34a' : '#94a3b8'}
              />
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Account Info */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Account Details</Text>
        <View style={styles.infoRow}>
          <Ionicons name="call-outline" size={18} color={Colors.textMuted} />
          <Text style={styles.infoLabel}>Phone Number</Text>
          <Text style={styles.infoValue}>{user?.phone || 'Not set'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="shield-checkmark-outline" size={18} color={Colors.textMuted} />
          <Text style={styles.infoLabel}>Account Status</Text>
          <Text style={[styles.infoValue, { color: Colors.success }]}>Active</Text>
        </View>
      </View>

      {/* Help & Support Section */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Help & Support</Text>
        <Text style={styles.sectionSubtitle}>
          24x7 resolution, CarePulse Assistant, and complaint management
        </Text>

        <TouchableOpacity
          style={styles.supportRow}
          activeOpacity={0.7}
          onPress={() => navigation.navigate('HelpCenter')}
        >
          <View style={[styles.supportIconWrap, { backgroundColor: '#eff6ff' }]}>
            <Ionicons name="help-buoy" size={20} color={Colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.supportRowTitle}>Help Center & FAQs</Text>
            <Text style={styles.supportRowSub}>Instant AI bot, booking help, and call support</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textLight} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.supportRow}
          activeOpacity={0.7}
          onPress={() => navigation.navigate('MySupportRequests')}
        >
          <View style={[styles.supportIconWrap, { backgroundColor: '#faf5ff' }]}>
            <Ionicons name="receipt" size={20} color="#9333ea" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.supportRowTitle}>My Support Requests</Text>
            <Text style={styles.supportRowSub}>Track your open complaints and tickets</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textLight} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.supportRow, { borderBottomWidth: 0 }]}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate('ReportIssue', {
              reportType: user?.role === 'PROVIDER' ? 'CUSTOMER_COMPLAINT' : 'PROVIDER_COMPLAINT',
            })
          }
        >
          <View style={[styles.supportIconWrap, { backgroundColor: '#fef2f2' }]}>
            <Ionicons name="alert-circle" size={20} color="#dc2626" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.supportRowTitle, { color: '#dc2626' }]}>
              {user?.role === 'PROVIDER' ? 'Report a Customer' : 'Report a Provider'}
            </Text>
            <Text style={styles.supportRowSub}>File misconduct, payment, or safety report</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textLight} />
        </TouchableOpacity>
      </View>

      {/* Share & Invite Section */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Share & Invite</Text>
        <Text style={styles.sectionSubtitle}>
          Invite friends & family to CarePulse home healthcare
        </Text>

        <TouchableOpacity
          style={[styles.supportRow, { borderBottomWidth: 0 }]}
          activeOpacity={0.7}
          onPress={() => navigation.navigate('ShareInvite')}
        >
          <View style={[styles.supportIconWrap, { backgroundColor: '#f0fdf4' }]}>
            <Ionicons name="gift-outline" size={20} color="#16a34a" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.supportRowTitle, { color: '#16a34a' }]}>
              📤 Share CarePulse
            </Text>
            <Text style={styles.supportRowSub}>
              Share app download link & your personalized invite code
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textLight} />
        </TouchableOpacity>
      </View>

      {/* LAN Server IP Configuration */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Backend Connection Settings</Text>
        <Text style={styles.sectionSubtitle}>
          Current Active URL: {getApiBaseUrl()}
        </Text>

        <View style={styles.ipInputRow}>
          <TextInput
            style={styles.ipInput}
            value={serverTarget}
            onChangeText={setServerTarget}
            placeholder="e.g. 192.168.29.14 or tunnel URL"
            placeholderTextColor={Colors.textLight}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity style={styles.saveIpBtn} onPress={handleSaveTarget}>
            <Text style={styles.saveIpBtnText}>Save</Text>
          </TouchableOpacity>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <TouchableOpacity
            style={[styles.actionBtn, { flex: 1, backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1 }]}
            onPress={handleTestConnection}
            disabled={testingConnection}
          >
            {testingConnection ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <Text style={{ color: Colors.primary, fontWeight: '700', fontSize: 13, textAlign: 'center' }}>
                Test Connection
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { flex: 1, backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1 }]}
            onPress={handleResetDefault}
          >
            <Text style={{ color: Colors.textMuted, fontWeight: '700', fontSize: 13, textAlign: 'center' }}>
              Reset to Detected
            </Text>
          </TouchableOpacity>
        </View>

        {testResult ? (
          <View style={{ marginTop: 10, padding: 8, borderRadius: 8, backgroundColor: testResult.ok ? Colors.successLight : Colors.dangerLight }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: testResult.ok ? Colors.success : Colors.danger }}>
              {testResult.ok ? '✓ ' : '✕ '}{testResult.message}
            </Text>
          </View>
        ) : null}

        {savedSuccess ? (
          <Text style={styles.savedNotice}>✓ Connected to new backend target</Text>
        ) : null}
      </View>

      {/* Sign out button */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
        <Ionicons name="log-out-outline" size={20} color={Colors.danger} />
        <Text style={styles.logoutBtnText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 16,
    paddingTop: 50,
    gap: 14,
    paddingBottom: 40,
  },
  profileCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    overflow: 'hidden',
  },
  avatarImage: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  avatarInitials: {
    fontSize: 24,
    fontWeight: '800',
    color: '#ffffff',
  },
  verCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  selfieVerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  selfieVerThumb: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  selfieVerPlaceholder: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selfieVerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  selfieVerDesc: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  statusPillSmall: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 2,
  },
  statusPillSmallText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.5,
  },
  rejectionBox: {
    marginTop: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    padding: 10,
  },
  rejectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
    marginBottom: 2,
  },
  rejectionText: {
    fontSize: 12,
    color: '#991b1b',
  },
  userName: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textMain,
  },
  userEmail: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  roleBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  verBadge: {
    backgroundColor: Colors.successLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  verBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.success,
  },
  carePulseIdCard: {
    marginTop: 16,
    width: '100%',
    backgroundColor: '#f0f9ff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bae6fd',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  carePulseIdLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  carePulseIdIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  carePulseIdLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#0284c7',
    letterSpacing: 0.5,
  },
  carePulseIdValue: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0369a1',
    letterSpacing: 0.8,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 1,
  },
  carePulseCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  carePulseCopyText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 12,
    lineHeight: 16,
  },
  availCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  availBadgeButton: {
    marginTop: 8,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  availBadgeButtonOn: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  availBadgeButtonOff: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  availBadgeButtonText: {
    fontSize: 15,
    fontWeight: '800',
  },
  availBadgeSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 3,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  infoLabel: {
    fontSize: 13,
    color: Colors.textMuted,
    flex: 1,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  supportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  supportIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportRowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  supportRowSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  ipInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ipInput: {
    flex: 1,
    backgroundColor: Colors.borderLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: Colors.textMain,
  },
  saveIpBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveIpBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  savedNotice: {
    color: Colors.success,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
  },
  actionBtn: {
    height: 38,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.dangerLight,
    height: 48,
    borderRadius: 14,
    gap: 8,
    marginTop: 8,
  },
  logoutBtnText: {
    color: Colors.danger,
    fontSize: 14,
    fontWeight: '800',
  },
});
