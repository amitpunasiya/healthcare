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
  Image,
  Linking,
  Modal,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api from '../../api/client';
import { getProviderPhotoUrl } from '../../utils/photoUtils';

export const LabEmployeePortalScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout } = useAuth();
  const [employee, setEmployee] = useState<any>(null);
  const [summary, setSummary] = useState({ todayCollections: 0, pendingCollections: 0, activeBookings: 0, completedCollections: 0 });
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [rejectBookingId, setRejectBookingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [otpBookingId, setOtpBookingId] = useState<string | null>(null);
  const [enteredOtp, setEnteredOtp] = useState('');

  const loadTasks = useCallback(async () => {
    try {
      const res = await api.get('/employee/bookings');
      if (res.data?.success) {
        setEmployee(res.data.employee || null);
        if (res.data.summary) setSummary(res.data.summary);
        setBookings(res.data.bookings || []);
      }
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadTasks();
    }, [loadTasks])
  );

  const handleAccept = async (bookingId: string) => {
    try {
      const res = await api.post(`/employee/bookings/${bookingId}/accept`);
      if (res.data?.success) {
        Alert.alert('Accepted', res.data.message);
        loadTasks();
      }
    } catch (e: any) {
      Alert.alert('Restricted', e.response?.data?.message || 'Could not accept booking');
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectBookingId || !rejectReason.trim()) return;
    try {
      const res = await api.post(`/employee/bookings/${rejectBookingId}/reject`, { reason: rejectReason.trim() });
      if (res.data?.success) {
        setRejectBookingId(null);
        setRejectReason('');
        Alert.alert('Rejected', res.data.message);
        loadTasks();
      }
    } catch (e: any) {
      Alert.alert('Error', e.response?.data?.message || 'Failed to reject assignment');
    }
  };

  const handleStartTrip = async (bookingId: string) => {
    try {
      const res = await api.patch(`/employee/bookings/${bookingId}/status`, { status: 'ON_THE_WAY' });
      if (res.data?.success) {
        Alert.alert('Status Updated', 'Marked as On The Way to patient location.');
        loadTasks();
      }
    } catch (e: any) {
      Alert.alert('Error', e.response?.data?.message || 'Failed to update status');
    }
  };

  const handleCompleteOtp = async () => {
    if (!otpBookingId || !enteredOtp.trim()) return;
    try {
      const res = await api.patch(`/employee/bookings/${otpBookingId}/status`, {
        status: 'SAMPLE_COLLECTED',
        otp: enteredOtp.trim(),
      });
      if (res.data?.success) {
        setOtpBookingId(null);
        setEnteredOtp('');
        Alert.alert('Completed', 'Blood sample collected & OTP verified!');
        loadTasks();
      }
    } catch (e: any) {
      Alert.alert('OTP Error', e.response?.data?.message || 'Invalid OTP');
    }
  };

  const openMaps = (addr: any) => {
    if (addr?.latitude && addr?.longitude) {
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${addr.latitude},${addr.longitude}`);
      return;
    }
    const q = [addr?.addressLine1, addr?.city, addr?.pincode].filter(Boolean).join(', ');
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q || 'Indore')}`);
  };

  const displayName = employee?.fullName || user?.fullName || 'Lab Employee';
  const photoUrl = getProviderPhotoUrl(employee?.photo || user?.photo);
  const isVerified = employee?.verificationStatus === 'VERIFIED';
  const isRestricted = employee && (!isVerified || !employee.isActive || employee.isSuspended);

  const newBookings = bookings.filter((b) => b.status === 'ASSIGNED' && b.employeeAcceptanceStatus !== 'ACCEPTED');
  const activeBookings = bookings.filter(
    (b) => (b.status === 'ASSIGNED' && b.employeeAcceptanceStatus === 'ACCEPTED') || ['ON_THE_WAY', 'ACCEPTED', 'IN_PROGRESS'].includes(b.status)
  );
  const completedBookings = bookings.filter((b) => ['SAMPLE_COLLECTED', 'REPORTS_PENDING', 'COMPLETED', 'PAID'].includes(b.status));

  return (
    <View style={styles.container}>
      {/* Dedicated Employee Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.avatarWrap} onPress={() => navigation.navigate('EmployeeProfile')}>
          {photoUrl ? (
            <Image source={{ uri: photoUrl }} style={styles.avatarImg} />
          ) : (
            <Ionicons name="person" size={22} color={Colors.primary} />
          )}
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>Welcome, {displayName}</Text>
          <Text style={styles.subTitle} numberOfLines={1}>
            {employee?.employeeId || 'VIT-LAB'} • {employee?.labName || 'Diagnostic Lab'}
          </Text>
          <Text style={[styles.verifText, { color: isVerified ? '#15803d' : '#b45309' }]}>
            {employee?.professionalCategory || 'Phlebotomist'} • {employee?.verificationStatus || 'PENDING'}
          </Text>
        </View>
        <TouchableOpacity style={styles.menuBtn} onPress={() => navigation.navigate('EmployeeProfileMenu')}>
          <Ionicons name="menu" size={22} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadTasks();
            }}
            colors={[Colors.primary]}
          />
        }
      >
        {isRestricted && (
          <View style={styles.warnBanner}>
            <Ionicons name="warning" size={18} color="#b45309" />
            <Text style={styles.warnText}>
              Account status: {employee?.verificationStatus}. Booking actions remain restricted until verified &amp; active.
            </Text>
          </View>
        )}

        {/* 4 KPI Cards */}
        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
            <Text style={[styles.kpiVal, { color: '#1d4ed8' }]}>{summary.todayCollections}</Text>
            <Text style={styles.kpiLbl}>Today&apos;s Collections</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: '#fffbeb', borderColor: '#fde68a' }]}>
            <Text style={[styles.kpiVal, { color: '#b45309' }]}>{summary.pendingCollections}</Text>
            <Text style={styles.kpiLbl}>Pending Collections</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: '#f0f9ff', borderColor: '#bae6fd' }]}>
            <Text style={[styles.kpiVal, { color: '#0369a1' }]}>{summary.activeBookings}</Text>
            <Text style={styles.kpiLbl}>Active Bookings</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }]}>
            <Text style={[styles.kpiVal, { color: '#15803d' }]}>{summary.completedCollections}</Text>
            <Text style={styles.kpiLbl}>Completed</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 30 }} />
        ) : (
          <>
            <Text style={styles.secTitle}>New Assigned Bookings ({newBookings.length})</Text>
            {newBookings.length === 0 ? (
              <View style={styles.emptyCard}><Text style={styles.emptySub}>No new assignments right now.</Text></View>
            ) : (
              newBookings.map((b) => (
                <View key={b._id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bookingNum}>#{b.bookingNumber}</Text>
                    <Text style={styles.badgeText}>NEW ASSIGNMENT</Text>
                  </View>
                  <Text style={styles.patientName}>Patient: {b.customerDetails?.name || 'Patient'}</Text>
                  <Text style={styles.metaText}>📞 {b.customerDetails?.phone || 'N/A'}</Text>
                  <Text style={styles.metaText}>📍 {b.serviceAddress?.addressLine1}, {b.serviceAddress?.city}</Text>
                  <Text style={styles.metaText}>🕒 {b.bookingDate} • {b.timeSlot?.startTime}</Text>
                  <TouchableOpacity onPress={() => openMaps(b.serviceAddress)} style={styles.mapsLink}>
                    <Ionicons name="navigate" size={14} color="#0284c7" />
                    <Text style={{ color: '#0284c7', fontWeight: '800', fontSize: 12 }}>Google Maps Navigation</Text>
                  </TouchableOpacity>
                  {!isRestricted && (
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fca5a5' }]} onPress={() => setRejectBookingId(b._id)}>
                        <Text style={{ color: '#dc2626', fontWeight: '800', fontSize: 12 }}>Reject</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#0284c7' }]} onPress={() => handleAccept(b._id)}>
                        <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 12 }}>Accept Booking</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ))
            )}

            <Text style={styles.secTitle}>Active Sample Collections ({activeBookings.length})</Text>
            {activeBookings.length === 0 ? (
              <View style={styles.emptyCard}><Text style={styles.emptySub}>No active collections in progress.</Text></View>
            ) : (
              activeBookings.map((b) => (
                <View key={b._id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bookingNum}>#{b.bookingNumber}</Text>
                    <Text style={styles.badgeText}>{String(b.status).replace(/_/g, ' ')}</Text>
                  </View>
                  <Text style={styles.patientName}>Patient: {b.customerDetails?.name || 'Patient'}</Text>
                  <Text style={styles.metaText}>📍 {b.serviceAddress?.addressLine1}, {b.serviceAddress?.city}</Text>
                  <TouchableOpacity onPress={() => openMaps(b.serviceAddress)} style={styles.mapsLink}>
                    <Ionicons name="navigate" size={14} color="#0284c7" />
                    <Text style={{ color: '#0284c7', fontWeight: '800', fontSize: 12 }}>Navigate via Google Maps</Text>
                  </TouchableOpacity>
                  {!isRestricted && b.status === 'ASSIGNED' && (
                    <TouchableOpacity style={styles.startBtn} onPress={() => handleStartTrip(b._id)}>
                      <Text style={styles.startBtnText}>Start Trip (On The Way)</Text>
                    </TouchableOpacity>
                  )}
                  {!isRestricted && b.status === 'ON_THE_WAY' && (
                    <TouchableOpacity style={[styles.startBtn, { backgroundColor: '#16a34a' }]} onPress={() => setOtpBookingId(b._id)}>
                      <Text style={styles.startBtnText}>Enter Patient OTP &amp; Complete</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )}

            <Text style={styles.secTitle}>Completed Collections ({completedBookings.length})</Text>
            {completedBookings.length === 0 ? (
              <View style={styles.emptyCard}><Text style={styles.emptySub}>Completed collections will appear here.</Text></View>
            ) : (
              completedBookings.map((b) => (
                <View key={b._id} style={styles.card}>
                  <Text style={styles.bookingNum}>#{b.bookingNumber} • {b.bookingDate}</Text>
                  <Text style={styles.patientName}>{b.customerDetails?.name || 'Patient'}</Text>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#15803d', marginTop: 4 }}>✓ {String(b.status).replace(/_/g, ' ')}</Text>
                </View>
              ))
            )}
          </>
        )}

        {/* Quick Navigation Footer */}
        <View style={styles.quickNav}>
          <TouchableOpacity style={styles.quickBtn} onPress={() => navigation.navigate('EmployeeProfile')}><Text style={styles.quickTxt}>My Profile</Text></TouchableOpacity>
          <TouchableOpacity style={styles.quickBtn} onPress={() => navigation.navigate('Notifications')}><Text style={styles.quickTxt}>Notifications</Text></TouchableOpacity>
          <TouchableOpacity style={styles.quickBtn} onPress={() => navigation.navigate('HelpCenter')}><Text style={styles.quickTxt}>Help &amp; Support</Text></TouchableOpacity>
          <TouchableOpacity
            style={[styles.quickBtn, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
            onPress={() => Alert.alert('Logout', 'Are you sure you want to logout?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Logout', style: 'destructive', onPress: () => logout() }])}
          >
            <Text style={[styles.quickTxt, { color: '#dc2626' }]}>Logout</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Reject Reason Modal */}
      <Modal visible={Boolean(rejectBookingId)} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Reject Assignment</Text>
            <TextInput style={styles.modalInput} placeholder="Enter reason for rejection..." value={rejectReason} onChangeText={setRejectReason} multiline />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={[styles.actionBtn, { borderWidth: 1, borderColor: '#cbd5e1' }]} onPress={() => setRejectBookingId(null)}>
                <Text style={{ fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#dc2626' }]} onPress={handleConfirmReject}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>Confirm Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* OTP Completion Modal */}
      <Modal visible={Boolean(otpBookingId)} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Complete Collection (Patient OTP)</Text>
            <TextInput style={styles.modalInput} placeholder="Enter 4-digit Patient OTP" value={enteredOtp} onChangeText={setEnteredOtp} keyboardType="number-pad" maxLength={6} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={[styles.actionBtn, { borderWidth: 1, borderColor: '#cbd5e1' }]} onPress={() => setOtpBookingId(null)}>
                <Text style={{ fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#16a34a' }]} onPress={handleCompleteOtp}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>Verify &amp; Complete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 54 : 38, paddingBottom: 14, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  avatarWrap: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#e0f2fe', borderWidth: 2, borderColor: '#0284c7', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  avatarImg: { width: 44, height: 44, borderRadius: 22 },
  title: { fontSize: 16, fontWeight: '900', color: '#0f172a' },
  subTitle: { fontSize: 12, fontWeight: '800', color: '#0284c7', marginTop: 1 },
  verifText: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  menuBtn: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center' },
  warnBanner: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fcd34d', borderRadius: 12, padding: 12, marginBottom: 14 },
  warnText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#92400e' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  kpiCard: { width: '48%', borderRadius: 12, borderWidth: 1, padding: 12 },
  kpiVal: { fontSize: 20, fontWeight: '900' },
  kpiLbl: { fontSize: 11, fontWeight: '700', color: '#475569', marginTop: 2 },
  secTitle: { fontSize: 15, fontWeight: '900', color: '#0f172a', marginTop: 10, marginBottom: 8 },
  emptyCard: { backgroundColor: '#ffffff', borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 10 },
  emptySub: { fontSize: 12, color: '#64748b' },
  card: { backgroundColor: '#ffffff', borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bookingNum: { fontSize: 12, fontWeight: '800', color: Colors.primary },
  badgeText: { fontSize: 10, fontWeight: '800', color: '#0369a1', backgroundColor: '#e0f2fe', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  patientName: { fontSize: 15, fontWeight: '800', color: '#0f172a', marginTop: 6 },
  metaText: { fontSize: 12, color: '#475569', marginTop: 3 },
  mapsLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  actionBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  startBtn: { marginTop: 10, backgroundColor: Colors.primary, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  startBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  quickNav: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  quickBtn: { width: '48%', paddingVertical: 11, borderRadius: 10, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#ffffff', alignItems: 'center' },
  quickTxt: { fontSize: 12, fontWeight: '800', color: '#0f172a' },
  modalBg: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 16 },
  modalBox: { backgroundColor: '#ffffff', borderRadius: 16, padding: 16 },
  modalTitle: { fontSize: 15, fontWeight: '900', color: '#0f172a', marginBottom: 10 },
  modalInput: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 12 },
});
