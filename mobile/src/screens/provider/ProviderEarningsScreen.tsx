import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  RefreshControl,
  TextInput,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { ProviderHeader } from '../../components/provider/ProviderHeader';
import api from '../../api/client';

type DateFilterRange = 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month' | 'this_year' | 'custom';

export const ProviderEarningsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [monthlyData, setMonthlyData] = useState<any>(null);

  // Active Filters
  const [activeRange, setActiveRange] = useState<DateFilterRange>('this_month');
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(null);
  const [specificDate, setSpecificDate] = useState<string>('');
  const [isSearchingSpecificDate, setIsSearchingSpecificDate] = useState(false);

  const fetchEarningsData = useCallback(async () => {
    try {
      let queryUrl = `/bookings/provider/analytics?range=${activeRange}`;
      if (isSearchingSpecificDate && specificDate.trim()) {
        queryUrl = `/bookings/provider/analytics?date=${specificDate.trim()}`;
      }

      const [analyticsRes, monthRes] = await Promise.all([
        api.get(queryUrl),
        api.get('/provider/earnings/monthly').catch(() => null),
      ]);

      if (analyticsRes.data?.success) {
        setAnalyticsData(analyticsRes.data);
      }
      if (monthRes?.data?.success) {
        setMonthlyData(monthRes.data);
      }
    } catch (err: any) {
      console.log('Failed to fetch provider analytics:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeRange, isSearchingSpecificDate, specificDate]);

  useEffect(() => {
    fetchEarningsData();
  }, [fetchEarningsData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchEarningsData();
  };

  const handleRangeChange = (range: DateFilterRange) => {
    setIsSearchingSpecificDate(false);
    setSelectedMonthIndex(null);
    setActiveRange(range);
  };

  const handleMonthSelect = (index: number) => {
    setSelectedMonthIndex(index);
    setIsSearchingSpecificDate(false);
  };

  const handleSearchDate = () => {
    if (!specificDate.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(specificDate.trim())) {
      Alert.alert('Invalid Format', 'Please enter date in YYYY-MM-DD format (e.g. 2026-10-06).');
      return;
    }
    setIsSearchingSpecificDate(true);
    setSelectedMonthIndex(null);
  };

  const clearSpecificDate = () => {
    setSpecificDate('');
    setIsSearchingSpecificDate(false);
  };

  const dateFilterTabs: { key: DateFilterRange; label: string }[] = [
    { key: 'today', label: 'Today' },
    { key: 'yesterday', label: 'Yesterday' },
    { key: 'this_week', label: 'This Week' },
    { key: 'this_month', label: 'This Month' },
    { key: 'last_month', label: 'Last Month' },
    { key: 'this_year', label: 'Yearly' },
  ];

  const months = monthlyData?.months || [];
  const selectedMonthInfo = selectedMonthIndex !== null ? months[selectedMonthIndex] : null;

  // Filtered History list
  const historyList = analyticsData?.filteredBookingsDetails || [];

  return (
    <View style={styles.container}>
      <ProviderHeader
        title="Earnings Dashboard"
        subtitle="Revenue, Platform Fees & History"
        navigation={navigation}
        showBack={true}
        currentRoute="ProviderEarnings"
        onRefreshTrigger={fetchEarningsData}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
      >
        {/* Top Summary Cards (Requirement 4) */}
        <View style={styles.kpiGrid}>
          {/* Net Earnings Card */}
          <View style={[styles.kpiCard, styles.kpiCardNet]}>
            <View style={styles.kpiIconWrapper}>
              <Ionicons name="cash" size={20} color="#059669" />
            </View>
            <Text style={styles.kpiLabel}>Net Earnings (80%)</Text>
            <Text style={styles.kpiValueNet}>₹{analyticsData?.totalEarnings ?? 0}</Text>
            <Text style={styles.kpiSub}>After platform commission</Text>
          </View>

          {/* Gross Total Card */}
          <View style={styles.kpiCard}>
            <View style={styles.kpiIconWrapper}>
              <Ionicons name="pie-chart" size={20} color={Colors.primary} />
            </View>
            <Text style={styles.kpiLabel}>Gross Service Value</Text>
            <Text style={styles.kpiValue}>₹{analyticsData?.rangeTotalGross ?? analyticsData?.totalEarnings ?? 0}</Text>
            <Text style={styles.kpiSub}>Customer billed amount</Text>
          </View>

          {/* Completed Bookings */}
          <View style={styles.kpiCard}>
            <View style={styles.kpiIconWrapper}>
              <Ionicons name="checkmark-done-circle" size={20} color="#4338ca" />
            </View>
            <Text style={styles.kpiLabel}>Completed Bookings</Text>
            <Text style={styles.kpiValue}>{analyticsData?.completedBookingsCount ?? 0}</Text>
            <Text style={styles.kpiSub}>Eligible settled jobs</Text>
          </View>

          {/* Pending Platform Due / Cash Collected */}
          <View style={styles.kpiCard}>
            <View style={styles.kpiIconWrapper}>
              <Ionicons name="hourglass" size={20} color="#d97706" />
            </View>
            <Text style={styles.kpiLabel}>Platform Fee (20%)</Text>
            <Text style={[styles.kpiValue, { color: '#d97706' }]}>
              ₹{analyticsData?.rangeTotalPlatformFee ?? 0}
            </Text>
            <Text style={styles.kpiSub}>Vitlojas operational share</Text>
          </View>
        </View>

        {/* Section 5: Date Filter Pills */}
        <View style={styles.filterSection}>
          <Text style={styles.filterSectionTitle}>Filter By Period</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPills}>
            {dateFilterTabs.map((tab) => {
              const isSelected = !isSearchingSpecificDate && selectedMonthIndex === null && activeRange === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.periodPill, isSelected && styles.periodPillActive]}
                  onPress={() => handleRangeChange(tab.key)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.periodPillText, isSelected && styles.periodPillTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Section 5: Month-by-Month Filter */}
        <View style={styles.monthSection}>
          <Text style={styles.filterSectionTitle}>Select Month (2026)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.monthPills}>
            {months.map((m: any, idx: number) => {
              const isSelected = selectedMonthIndex === idx;
              return (
                <TouchableOpacity
                  key={m.monthNumber}
                  style={[styles.monthPill, isSelected && styles.monthPillActive]}
                  onPress={() => handleMonthSelect(idx)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.monthPillText, isSelected && styles.monthPillTextActive]}>
                    {m.monthName.slice(0, 3)}
                  </Text>
                  {m.totalBookings > 0 && <View style={styles.monthDot} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Selected Month Summary Card */}
          {selectedMonthInfo ? (
            <View style={styles.monthDetailCard}>
              <View style={styles.monthDetailHeader}>
                <Ionicons name="calendar" size={18} color={Colors.primary} />
                <Text style={styles.monthDetailTitle}>
                  {selectedMonthInfo.monthName} {selectedMonthInfo.year}
                </Text>
              </View>
              <View style={styles.monthDetailGrid}>
                <View style={styles.monthStatItem}>
                  <Text style={styles.monthStatLabel}>Total Bookings</Text>
                  <Text style={styles.monthStatVal}>{selectedMonthInfo.totalBookings}</Text>
                </View>
                <View style={styles.monthStatItem}>
                  <Text style={styles.monthStatLabel}>Service Amount</Text>
                  <Text style={styles.monthStatVal}>₹{selectedMonthInfo.totalServiceAmount}</Text>
                </View>
                <View style={styles.monthStatItem}>
                  <Text style={styles.monthStatLabel}>Platform Fee (20%)</Text>
                  <Text style={[styles.monthStatVal, { color: Colors.danger }]}>
                    ₹{selectedMonthInfo.platformFee}
                  </Text>
                </View>
                <View style={[styles.monthStatItem, styles.netMonthStat]}>
                  <Text style={styles.netMonthLabel}>Net Earnings</Text>
                  <Text style={styles.netMonthVal}>₹{selectedMonthInfo.netEarnings}</Text>
                </View>
              </View>
            </View>
          ) : null}
        </View>

        {/* Section 5: Specific Date Search Box */}
        <View style={styles.dateSearchBox}>
          <Text style={styles.filterSectionTitle}>Search by Specific Date</Text>
          <View style={styles.dateInputRow}>
            <TextInput
              style={styles.dateInput}
              placeholder="YYYY-MM-DD (e.g. 2026-10-06)"
              value={specificDate}
              onChangeText={setSpecificDate}
              placeholderTextColor={Colors.textLight}
            />
            <TouchableOpacity style={styles.searchDateBtn} onPress={handleSearchDate} activeOpacity={0.8}>
              <Ionicons name="search" size={16} color="#ffffff" />
              <Text style={styles.searchDateBtnText}>Filter Date</Text>
            </TouchableOpacity>
            {isSearchingSpecificDate ? (
              <TouchableOpacity style={styles.clearDateBtn} onPress={clearSpecificDate}>
                <Ionicons name="close" size={16} color={Colors.danger} />
              </TouchableOpacity>
            ) : null}
          </View>
          {isSearchingSpecificDate && (
            <View style={styles.specificResultNotice}>
              <Ionicons name="information-circle-outline" size={16} color={Colors.primary} />
              <Text style={styles.specificResultText}>
                Showing results for {specificDate}: {analyticsData?.rangeTotalBookings || 0} Bookings | Net: ₹
                {analyticsData?.rangeTotalEarnings || 0}
              </Text>
            </View>
          )}
        </View>

        {/* Section 6: Detailed Earnings History List */}
        <View style={styles.historySection}>
          <View style={styles.historySectionHeader}>
            <Ionicons name="receipt-outline" size={20} color={Colors.primary} />
            <Text style={styles.historySectionTitle}>Earnings History & Records</Text>
            <Text style={styles.historyCountBadge}>{historyList.length} Records</Text>
          </View>

          {loading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="small" color={Colors.primary} />
            </View>
          ) : historyList.length === 0 ? (
            <View style={styles.emptyHistoryBox}>
              <Ionicons name="folder-open-outline" size={40} color={Colors.textLight} />
              <Text style={styles.emptyHistoryTitle}>No earnings available for this date/period.</Text>
              <Text style={styles.emptyHistorySub}>Completed & settled bookings will appear here.</Text>
            </View>
          ) : (
            historyList.map((item: any) => {
              const isEligible = item.status === 'COMPLETED' || item.status === 'PAID';
              return (
                <View key={item._id} style={styles.historyCard}>
                  {/* Row 1: Date & Status */}
                  <View style={styles.historyRow1}>
                    <View style={styles.historyDateGroup}>
                      <Ionicons name="calendar-outline" size={14} color={Colors.textMuted} />
                      <Text style={styles.historyDate}>{item.bookingDate}</Text>
                    </View>
                    <View
                      style={[
                        styles.historyStatusBadge,
                        isEligible ? styles.historyStatusPaid : styles.historyStatusPending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.historyStatusText,
                          { color: isEligible ? '#065f46' : '#92400e' },
                        ]}
                      >
                        {item.status}
                      </Text>
                    </View>
                  </View>

                  {/* Row 2: Service & Customer */}
                  <View style={styles.historyRow2}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.historyServiceName}>{item.serviceName}</Text>
                      <Text style={styles.historyCustomer}>
                        Patient: {item.customerName} ({item.customerPhone})
                      </Text>
                      <Text style={styles.historyBookingId}>ID: {item.bookingNumber}</Text>
                    </View>
                  </View>

                  {/* Row 3: Financial Details */}
                  <View style={styles.historyFinancials}>
                    <View style={styles.financialCol}>
                      <Text style={styles.finLabel}>Gross Amount</Text>
                      <Text style={styles.finVal}>₹{item.grossAmount}</Text>
                    </View>
                    <View style={styles.financialCol}>
                      <Text style={styles.finLabel}>Platform Fee (20%)</Text>
                      <Text style={[styles.finVal, { color: Colors.danger }]}>-₹{item.platformFee}</Text>
                    </View>
                    <View style={[styles.financialCol, styles.netFinCol]}>
                      <Text style={styles.netFinLabel}>Net Earned</Text>
                      <Text style={styles.netFinVal}>₹{item.netEarning}</Text>
                    </View>
                  </View>

                  {/* Row 4: View Booking Button */}
                  <TouchableOpacity
                    style={styles.viewBookingLink}
                    onPress={() => navigation.navigate('ProviderBookingDetails', { bookingId: item._id })}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.viewBookingLinkText}>View Booking</Text>
                    <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </View>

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
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  kpiCardNet: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  kpiIconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '900',
    color: Colors.textMain,
    marginVertical: 4,
  },
  kpiValueNet: {
    fontSize: 22,
    fontWeight: '900',
    color: '#065f46',
    marginVertical: 4,
  },
  kpiSub: {
    fontSize: 10,
    fontWeight: '500',
    color: Colors.textLight,
  },
  filterSection: {
    marginBottom: 16,
  },
  filterSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 8,
  },
  filterPills: {
    gap: 8,
    paddingBottom: 4,
  },
  periodPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  periodPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  periodPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  periodPillTextActive: {
    color: '#ffffff',
  },
  monthSection: {
    marginBottom: 16,
  },
  monthPills: {
    gap: 8,
    paddingBottom: 8,
  },
  monthPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    minWidth: 46,
    position: 'relative',
  },
  monthPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  monthPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  monthPillTextActive: {
    color: '#ffffff',
  },
  monthDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.success,
    position: 'absolute',
    top: 4,
    right: 4,
  },
  monthDetailCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 8,
  },
  monthDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  monthDetailTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
  },
  monthDetailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  monthStatItem: {
    width: '48%',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 8,
  },
  monthStatLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  monthStatVal: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 2,
  },
  netMonthStat: {
    backgroundColor: '#f0fdf4',
  },
  netMonthLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#065f46',
  },
  netMonthVal: {
    fontSize: 15,
    fontWeight: '900',
    color: '#065f46',
    marginTop: 2,
  },
  dateSearchBox: {
    backgroundColor: Colors.surface,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 20,
  },
  dateInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateInput: {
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
  searchDateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  searchDateBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  clearDateBtn: {
    padding: 8,
    backgroundColor: '#fee2e2',
    borderRadius: 8,
  },
  specificResultNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: Colors.primaryLight,
    padding: 8,
    borderRadius: 8,
  },
  specificResultText: {
    fontSize: 11,
    color: Colors.primaryDark,
    fontWeight: '600',
    flex: 1,
  },
  historySection: {
    marginBottom: 20,
  },
  historySectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  historySectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
    flex: 1,
  },
  historyCountBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  centered: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  emptyHistoryBox: {
    alignItems: 'center',
    paddingVertical: 40,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyHistoryTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 10,
  },
  emptyHistorySub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  historyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  historyRow1: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  historyDateGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  historyDate: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
  },
  historyStatusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  historyStatusPaid: {
    backgroundColor: '#d1fae5',
  },
  historyStatusPending: {
    backgroundColor: '#fef3c7',
  },
  historyStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  historyRow2: {
    marginVertical: 8,
  },
  historyServiceName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
  },
  historyCustomer: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  historyBookingId: {
    fontSize: 10,
    color: Colors.textLight,
    marginTop: 1,
  },
  historyFinancials: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 10,
    marginVertical: 4,
  },
  financialCol: {
    alignItems: 'center',
  },
  finLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  finVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
    marginTop: 2,
  },
  netFinCol: {
    alignItems: 'flex-end',
  },
  netFinLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#065f46',
  },
  netFinVal: {
    fontSize: 14,
    fontWeight: '900',
    color: '#065f46',
    marginTop: 2,
  },
  viewBookingLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 8,
    paddingTop: 4,
  },
  viewBookingLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
});
