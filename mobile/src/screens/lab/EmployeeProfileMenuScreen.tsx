import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Linking,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';

export const EmployeeProfileMenuScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => await logout() },
    ]);
  };

  const rows: Array<{
    id: string;
    label: string;
    sub: string;
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    bg: string;
    onPress: () => void;
  }> = [
    {
      id: 'emp-profile',
      label: 'My Employee Profile',
      sub: 'Personal info, Employee ID, documents & lab details',
      icon: 'person-outline',
      color: '#0284c7',
      bg: '#e0f2fe',
      onPress: () => navigation.navigate('EmployeeProfile'),
    },
    {
      id: 'tasks',
      label: 'My Assigned Collections',
      sub: 'Home blood sample collection visits',
      icon: 'flask-outline',
      color: '#0284c7',
      bg: '#e0f2fe',
      onPress: () => navigation.navigate('LabEmployeeHome'),
    },
    {
      id: 'notifs',
      label: 'Notifications',
      sub: 'New assignments & lab updates',
      icon: 'notifications-outline',
      color: '#7c3aed',
      bg: '#ede9fe',
      onPress: () => navigation.navigate('Notifications'),
    },
    {
      id: 'help',
      label: 'Help & Support',
      sub: 'Vitlojas AI Assistant & helpline',
      icon: 'help-circle-outline',
      color: '#2563eb',
      bg: '#dbeafe',
      onPress: () => navigation.navigate('HelpCenter'),
    },
    {
      id: 'safety',
      label: 'Safety & Emergency 112',
      sub: 'Field safety guidelines & SOS',
      icon: 'shield-checkmark-outline',
      color: '#16a34a',
      bg: '#dcfce7',
      onPress: () =>
        Alert.alert('Field Safety', 'Dial 112 immediately in case of any emergency.', [
          { text: 'Call 112', style: 'destructive', onPress: () => Linking.openURL('tel:112') },
          { text: 'Close', style: 'cancel' },
        ]),
    },
    {
      id: 'book',
      label: 'Book Healthcare Services',
      sub: 'Book personal home healthcare visits',
      icon: 'heart-outline',
      color: '#e11d48',
      bg: '#ffe4e6',
      onPress: () => navigation.navigate('BookService'),
    },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.topHeader}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Employee Menu</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user?.fullName || 'E').charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={styles.name}>{user?.fullName || 'Field Phlebotomist'}</Text>
            <Text style={styles.phone}>{user?.phone ? `+91 ${user.phone}` : user?.email}</Text>
            <Text style={styles.idText}>Staff ID: {user?.carePulseId || 'VT-STAFF'}</Text>
          </View>
        </View>

        {rows.map((r) => (
          <TouchableOpacity key={r.id} style={styles.row} onPress={r.onPress}>
            <View style={[styles.iconBox, { backgroundColor: r.bg }]}>
              <Ionicons name={r.icon} size={20} color={r.color} />
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={styles.rowLabel}>{r.label}</Text>
              <Text style={styles.rowSub}>{r.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
          </TouchableOpacity>
        ))}

        <TouchableOpacity style={[styles.row, { borderBottomWidth: 0 }]} onPress={handleLogout}>
          <View style={[styles.iconBox, { backgroundColor: '#fef2f2' }]}>
            <Ionicons name="log-out-outline" size={20} color="#dc2626" />
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={[styles.rowLabel, { color: '#dc2626' }]}>Logout</Text>
            <Text style={styles.rowSub}>Sign out of your Staff account</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#fca5a5" />
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>VITLOJAS</Text>
          <Text style={styles.footerSub}>Your Health, Our Care.</Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  screenTitle: { fontSize: 18, fontWeight: '900', color: '#0f172a', marginLeft: 10 },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 6,
    borderBottomColor: '#f8fafc',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '900', color: '#0284c7' },
  name: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  phone: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 2 },
  idText: { fontSize: 11, fontWeight: '700', color: '#0284c7', marginTop: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  rowSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  footer: { alignItems: 'center', marginTop: 22 },
  footerTitle: { fontSize: 13, fontWeight: '900', letterSpacing: 1.5, color: '#0f172a' },
  footerSub: { fontSize: 11, fontWeight: '600', color: '#0284c7', marginTop: 2 },
});
