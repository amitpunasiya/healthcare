import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { ProviderKpiSheetType } from './ProviderSummaryGrid';

interface ProviderKpiSheetModalProps {
  visibleType: ProviderKpiSheetType | null;
  onClose: () => void;
  todayBookingsList: any[];
  todayEarningsTotal: number;
  todayPlatformCommission: number;
  pendingRequests: any[];
  cashPayables: any[];
  totalDueAmount: number;
  acceptingId: string | null;
  rejectingId: string | null;
  onAcceptRequest: (booking: any) => void;
  onRejectRequest: (booking: any) => void;
  onOpenPayDue: () => void;
  onOpenEarnings: () => void;
  onOpenBookings: () => void;
}

const getStatusBadgeStyle = (status: string) => {
  const s = String(status || 'PENDING').toUpperCase();
  if (s === 'PAID' || s === 'VERIFIED' || s === 'COMPLETED') {
    return { bg: '#dcfce7', color: '#15803d', label: s };
  }
  if (s === 'SUBMITTED' || s === 'IN_PROGRESS' || s === 'ACCEPTED') {
    return { bg: '#e0f2fe', color: '#0369a1', label: s };
  }
  if (s === 'OVERDUE' || s === 'CANCELLED' || s === 'REJECTED') {
    return { bg: '#fee2e2', color: '#b91c1c', label: s };
  }
  return { bg: '#fef3c7', color: '#b45309', label: s === 'DUE' ? 'PENDING' : s };
};

