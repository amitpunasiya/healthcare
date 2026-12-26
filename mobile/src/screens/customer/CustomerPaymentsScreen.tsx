import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, EmptyState, OfflineBanner, SkeletonCard } from '../../components/ui';

export const CustomerPaymentsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bookings, setBookings] = useState<any[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings');
      if (res.data?.success && Array.isArray(res.data.bookings)) {
        setBookings(res.data.bookings);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          'Unable to load payment records. Check your connection and try again.'
      );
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
      <OfflineBanner visible={Boolean(errorMsg)} onRetry={load} />
      <View style={[styles.header, { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Payment & Transactions</Text>
          <Text style={styles.sub}>Visit receipts and pending invoices</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            colors={[Palette.primary]}
          />
        }
      >
        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>TOTAL PAID</Text>
            <Text style={[styles.summaryVal, { color: Palette.successText }]}>₹{totalPaid}</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>PENDING DUE</Text>
            <Text
              style={[
                styles.summaryVal,
                { color: totalDue > 0 ? Palette.dangerText : Palette.text },
              ]}
            >
              ₹{totalDue}
            </Text>
          </View>
        </View>

        {loading ? (
          <View style={{ gap: Spacing[3] }}>
            <SkeletonCard />
            <SkeletonCard />
          </View>
        ) : errorMsg && bookings.length === 0 ? (
          <EmptyState
            icon="cloud-offline-outline"
            title="Could not load payments"
            description={errorMsg}
            actionLabel="Try again"
            onAction={load}
          />
        ) : bookings.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title="No transactions yet"
            description="Payment is collected only after your doorstep healthcare visit is completed."
          />
        ) : (
          bookings.map((b) => {
            const isPaid = b.paymentStatus === 'PAID';
            const amount = b.pricing?.totalAmount || b.totalAmount || 0;
            return (
              <TouchableOpacity
                key={b._id}
                style={styles.txCard}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={`Open booking details for ${b.serviceId?.name || 'Healthcare Service'}`}
                onPress={() =>
                  navigation.navigate('MyBookingsTab', {
                    screen: 'BookingDetail',
                    params: { bookingId: b._id },
                  })
                }
              >
                <View style={{ flex: 1, paddingRight: Spacing[3] }}>
                  <Text style={styles.txTitle} numberOfLines={1}>
                    {b.serviceId?.name || 'Healthcare Service'}
                  </Text>
                  <Text style={styles.txSub}>
                    #{b.bookingNumber || String(b._id).slice(-6).toUpperCase()} • {b.paymentMethod || 'Post-Service'}
                  </Text>
                  <Text style={styles.txDate}>
                    {new Date(b.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: Spacing[1] }}>
                  <Text style={styles.txAmount}>₹{amount}</Text>
                  <Badge
                    label={isPaid ? 'PAID' : b.paymentStatus || 'PENDING'}
                    variant={isPaid ? 'success' : 'warning'}
                  />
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
  container: { flex: 1, backgroundColor: Palette.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  backBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  sub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  scrollContent: { padding: Spacing[4] },
  summaryRow: { flexDirection: 'row', gap: Spacing[3], marginBottom: Spacing[4] },
  summaryCard: {
    flex: 1,
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing[4],
    alignItems: 'center',
  },
  summaryLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
    letterSpacing: 0.5,
  },
  summaryVal: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    marginTop: Spacing[1],
  },
  txCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing[4],
    minHeight: TouchTarget.minHeight,
    marginBottom: Spacing[3],
    flexDirection: 'row',
    alignItems: 'center',
  },
  txTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  txSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    marginTop: 2,
  },
  txDate: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
    marginTop: 2,
  },
  txAmount: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.text,
  },
});
