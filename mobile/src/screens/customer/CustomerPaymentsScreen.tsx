import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { Colors } from '../../theme/colors';
import api from '../../api/client';

export const CustomerPaymentsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bookings, setBookings] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/bookings');
      if (res.data?.success && Array.isArray(res.data.bookings)) {
        setBookings(res.data.bookings);
      }
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const totalPaid = bookings
    .filter((b) => b.paymentStatus === 'PAID')
    .reduce((sum, b) => sum + (b.pricing?.totalAmount || b.totalAmount || 0), 0);
  const totalDue = bookings
    .filter((b) => b.status === 'PAYMENT_PENDING' || (b.status === 'COMPLETED' && b.paymentStatus !== 'PAID'))
    .reduce((sum, b) => sum + (b.pricing?.totalAmount || b.totalAmount || 0), 0);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <View>
          <Text style={styles.title}>Payment & Transactions</Text>
          <Text style={styles.sub}>Your Vitlojas receipts & pending visit invoices</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[Colors.primary]} />}
      >
        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>TOTAL PAID</Text>
            <Text style={[styles.summaryVal, { color: '#059669' }]}>₹{totalPaid}</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>PENDING DUE</Text>
            <Text style={[styles.summaryVal, { color: totalDue > 0 ? '#dc2626' : '#0f172a' }]}>₹{totalDue}</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color={Colors.primary} style={{ marginTop: 32 }} />
        ) : bookings.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="receipt-outline" size={38} color="#cbd5e1" />
            <Text style={styles.emptyTitle}>No transactions yet</Text>
            <Text style={styles.emptyDesc}>
              At Vitlojas, payment is only due after your doorstep healthcare visit is completed.
            </Text>
          </View>
        ) : (
          bookings.map((b) => {
            const isPaid = b.paymentStatus === 'PAID';
            const amount = b.pricing?.totalAmount || b.totalAmount || 0;
            return (
              <TouchableOpacity
                key={b._id}
                style={styles.txCard}
                activeOpacity={0.75}
                onPress={() => navigation.navigate('MyBookingsTab', { screen: 'BookingDetail', params: { bookingId: b._id } })}
              >
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.txTitle} numberOfLines={1}>
                    {b.serviceId?.name || 'Healthcare Service'}
                  </Text>
                  <Text style={styles.txSub}>
                    #{b.bookingNumber || String(b._id).slice(-6).toUpperCase()} • {b.paymentMethod || 'Post-Service'}
                  </Text>
                  <Text style={styles.txDate}>
                    {new Date(b.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.txAmount}>₹{amount}</Text>
                  <View style={[styles.statusPill, { backgroundColor: isPaid ? '#dcfce7' : '#fef3c7' }]}>
                    <Text style={[styles.statusPillText, { color: isPaid ? '#15803d' : '#b45309' }]}>
                      {isPaid ? 'PAID' : b.paymentStatus || 'PENDING'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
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
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  sub: { fontSize: 12, color: '#64748b', marginTop: 1 },
  scrollContent: { padding: 16, paddingBottom: 40 },
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  summaryCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    alignItems: 'center',
  },
  summaryLabel: { fontSize: 10, fontWeight: '800', color: '#64748b' },
  summaryVal: { fontSize: 22, fontWeight: '900', marginTop: 4 },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a', marginTop: 10 },
  emptyDesc: { fontSize: 13, color: '#64748b', textAlign: 'center', marginTop: 4, lineHeight: 18 },
  txCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  txTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  txSub: { fontSize: 12, color: '#475569', marginTop: 2 },
  txDate: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  txAmount: { fontSize: 16, fontWeight: '900', color: '#0f172a' },
  statusPill: { paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 999, marginTop: 4 },
  statusPillText: { fontSize: 10, fontWeight: '800' },
});
