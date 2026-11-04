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
  const { user, logout } = useAuth();
  const [isAvailable, setIsAvailable] = useState(false);
  const [notifSound, setNotifSound] = useState(true);
  const [smsAlerts, setSmsAlerts] = useState(true);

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
});
