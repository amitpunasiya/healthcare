import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { ProviderHeader } from '../../components/provider/ProviderHeader';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Booking } from '../../types';

export const ProviderPendingBookingsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const [pendingBookings, setPendingBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const isVerified = user?.verificationStatus === 'VERIFIED';

  const fetchPendingRequests = useCallback(async () => {
    try {
      const res = await api.get('/bookings/provider');
      if (res.data?.success) {
        const allBookings = res.data.bookings || [];
        // Filter specifically for pending / requested requests
        const filtered = allBookings.filter((b: any) => {
          return b.status === 'REQUESTED' || b.status === 'SEARCHING' || b.status === 'PENDING';
        });
        setPendingBookings(filtered);
      }
    } catch (err: any) {
      console.log('Failed to fetch pending bookings:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPendingRequests();
  }, [fetchPendingRequests]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchPendingRequests();
  };

  const handleAcceptBooking = async (bookingId: string) => {
    if (!isVerified) {
      Alert.alert(
        'Verification Required',
        'Your profile verification is pending. You can only accept patient appointments once verified by Vitlojas Compliance.'
      );
      return;
    }

    setActionLoadingId(bookingId);
    try {
      const res = await api.patch(`/bookings/${bookingId}/accept`);
      if (res.data?.success) {
        Alert.alert(
          'Appointment Accepted! 🎉',
          'You have accepted this visit request. It is now moved to your active duties.',
          [
            {
              text: 'View Details',
              onPress: () => {
                fetchPendingRequests();
                navigation.navigate('ProviderBookingDetails', { bookingId });
              },
            },
            {
              text: 'OK',
              onPress: () => fetchPendingRequests(),
            },
          ]
        );
      } else {
        throw new Error(res.data?.message || 'Failed to accept booking');
      }
    } catch (err: any) {
      Alert.alert('Action Failed', err.response?.data?.message || err.message || 'Unable to accept request.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectBooking = (bookingId: string) => {
    Alert.alert(
      'Decline Request',
      'Are you sure you want to decline this patient visit request? It will be routed to other nearby specialists.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Decline',
          style: 'destructive',
          onPress: async () => {
            setActionLoadingId(bookingId);
            try {
              const res = await api.patch(`/bookings/${bookingId}/reject`);
              if (res.data?.success) {
                Alert.alert('Declined', 'Request removed from your pending queue.');
                fetchPendingRequests();
              } else {
                throw new Error(res.data?.message || 'Failed to reject');
              }
            } catch (err: any) {
              Alert.alert('Error', err.response?.data?.message || 'Unable to decline request.');
            } finally {
              setActionLoadingId(null);
            }
          },
        },
      ]
    );
  };

  const renderPendingCard = ({ item }: { item: any }) => {
    const customerName =
      item.customerDetails?.name || item.customerId?.fullName || item.customerName || 'Patient';
    const rawPhone = item.customerDetails?.phone || item.customerId?.phone || '';
    const maskedPhone =
      rawPhone.length >= 10
        ? `${rawPhone.slice(0, 4)}***${rawPhone.slice(-3)}`
        : rawPhone || 'Contact provided on accept';

    const serviceName = item.serviceId?.name || 'Healthcare Visit';
    const categoryName = item.serviceCategoryId?.name || 'Home Visit Care';
    const visitAddress =
      item.serviceAddress?.addressLine1 ||
      item.serviceAddress?.area ||
      item.serviceAddress?.city ||
      'Address provided upon accept';

    const grossAmount = item.pricing?.totalAmount || item.totalAmount || 0;
    const platformFee = Math.round(grossAmount * 0.2);
    const netEarning = grossAmount - platformFee;
    const isActionInProgress = actionLoadingId === item._id;

    return (
      <View style={styles.card}>
        {/* Header: Request ID & Time Tag */}
        <View style={styles.cardHeader}>
          <View style={styles.idGroup}>
            <Ionicons name="time" size={16} color="#d97706" />
            <Text style={styles.bookingIdText}>
              {item.bookingNumber || `ID: ${item._id.slice(-6)}`}
            </Text>
          </View>
          <View style={styles.pendingTag}>
            <View style={styles.pendingDot} />
            <Text style={styles.pendingTagText}>Incoming Request</Text>
          </View>
        </View>

        {/* Service & Patient Details */}
        <View style={styles.cardBody}>
          <View style={styles.serviceRow}>
            <View style={styles.serviceIconBox}>
              <Ionicons name="pulse" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceTitle}>{serviceName}</Text>
              <Text style={styles.categorySub}>{categoryName}</Text>
            </View>
            <View style={styles.homeTag}>
              <Ionicons name="home-outline" size={12} color="#047857" />
              <Text style={styles.homeTagText}>Home Visit</Text>
            </View>
          </View>

          {/* Patient Row */}
          <View style={styles.metaRow}>
            <Ionicons name="person-outline" size={15} color={Colors.textMuted} />
            <Text style={styles.patientName}>{customerName}</Text>
            <Text style={styles.patientPhone}>• {maskedPhone}</Text>
          </View>

          {/* Scheduled Slot */}
          <View style={styles.scheduleRow}>
            <View style={styles.slotPill}>
              <Ionicons name="calendar-outline" size={13} color={Colors.primary} />
              <Text style={styles.slotText}>{item.bookingDate || 'Today'}</Text>
            </View>
            <View style={styles.slotPill}>
              <Ionicons name="time-outline" size={13} color={Colors.primary} />
              <Text style={styles.slotText}>
                {item.timeSlot?.startTime ? `${item.timeSlot.startTime} - ${item.timeSlot.endTime}` : 'Urgent'}
              </Text>
            </View>
          </View>

          {/* Address Line */}
          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={15} color={Colors.textMuted} />
            <Text style={styles.addressText} numberOfLines={2}>
              {visitAddress}
            </Text>
          </View>

          {/* Financial Breakdown Card */}
          <View style={styles.financialCard}>
            <View style={styles.finCol}>
              <Text style={styles.finLabel}>Patient Fee</Text>
              <Text style={styles.finGross}>₹{grossAmount}</Text>
            </View>
            <View style={styles.finDivider} />
            <View style={styles.finCol}>
              <Text style={styles.finLabel}>Platform Fee (20%)</Text>
              <Text style={styles.finFee}>-₹{platformFee}</Text>
            </View>
            <View style={styles.finDivider} />
            <View style={[styles.finCol, { alignItems: 'flex-end' }]}>
              <Text style={styles.finNetLabel}>Your Earning</Text>
              <Text style={styles.finNet}>₹{netEarning}</Text>
            </View>
          </View>
        </View>

        {/* Verification Notice if not verified */}
        {!isVerified && (
          <View style={styles.unverifiedWarning}>
            <Ionicons name="warning" size={16} color="#b45309" />
            <Text style={styles.unverifiedWarningText}>
              Your profile verification is pending. You cannot accept requests until approved.
            </Text>
          </View>
        )}

        {/* Action Buttons: Accept / Reject */}
        <View style={styles.cardActions}>
          <TouchableOpacity
            style={styles.rejectBtn}
            onPress={() => handleRejectBooking(item._id)}
            disabled={isActionInProgress}
            activeOpacity={0.8}
          >
            <Ionicons name="close" size={18} color={Colors.danger} />
            <Text style={styles.rejectBtnText}>Decline</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.acceptBtn, !isVerified && styles.acceptBtnDisabled]}
            onPress={() => handleAcceptBooking(item._id)}
            disabled={!isVerified || isActionInProgress}
            activeOpacity={0.8}
          >
            {isActionInProgress ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <>
                <Ionicons name="checkmark" size={18} color="#ffffff" />
                <Text style={styles.acceptBtnText}>Accept Request</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ProviderHeader
        title="Pending Bookings"
        subtitle="Incoming Patient Requests"
        navigation={navigation}
        showBack={true}
        currentRoute="ProviderPendingBookings"
        onRefreshTrigger={fetchPendingRequests}
      />

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Checking incoming requests...</Text>
        </View>
      ) : (
        <FlatList
          data={pendingBookings}
          keyExtractor={(item) => item._id}
          renderItem={renderPendingCard}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="checkmark-circle-outline" size={54} color={Colors.success} />
              <Text style={styles.emptyTitle}>No pending bookings.</Text>
              <Text style={styles.emptySubtitle}>
                All incoming visit requests have been responded to. Turn on "Ready to Work" to receive new nearby requests!
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  listContent: {
    padding: 16,
    paddingBottom: 40,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    marginBottom: 12,
  },
  idGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bookingIdText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textMain,
  },
  pendingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pendingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#d97706',
  },
  pendingTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400e',
  },
  cardBody: {
    gap: 10,
  },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  serviceIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  categorySub: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textMuted,
    marginTop: 1,
  },
  homeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#d1fae5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  homeTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#047857',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  patientName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  patientPhone: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  scheduleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  slotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  slotText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
  },
  addressText: {
    fontSize: 12,
    color: Colors.textMuted,
    flex: 1,
  },
  financialCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  finCol: {
    alignItems: 'flex-start',
  },
  finDivider: {
    width: 1,
    height: 24,
    backgroundColor: Colors.border,
  },
  finLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  finGross: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 2,
  },
  finFee: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.danger,
    marginTop: 2,
  },
  finNetLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#065f46',
  },
  finNet: {
    fontSize: 15,
    fontWeight: '900',
    color: '#065f46',
    marginTop: 2,
  },
  unverifiedWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fef3c7',
    padding: 10,
    borderRadius: 8,
    marginTop: 10,
  },
  unverifiedWarningText: {
    fontSize: 11,
    color: '#92400e',
    fontWeight: '600',
    flex: 1,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  rejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#fee2e2',
    paddingVertical: 12,
    borderRadius: 10,
  },
  rejectBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.danger,
  },
  acceptBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.success,
    paddingVertical: 12,
    borderRadius: 10,
    shadowColor: Colors.success,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  acceptBtnDisabled: {
    backgroundColor: '#94a3b8',
    shadowOpacity: 0,
    elevation: 0,
  },
  acceptBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
});
