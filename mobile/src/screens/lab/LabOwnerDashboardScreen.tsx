import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api from '../../api/client';

export const LabOwnerDashboardScreen: React.FC<{ navigation: any; route?: any }> = ({
  navigation,
  route,
}) => {
  const { user } = useAuth();
  const section = route?.params?.section || 'home';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bookings, setBookings] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [financials, setFinancials] = useState<any>(null);
  const [labProfile, setLabProfile] = useState<any>(null);

  const loadData = useCallback(async () => {
    try {
      const [bRes, eRes, fRes, pRes] = await Promise.all([
        api.get('/owner/bookings').catch(() => null),
        api.get('/owner/employees').catch(() => null),
        api.get('/owner/financials').catch(() => null),
        api.get('/owner/profile').catch(() => null),
      ]);
      if (bRes?.data?.success) setBookings(bRes.data.bookings || []);
      if (eRes?.data?.success) setEmployees(eRes.data.employees || []);
      if (fRes?.data?.success) setFinancials(fRes.data);
      if (pRes?.data?.success) setLabProfile(pRes.data.lab || null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // Blood Sample Collection IST KPIs (zero Physiotherapy/Elder Care items)
  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const todaysSamples = bookings.filter((b) => {
    const bd =
      typeof b.bookingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.bookingDate)
        ? b.bookingDate
        : b.bookingDate
        ? new Date(b.bookingDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
        : '';
    return bd === todayIST && b.status !== 'CANCELLED' && b.status !== 'REJECTED';
  });
  const pendingSamples = bookings.filter((b) =>
    ['REQUESTED', 'SEARCHING', 'PENDING', 'ASSIGNED', 'ACCEPTED', 'ON_THE_WAY'].includes(b.status)
  );
  const completedSamples = bookings.filter((b) =>
    ['SAMPLE_COLLECTED', 'REPORTS_PENDING', 'COMPLETED', 'PAID'].includes(b.status)
  );
  const todaysEarnings = todaysSamples
    .filter((b) => ['COMPLETED', 'PAID'].includes(b.status))
    .reduce((sum, b) => sum + (b.pricing?.providerAmount || Math.round((b.pricing?.totalAmount || 0) * 0.8)), 0);

  const handleToggleEmployee = async (empId: string, active: boolean) => {
    try {
      await api.patch(`/owner/employees/${empId}`, { isActive: !active });
      loadData();
    } catch (e: any) {
      Alert.alert('Error', e.response?.data?.message || 'Failed to update staff status');
    }
  };

  const isSubSection = ['fleet', 'financials', 'profile'].includes(section);

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          {isSubSection && (
            <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={20} color="#0f172a" />
            </TouchableOpacity>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.headerKicker}>
              {section === 'fleet'
                ? 'PHLEBOTOMIST FLEET'
                : section === 'financials'
                ? 'CENTRE FINANCIALS'
                : section === 'profile'
                ? 'REGISTERED ADDRESS & GPS'
                : 'BLOOD SAMPLE COLLECTION'}
            </Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {labProfile?.labName || user?.fullName || 'Vitlojas Diagnostic Centre'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.avatarBtn}
          onPress={() => navigation.navigate('LabOwnerProfileMenu')}
          accessibilityLabel="Lab Owner Profile Menu"
        >
          <Ionicons name="person" size={20} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollBody}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
      >
        {loading ? (
          <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 40 }} />
        ) : section === 'fleet' ? (
          <View>
            <Text style={styles.sectionHeading}>
              Active Phlebotomists ({employees.filter((e) => e.isActive).length}/10)
            </Text>
            {employees.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="people-outline" size={34} color="#94a3b8" />
                <Text style={styles.emptyTitle}>No phlebotomists registered yet</Text>
                <Text style={styles.emptySub}>Manage staff from your Diagnostic Centre console.</Text>
              </View>
            ) : (
              employees.map((emp) => (
                <View key={emp._id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{emp.fullName}</Text>
                      <Text style={styles.cardSub}>
                        ID: {emp.employeeId} • {emp.phone}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[
                        styles.statusBtn,
                        { backgroundColor: emp.isActive ? '#dcfce7' : '#fee2e2' },
                      ]}
                      onPress={() => handleToggleEmployee(emp._id, emp.isActive)}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '800', color: emp.isActive ? '#15803d' : '#dc2626' }}>
                        {emp.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : section === 'financials' ? (
          <View>
            <Text style={styles.sectionHeading}>Centre Financials Summary</Text>
            <View style={styles.kpiGrid}>
              <View style={[styles.kpiCard, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}>
                <Text style={styles.kpiLabel}>Net Earnings</Text>
                <Text style={[styles.kpiVal, { color: '#059669' }]}>
                  ₹{Math.round(financials?.summary?.netEarnings ?? financials?.netEarnings ?? 0)}
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
                <Text style={styles.kpiLabel}>Total Orders</Text>
                <Text style={[styles.kpiVal, { color: '#1d4ed8' }]}>{bookings.length}</Text>
              </View>
            </View>
          </View>
        ) : section === 'profile' ? (
          <View style={styles.card}>
            <Text style={styles.sectionHeading}>Registered Business Address &amp; GPS</Text>
            <Text style={styles.cardTitle}>{labProfile?.labName || user?.fullName}</Text>
            <Text style={styles.cardSub}>
              {labProfile?.address?.addressLine1 || 'Address not configured'}, {labProfile?.address?.city || 'Indore'}{' '}
              {labProfile?.address?.pincode || ''}
            </Text>
            {labProfile?.address?.latitude && (
              <Text style={[styles.cardSub, { marginTop: 6, color: '#0284c7' }]}>
                GPS: {labProfile.address.latitude}, {labProfile.address.longitude}
              </Text>
            )}
          </View>
        ) : (
          /* DEFAULT HOME: BLOOD SAMPLE COLLECTION OPERATIONS */
          <>
            <View style={styles.kpiGrid}>
              <View style={[styles.kpiCard, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
                <Ionicons name="flask-outline" size={20} color="#2563eb" />
                <Text style={[styles.kpiVal, { color: '#1d4ed8' }]}>{todaysSamples.length}</Text>
                <Text style={styles.kpiLabel}>Today&apos;s Sample Collection</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: '#fff7ed', borderColor: '#fed7aa' }]}>
                <Ionicons name="time-outline" size={20} color="#ea580c" />
                <Text style={[styles.kpiVal, { color: '#c2410c' }]}>{pendingSamples.length}</Text>
                <Text style={styles.kpiLabel}>Pending Sample Collection</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }]}>
                <Ionicons name="checkmark-circle-outline" size={20} color="#16a34a" />
                <Text style={[styles.kpiVal, { color: '#15803d' }]}>{completedSamples.length}</Text>
                <Text style={styles.kpiLabel}>Completed Sample Collection</Text>
              </View>
              <TouchableOpacity
                style={[styles.kpiCard, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}
                onPress={() => navigation.push('LabOwnerHome', { section: 'financials' })}
              >
                <Ionicons name="wallet-outline" size={20} color="#059669" />
                <Text style={[styles.kpiVal, { color: '#047857' }]}>₹{Math.round(todaysEarnings)}</Text>
                <Text style={styles.kpiLabel}>Total Earnings Today</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionHeading}>Blood Sample Collection Orders ({bookings.length})</Text>
            {bookings.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="flask-outline" size={34} color="#94a3b8" />
                <Text style={styles.emptyTitle}>No blood sample orders yet</Text>
                <Text style={styles.emptySub}>New doorstep blood sample orders will appear here.</Text>
              </View>
            ) : (
              bookings.map((b) => (
                <View key={b._id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bookingNum}>#{b.bookingNumber}</Text>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{b.status}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardTitle}>Patient: {b.customerDetails?.name || 'Patient'}</Text>
                  <Text style={styles.cardSub}>
                    📍 {b.serviceAddress?.addressLine1 || 'Indore'}, {b.serviceAddress?.city || ''}
                  </Text>
                  <Text style={[styles.cardSub, { color: '#059669', fontWeight: '800', marginTop: 4 }]}>
                    Order Total: ₹{b.pricing?.totalAmount || 0}
                  </Text>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerKicker: { fontSize: 10, fontWeight: '800', color: Colors.primary, letterSpacing: 0.6 },
  headerTitle: { fontSize: 17, fontWeight: '900', color: '#0f172a', marginTop: 1 },
  avatarBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#bae6fd',
  },
  scrollBody: { padding: 16, paddingBottom: 40 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginBottom: 18 },
  kpiCard: { width: '48.5%', borderRadius: 16, borderWidth: 1.5, padding: 13 },
  kpiVal: { fontSize: 22, fontWeight: '900', marginTop: 6 },
  kpiLabel: { fontSize: 12, fontWeight: '800', color: '#0f172a', marginTop: 3 },
  sectionHeading: { fontSize: 15, fontWeight: '900', color: '#0f172a', marginBottom: 10 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bookingNum: { fontSize: 12, fontWeight: '800', color: Colors.primary },
  badge: { backgroundColor: '#e0f2fe', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 10, fontWeight: '800', color: '#0369a1' },
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a', marginTop: 4 },
  cardSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  statusBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#1e293b', marginTop: 8 },
  emptySub: { fontSize: 12, color: '#64748b', textAlign: 'center', marginTop: 4 },
});