export const ProviderKpiSheetModal: React.FC<ProviderKpiSheetModalProps> = ({
  visibleType,
  onClose,
  todayBookingsList,
  todayEarningsTotal,
  todayPlatformCommission,
  pendingRequests,
  cashPayables,
  totalDueAmount,
  acceptingId,
  rejectingId,
  onAcceptRequest,
  onRejectRequest,
  onOpenPayDue,
  onOpenEarnings,
  onOpenBookings,
}) => {
  if (!visibleType) return null;

  const metaMap: Record<
    ProviderKpiSheetType,
    { title: string; subtitle: string; bg: string; accent: string; icon: keyof typeof Ionicons.glyphMap }
  > = {
    today_bookings: {
      title: "Today's Bookings",
      subtitle: 'All bookings scheduled for today (IST)',
      bg: '#eff6ff',
      accent: '#2563eb',
      icon: 'calendar-outline',
    },
    today_earnings: {
      title: "Today's Earnings",
      subtitle: 'Completed visits, provider earnings & commission',
      bg: '#ecfdf5',
      accent: '#059669',
      icon: 'wallet-outline',
    },
    pending_bookings: {
      title: 'Pending Bookings',
      subtitle: 'Patient requests waiting for your response',
      bg: '#fff7ed',
      accent: '#ea580c',
      icon: 'time-outline',
    },
    due_payment: {
      title: 'Due Payment History',
      subtitle: 'Booking-wise platform charges & settlement statuses',
      bg: '#fef2f2',
      accent: '#dc2626',
      icon: 'alert-circle-outline',
    },
  };

  const cfg = metaMap[visibleType];
  const todayCompleted = todayBookingsList.filter(
    (b) => b.isCompleted || b.status === 'COMPLETED' || b.status === 'PAID'
  );

  return (
    <Modal visible={Boolean(visibleType)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={[styles.header, { backgroundColor: cfg.bg }]}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIconBox}>
                <Ionicons name={cfg.icon} size={20} color={cfg.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>{cfg.title}</Text>
                <Text style={styles.headerSub}>{cfg.subtitle}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 20 }}>
            {/* 1. TODAY'S BOOKINGS */}
            {visibleType === 'today_bookings' && (
              todayBookingsList.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Ionicons name="calendar-outline" size={38} color="#93c5fd" />
                  <Text style={styles.emptyTitle}>No bookings scheduled for today</Text>
                  <Text style={styles.emptySub}>
                    Stay ONLINE to receive today&apos;s nearby patient bookings.
                  </Text>
                </View>
              ) : (
                todayBookingsList.map((b) => {
                  const pill = getStatusBadgeStyle(b.status);
                  const loc =
                    b.serviceAddress?.addressLine1 ||
                    b.serviceAddress?.area ||
                    b.serviceAddress?.city ||
                    'Indore';
                  return (
                    <View key={b._id} style={styles.itemCard}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.itemTitle} numberOfLines={1}>
                          {b.serviceName || b.serviceId?.name || 'Healthcare Service'}
                        </Text>
                        <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                          <Text style={[styles.pillText, { color: pill.color }]}>{pill.label}</Text>
                        </View>
                      </View>
                      <Text style={styles.itemMeta}>
                        Patient: {b.customerName || b.customerDetails?.name || 'Patient'} • #{b.bookingNumber}
                      </Text>
                      <Text style={styles.itemSub}>
                        🕒 {b.timeSlot?.startTime || 'Scheduled Today'}  •  📍 {loc}
                      </Text>
                    </View>
                  );
                })
              )
            )}

            {/* 2. TODAY'S EARNINGS */}
            {visibleType === 'today_earnings' && (
              <>
                <View style={styles.metricsRow}>
                  <View style={[styles.metricPill, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}>
                    <Text style={styles.metricLabel}>PROVIDER</Text>
                    <Text style={[styles.metricVal, { color: '#059669' }]}>₹{Math.round(todayEarningsTotal)}</Text>
                  </View>
                  <View style={[styles.metricPill, { backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }]}>
                    <Text style={styles.metricLabel}>COMMISSION</Text>
                    <Text style={[styles.metricVal, { color: '#475569' }]}>₹{Math.round(todayPlatformCommission)}</Text>
                  </View>
                  <View style={[styles.metricPill, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
                    <Text style={styles.metricLabel}>COMPLETED</Text>
                    <Text style={[styles.metricVal, { color: '#2563eb' }]}>{todayCompleted.length}</Text>
                  </View>
                </View>

                {todayCompleted.length === 0 ? (
                  <View style={styles.emptyWrap}>
                    <Ionicons name="wallet-outline" size={38} color="#6ee7b7" />
                    <Text style={styles.emptyTitle}>No earnings recorded yet today</Text>
                    <Text style={styles.emptySub}>
                      Completed and paid visits appear here automatically.
                    </Text>
                  </View>
                ) : (
                  todayCompleted.map((b) => (
                    <View key={b._id} style={styles.itemCard}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.itemTitle} numberOfLines={1}>{b.serviceName}</Text>
                        <Text style={[styles.amountText, { color: '#059669' }]}>+₹{b.netEarning || 0}</Text>
                      </View>
                      <Text style={styles.itemMeta}>Patient: {b.customerName} • #{b.bookingNumber}</Text>
                      <View style={[styles.rowBetween, { marginTop: 4 }]}>
                        <Text style={styles.itemSub}>
                          Gross ₹{b.grossAmount || 0} • Commission ₹{b.platformFee || 0}
                        </Text>
                        <Text style={[styles.itemSub, { fontWeight: '800', color: b.paymentStatus === 'PAID' ? '#15803d' : '#b45309' }]}>
                          {b.paymentStatus || 'PENDING'}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </>
            )}

            {/* 3. PENDING BOOKINGS */}
            {visibleType === 'pending_bookings' && (
              pendingRequests.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Ionicons name="time-outline" size={38} color="#fdba74" />
                  <Text style={styles.emptyTitle}>No pending booking requests</Text>
                  <Text style={styles.emptySub}>All incoming requests have been handled.</Text>
                </View>
              ) : (
                pendingRequests.map((item) => {
                  const patientName =
                    (typeof item.customerId === 'object' && item.customerId?.fullName) ||
                    item.customerDetails?.name ||
                    'Patient';
                  const serviceTitle =
                    (typeof item.serviceId === 'object' && item.serviceId?.name) ||
                    'Healthcare Visit';
                  const addr =
                    item.serviceAddress?.addressLine1 ||
                    item.serviceAddress?.city ||
                    'Indore';
                  const estEarning =
                    item.pricing?.providerAmount ||
                    item.pricing?.providerEarning ||
                    Math.round((item.pricing?.totalAmount || 0) * 0.9);
                  const isAccepting = acceptingId === item._id;
                  const isRejecting = rejectingId === item._id;

                  return (
                    <View key={item._id} style={[styles.itemCard, { borderColor: '#fed7aa', backgroundColor: '#fffbf5' }]}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.itemTitle} numberOfLines={1}>{serviceTitle}</Text>
                        <Text style={[styles.amountText, { color: '#059669' }]}>₹{estEarning}</Text>
                      </View>
                      <Text style={styles.itemMeta}>Patient: {patientName}</Text>
                      <Text style={styles.itemSub}>
                        📍 {item.distanceKm ? `${item.distanceKm} km • ` : ''}{addr}
                      </Text>
                      <Text style={styles.itemSub}>
                        🕒 {item.bookingDate || 'Today'} • {item.timeSlot?.startTime || 'Scheduled'}
                      </Text>
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={styles.rejectBtn}
                          disabled={isAccepting || isRejecting}
                          onPress={() => onRejectRequest(item)}
                        >
                          {isRejecting ? (
                            <ActivityIndicator size="small" color="#dc2626" />
                          ) : (
                            <Text style={styles.rejectBtnText}>Reject</Text>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.acceptBtn}
                          disabled={isAccepting || isRejecting}
                          onPress={() => onAcceptRequest(item)}
                        >
                          {isAccepting ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                          ) : (
                            <Text style={styles.acceptBtnText}>Accept</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )
            )}

            {/* 4. DUE PAYMENT */}
            {visibleType === 'due_payment' && (
              <>
                <View style={[styles.dueBanner, { backgroundColor: totalDueAmount > 0 ? '#fef2f2' : '#f0fdf4', borderColor: totalDueAmount > 0 ? '#fecaca' : '#bbf7d0' }]}>
                  <View>
                    <Text style={styles.dueLabel}>OUTSTANDING PLATFORM CHARGES</Text>
                    <Text style={[styles.dueValue, { color: totalDueAmount > 0 ? '#dc2626' : '#15803d' }]}>
                      ₹{Math.round(totalDueAmount)}
                    </Text>
                  </View>
                  {totalDueAmount > 0 && (
                    <TouchableOpacity
                      style={styles.payNowBtn}
                      onPress={() => {
                        onClose();
                        onOpenPayDue();
                      }}
                    >
                      <Text style={styles.payNowText}>Pay Now</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {cashPayables.length === 0 ? (
                  <View style={styles.emptyWrap}>
                    <Ionicons name="checkmark-circle-outline" size={38} color="#86efac" />
                    <Text style={styles.emptyTitle}>No pending platform charges</Text>
                    <Text style={styles.emptySub}>Your settlement account is completely up to date.</Text>
                  </View>
                ) : (
                  cashPayables.map((item) => {
                    const pill = getStatusBadgeStyle(item.platformSettlementStatus);
                    const dueDateStr = item.paymentDeadline
                      ? new Date(item.paymentDeadline).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—';
                    return (
                      <View key={item._id} style={styles.itemCard}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.itemTitle} numberOfLines={1}>
                            {item.bookingId?.serviceId?.name || 'Cash Visit'} • #{item.bookingId?.bookingNumber || item.settlementId}
                          </Text>
                          <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                            <Text style={[styles.pillText, { color: pill.color }]}>{pill.label}</Text>
                          </View>
                        </View>
                        <Text style={styles.itemMeta}>
                          Platform Charge: ₹{item.platformPayableAmount || item.platformFee || 0}
                        </Text>
                        <Text style={styles.itemSub}>Due Date: {dueDateStr}</Text>
                      </View>
                    );
                  })
                )}
              </>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            <TouchableOpacity style={styles.footerCloseBtn} onPress={onClose}>
              <Text style={styles.footerCloseText}>Close</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.footerPrimaryBtn}
              onPress={() => {
                onClose();
                if (visibleType === 'today_earnings' || visibleType === 'due_payment') {
                  onOpenEarnings();
                } else {
                  onOpenBookings();
                }
              }}
            >
              <Text style={styles.footerPrimaryText}>
                {visibleType === 'today_earnings' || visibleType === 'due_payment'
                  ? 'Full Earnings Ledger →'
                  : 'All Bookings →'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '84%',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11,
    color: '#475569',
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  body: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 16,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1e293b',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
  },
  itemCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    flex: 1,
  },
  itemMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 4,
  },
  itemSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 3,
  },
  amountText: {
    fontSize: 15,
    fontWeight: '900',
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  metricPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748b',
  },
  metricVal: {
    fontSize: 15,
    fontWeight: '900',
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  rejectBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    alignItems: 'center',
  },
  rejectBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#dc2626',
  },
  acceptBtn: {
    flex: 1.4,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#16a34a',
    alignItems: 'center',
  },
  acceptBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  dueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  dueLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
  },
  dueValue: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: 2,
  },
  payNowBtn: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  payNowText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 12,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    backgroundColor: '#f8fafc',
  },
  footerCloseBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  footerCloseText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  footerPrimaryBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  footerPrimaryText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
});
