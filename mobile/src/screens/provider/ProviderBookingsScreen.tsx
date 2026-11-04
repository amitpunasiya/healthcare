import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { ProviderHeader } from '../../components/provider/ProviderHeader';
import api from '../../api/client';
import { Booking, BookingStatus } from '../../types';

type FilterTab = 'ALL' | 'PENDING' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export const ProviderBookingsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchBookings = useCallback(async () => {
    try {
      const res = await api.get('/bookings/provider');
      if (res.data?.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      console.log('Failed to fetch provider bookings:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchBookings();
  };

  const getFilteredBookings = () => {
    return bookings.filter((b: any) => {
      // 1. Tab filter
      if (activeTab === 'PENDING') {
        const isPending =
          b.status === 'REQUESTED' || b.status === 'SEARCHING' || b.status === 'PENDING';
        if (!isPending) return false;
      } else if (activeTab === 'ACCEPTED') {
        if (b.status !== 'ACCEPTED') return false;
      } else if (activeTab === 'IN_PROGRESS') {
        if (b.status !== 'IN_PROGRESS') return false;
      } else if (activeTab === 'COMPLETED') {
        const isCompleted = b.status === 'COMPLETED' || b.status === 'PAID';
        if (!isCompleted) return false;
      } else if (activeTab === 'CANCELLED') {
        const isCancelled =
          b.status === 'CANCELLED' || b.status === 'REJECTED' || b.status === 'NO_SHOW';
        if (!isCancelled) return false;
      }

      // 2. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const num = (b.bookingNumber || '').toLowerCase();
        const custName = (
          b.customerDetails?.name ||
          b.customerId?.fullName ||
          b.customerName ||
          ''
        ).toLowerCase();
        const srvName = (b.serviceId?.name || '').toLowerCase();
        return num.includes(q) || custName.includes(q) || srvName.includes(q);
      }

      return true;
    });
  };

  const filteredBookings = getFilteredBookings();

  const renderStatusBadge = (status: BookingStatus | string) => {
    let bg = '#f1f5f9';
    let text = Colors.textMuted;
    let label = status;

    switch (status) {
      case 'ACCEPTED':
        bg = '#dbeafe';
        text = '#1d4ed8';
        label = 'Accepted';
        break;
      case 'IN_PROGRESS':
        bg = '#e0e7ff';
        text = '#4338ca';
        label = 'In Progress';
        break;
      case 'COMPLETED':
      case 'PAID':
        bg = '#d1fae5';
        text = '#047857';
        label = 'Completed';
        break;
      case 'REQUESTED':
      case 'SEARCHING':
      case 'PENDING':
        bg = '#fef3c7';
        text = '#b45309';
        label = 'Pending Request';
        break;
      case 'CANCELLED':
        bg = '#fee2e2';
        text = '#b91c1c';
        label = 'Cancelled by Patient';
        break;
      case 'REJECTED':
        bg = '#fee2e2';
        text = '#b91c1c';
        label = 'Declined';
        break;
    }

    return (
      <View style={[styles.statusBadge, { backgroundColor: bg }]}>
        <Text style={[styles.statusBadgeText, { color: text }]}>{label}</Text>
      </View>
    );
  };

  const renderBookingCard = ({ item }: { item: any }) => {
    const customerName =
      item.customerDetails?.name || item.customerId?.fullName || item.customerName || 'Customer';
    const rawPhone = item.customerDetails?.phone || item.customerId?.phone || '';
    const maskedPhone =
      rawPhone.length >= 10
        ? `${rawPhone.slice(0, 4)}***${rawPhone.slice(-3)}`
        : rawPhone || 'Phone unavailable';

    const serviceName = item.serviceId?.name || 'Healthcare Visit';
    const categoryName = item.serviceCategoryId?.name || 'Home Visit Care';
    const bookingAddress =
      item.serviceAddress?.addressLine1 ||
      item.serviceAddress?.area ||
      item.address?.city ||
      item.serviceAddress?.city ||
      'Address provided in details';

    const grossAmount = item.pricing?.totalAmount || item.totalAmount || 0;
    const platformFee = item.platformFee ?? Math.round(grossAmount * 0.2);
    const netEarning = item.netEarning ?? (grossAmount - platformFee);
    const isCompleted = item.status === 'COMPLETED' || item.status === 'PAID';

    return (
      <View style={styles.bookingCard}>
        {/* Top Header: Booking Number & Status Badge */}
        <View style={styles.cardHeader}>
          <View style={styles.cardIdGroup}>
            <Ionicons name="receipt-outline" size={16} color={Colors.primary} />
            <Text style={styles.bookingNumber}>{item.bookingNumber || `ID: ${item._id.slice(-6)}`}</Text>
          </View>
          {renderStatusBadge(item.status)}
        </View>

        {/* Customer & Service Info */}
        <View style={styles.cardBody}>
          <View style={styles.serviceRow}>
            <View style={styles.serviceIconBox}>
              <Ionicons name="pulse" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceTitle}>{serviceName}</Text>
              <Text style={styles.categorySub}>{categoryName}</Text>
            </View>
            <View style={styles.homeVisitTag}>
              <Ionicons name="home-outline" size={12} color="#047857" />
              <Text style={styles.homeVisitText}>Home Visit</Text>
            </View>
          </View>

          {/* Customer row */}
          <View style={styles.customerRow}>
            <Ionicons name="person-outline" size={15} color={Colors.textMuted} />
            <Text style={styles.customerName}>{customerName}</Text>
            <Text style={styles.maskedPhone}>• {maskedPhone}</Text>
          </View>

          {/* Schedule Date & Time */}
          <View style={styles.scheduleRow}>
            <View style={styles.metaItem}>
              <Ionicons name="calendar-outline" size={14} color={Colors.primary} />
              <Text style={styles.metaText}>{item.bookingDate || 'Today'}</Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={14} color={Colors.primary} />
              <Text style={styles.metaText}>
                {item.timeSlot?.startTime ? `${item.timeSlot.startTime} - ${item.timeSlot.endTime}` : 'Scheduled'}
              </Text>
            </View>
          </View>

          {/* Address Line */}
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={14} color={Colors.textMuted} />
            <Text style={styles.addressText} numberOfLines={1}>
              {bookingAddress}
            </Text>
          </View>

          {/* Completed Breakdown Card */}
          {isCompleted ? (
            <View style={styles.completedEarningsBox}>
              <View style={styles.earningSplitRow}>
                <Text style={styles.splitLabel}>Service Amount:</Text>
                <Text style={styles.splitValue}>₹{grossAmount}</Text>
              </View>
              <View style={styles.earningSplitRow}>
                <Text style={styles.splitLabel}>Platform Fee (20%):</Text>
                <Text style={[styles.splitValue, { color: Colors.danger }]}>-₹{platformFee}</Text>
              </View>
              <View style={[styles.earningSplitRow, styles.netHighlightRow]}>
                <Text style={styles.netHighlightLabel}>Your Net Earning:</Text>
                <Text style={styles.netHighlightValue}>₹{netEarning}</Text>
              </View>
              <View style={styles.paymentStatusBadge}>
                <Ionicons name="checkmark-done" size={13} color="#047857" />
                <Text style={styles.paymentStatusText}>
                  Payment: {item.paymentStatus || 'PAID'} ({item.paymentMethod || 'Online'})
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.amountBar}>
              <Text style={styles.amountLabel}>Booking Fee:</Text>
              <Text style={styles.amountValue}>₹{grossAmount}</Text>
            </View>
          )}

          {item.status === 'CANCELLED' && (
            <View style={{ backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', borderRadius: 8, padding: 8, marginTop: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#b91c1c' }}>
                Cancelled by Patient
                {item.cancelledAt ? ` • ${new Date(item.cancelledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
              </Text>
              {item.cancellationReason && (
                <Text style={{ fontSize: 11, color: '#4b5563', fontStyle: 'italic', marginTop: 2 }}>
                  Reason: "{item.cancellationReason}"
                </Text>
              )}
            </View>
          )}
        </View>

        {/* Footer Actions */}
        <View style={styles.cardFooter}>
          <TouchableOpacity
            style={styles.viewDetailsBtn}
            onPress={() => navigation.navigate('ProviderBookingDetails', { bookingId: item._id })}
            activeOpacity={0.8}
          >
            <Text style={styles.viewDetailsBtnText}>View Details</Text>
            <Ionicons name="arrow-forward" size={14} color={Colors.primary} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const tabs: { key: FilterTab; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING', label: 'Pending' },
    { key: 'ACCEPTED', label: 'Accepted' },
    { key: 'IN_PROGRESS', label: 'In Progress' },
    { key: 'COMPLETED', label: 'Completed' },
    { key: 'CANCELLED', label: 'Cancelled' },
  ];

  return (
    <View style={styles.container}>
      <ProviderHeader
        title="My Bookings"
        subtitle="Manage All Patient Appointments"
        navigation={navigation}
        showBack={true}
        currentRoute="ProviderBookings"
        onRefreshTrigger={fetchBookings}
      />

      {/* Search Input Bar */}
      <View style={styles.searchContainer}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by customer, booking ID, service..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholderTextColor={Colors.textLight}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Filter Horizontal Tab Bar */}
      <View style={styles.tabBarWrapper}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={tabs}
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.tabBar}
          renderItem={({ item }) => {
            const isSelected = activeTab === item.key;
            return (
              <TouchableOpacity
                style={[styles.tabBtn, isSelected && styles.tabBtnActive]}
                onPress={() => setActiveTab(item.key)}
                activeOpacity={0.7}
              >
                <Text style={[styles.tabBtnText, isSelected && styles.tabBtnTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {/* Bookings List */}
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Fetching Bookings...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredBookings}
          keyExtractor={(item) => item._id}
          renderItem={renderBookingCard}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="calendar-outline" size={48} color={Colors.textLight} />
              <Text style={styles.emptyTitle}>No Bookings Found</Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery
                  ? 'No matching results for your query.'
                  : activeTab === 'ALL'
                  ? 'You do not have any appointments yet.'
                  : `No bookings currently in "${activeTab}" status.`}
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
  searchContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    backgroundColor: Colors.surface,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.textMain,
  },
  tabBarWrapper: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingBottom: 10,
  },
  tabBar: {
    paddingHorizontal: 16,
    gap: 8,
  },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  tabBtnActive: {
    backgroundColor: Colors.primary,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  tabBtnTextActive: {
    color: '#ffffff',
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
  listContent: {
    padding: 16,
    paddingBottom: 40,
  },
  bookingCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  cardIdGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bookingNumber: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textMain,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  cardBody: {
    gap: 8,
  },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  serviceIconBox: {
    width: 38,
    height: 38,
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
  },
  homeVisitTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#d1fae5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  homeVisitText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#047857',
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  customerName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  maskedPhone: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 4,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMain,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  addressText: {
    fontSize: 12,
    color: Colors.textMuted,
    flex: 1,
  },
  amountBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  amountLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  amountValue: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primary,
  },
  completedEarningsBox: {
    backgroundColor: '#f0fdf4',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    marginTop: 6,
    gap: 4,
  },
  earningSplitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  splitLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  splitValue: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
  },
  netHighlightRow: {
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#dcfce7',
    marginTop: 2,
  },
  netHighlightLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#065f46',
  },
  netHighlightValue: {
    fontSize: 14,
    fontWeight: '900',
    color: '#065f46',
  },
  paymentStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  paymentStatusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#047857',
  },
  cardFooter: {
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    alignItems: 'flex-end',
  },
  viewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: Colors.primaryLight,
  },
  viewDetailsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
  },
});
