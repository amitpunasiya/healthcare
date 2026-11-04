import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { ProviderHeader } from '../../components/provider/ProviderHeader';
import { SlideToComplete } from '../../components/provider/SlideToComplete';
import api from '../../api/client';

export const ProviderBookingDetailsScreen: React.FC<{ route: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const { bookingId } = route.params || {};
  const [booking, setBooking] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  // Initial Start OTP verification state (Only 1 OTP in entire lifecycle)
  const [otpModalVisible, setOtpModalVisible] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchBookingDetail = useCallback(async () => {
    if (!bookingId) return;
    try {
      const res = await api.get(`/bookings/${bookingId}`);
      if (res.data?.success) {
        setBooking(res.data.booking);
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to fetch appointment details');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    fetchBookingDetail();
  }, [fetchBookingDetail]);

  const handleCallCustomer = () => {
    const rawPhone = booking?.customerDetails?.phone || booking?.customerId?.phone;
    if (!rawPhone) {
      Alert.alert('Unavailable', 'Customer phone number is not available.');
      return;
    }
    Linking.openURL(`tel:${rawPhone}`);
  };

  const handleOpenMaps = () => {
    const lat = booking?.serviceAddress?.latitude;
    const lng = booking?.serviceAddress?.longitude;

    if (lat && lng) {
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
      return;
    }

    const addr =
      [
        booking?.serviceAddress?.houseNumber,
        booking?.serviceAddress?.flatNumber,
        booking?.serviceAddress?.buildingName,
        booking?.serviceAddress?.street,
        booking?.serviceAddress?.area,
        booking?.serviceAddress?.addressLine1,
        booking?.serviceAddress?.landmark,
        booking?.serviceAddress?.city,
        booking?.serviceAddress?.pincode,
      ]
        .filter(Boolean)
        .join(', ') ||
      booking?.serviceAddress?.addressLine1 ||
      booking?.serviceAddress?.city ||
      '';

    if (!addr) {
      Alert.alert('Unavailable', 'Address not found.');
      return;
    }
    const query = encodeURIComponent(addr);
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${query}`);
  };

  // Dedicated Accept Booking action for incoming unassigned requests
  const handleAcceptBooking = async () => {
    setActionLoading(true);
    try {
      const res = await api.patch(`/bookings/${bookingId}/accept`);
      if (res.data?.success) {
        Alert.alert('Booking Accepted! 🎉', 'You have accepted this visit. Start OTP will be provided by patient upon arrival.');
        fetchBookingDetail();
      } else {
        throw new Error(res.data?.message || 'Failed to accept booking');
      }
    } catch (err: any) {
      Alert.alert('Accept Failed', err.response?.data?.message || err.message || 'Could not accept booking');
    } finally {
      setActionLoading(false);
    }
  };

  // Dedicated Decline/Reject Booking action
  const handleRejectBooking = () => {
    Alert.alert('Decline Request', 'Are you sure you want to decline this request?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Decline',
        style: 'destructive',
        onPress: async () => {
          setActionLoading(true);
          try {
            const res = await api.patch(`/bookings/${bookingId}/reject`, { reason: 'Provider declined from details screen' });
            if (res.data?.success) {
              Alert.alert('Declined', 'Request removed from your queue.');
              navigation.goBack();
            }
          } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to decline request');
          } finally {
            setActionLoading(false);
          }
        },
      },
    ]);
  };

  // Dedicated Start OTP Verification (Commences Service: ACCEPTED -> IN_PROGRESS)
  const handleVerifyStartOtp = async () => {
    if (!otpCode.trim() || otpCode.trim().length !== 4) {
      Alert.alert('Invalid OTP', 'Please enter the 4-digit verification OTP provided by the patient.');
      return;
    }

    setActionLoading(true);
    try {
      const res = await api.patch(`/bookings/${bookingId}/start`, { otp: otpCode.trim() });
      if (res.data?.success) {
        Alert.alert(
          'Service Started',
          'Service started successfully! You can now commence patient treatment.'
        );
        setOtpModalVisible(false);
        setOtpCode('');
        fetchBookingDetail();
      } else {
        throw new Error(res.data?.message || 'OTP verification failed');
      }
    } catch (err: any) {
      Alert.alert('Verification Failed', err.response?.data?.message || err.message || 'Incorrect OTP code');
    } finally {
      setActionLoading(false);
    }
  };

  // Dedicated Slide-to-Complete Action (NO SECOND OTP: IN_PROGRESS -> PAYMENT_PENDING)
  const handleCompleteService = async () => {
    setActionLoading(true);
    try {
      const res = await api.patch(`/bookings/${bookingId}/complete`);
      if (res.data?.success) {
        Alert.alert(
          'Service Completed',
          'Service session marked as completed! Payment is now due from the patient.'
        );
        fetchBookingDetail();
      } else {
        throw new Error(res.data?.message || 'Failed to complete service');
      }
    } catch (err: any) {
      Alert.alert('Completion Error', err.response?.data?.message || err.message || 'Could not complete service');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading Appointment Details...</Text>
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={styles.container}>
        <ProviderHeader title="Appointment" showBack={true} navigation={navigation} />
        <View style={styles.notFoundBox}>
          <Ionicons name="alert-circle-outline" size={48} color={Colors.danger} />
          <Text style={styles.notFoundTitle}>Booking Not Found</Text>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.backBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const customerName = booking.customerDetails?.name || booking.customerId?.fullName || 'Patient';
  const customerPhone = booking.customerDetails?.phone || booking.customerId?.phone || '';
  const serviceName = booking.serviceId?.name || 'Healthcare Visit';
  const categoryName = booking.serviceCategoryId?.name || 'Home Care';
  const grossAmount = booking.pricing?.totalAmount || 0;
  const platformFee = booking.pricing?.platformFee ?? Math.round(grossAmount * 0.2);
  const netEarning = grossAmount - platformFee;

  const isRequested = booking.status === 'REQUESTED' || booking.status === 'SEARCHING' || booking.status === 'PENDING';
  const isAccepted = booking.status === 'ACCEPTED';
  const isInProgress = booking.status === 'IN_PROGRESS';
  const isCompleted = booking.status === 'COMPLETED' || booking.status === 'PAID';
  const isCancelled = booking.status === 'CANCELLED';

  return (
    <View style={styles.container}>
      <ProviderHeader
        title="Booking Details"
        subtitle={booking.bookingNumber || `ID: ${booking._id?.slice(-6)}`}
        navigation={navigation}
        showBack={true}
        currentRoute="ProviderBookingDetails"
        onRefreshTrigger={fetchBookingDetail}
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Status Highlight Banner */}
        <View style={styles.statusBanner}>
          <View>
            <Text style={styles.statusLabel}>Booking Status</Text>
            <Text style={styles.statusVal}>{booking.status}</Text>
          </View>
          <View style={styles.engagementBadge}>
            <Text style={styles.engagementBadgeText}>{booking.engagementType || 'ONE_TIME'}</Text>
          </View>
        </View>

        {/* Customer Information Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="person" size={18} color={Colors.primary} />
            <Text style={styles.cardTitle}>Patient Details</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Patient Name</Text>
            <Text style={styles.val}>{customerName}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Contact Phone</Text>
            <Text style={styles.val}>{customerPhone || 'Not available'}</Text>
          </View>

          {(booking.notes || booking.patientNotes) && (
            <View style={styles.notesBox}>
              <Text style={styles.notesLabel}>Patient Symptoms / Notes:</Text>
              <Text style={styles.notesVal}>{booking.notes || booking.patientNotes}</Text>
            </View>
          )}

          <View style={styles.actionBtnRow}>
            <TouchableOpacity style={styles.callBtn} onPress={handleCallCustomer} activeOpacity={0.8}>
              <Ionicons name="call" size={16} color="#ffffff" />
              <Text style={styles.callBtnText}>Call Patient</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.mapBtn} onPress={handleOpenMaps} activeOpacity={0.8}>
              <Ionicons name="navigate-outline" size={16} color={Colors.primary} />
              <Text style={styles.mapBtnText}>Navigate</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Service & Visit Details Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="medkit" size={18} color={Colors.primary} />
            <Text style={styles.cardTitle}>Service Details</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Service Name</Text>
            <Text style={styles.val}>{serviceName}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Category</Text>
            <Text style={styles.val}>{categoryName}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Scheduled Date</Text>
            <Text style={styles.val}>{booking.bookingDate}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Time Slot</Text>
            <Text style={styles.val}>
              {booking.timeSlot?.startTime} - {booking.timeSlot?.endTime}
            </Text>
          </View>

          {/* Full Structured Address Section */}
          <View style={styles.addressCardSection}>
            <Text style={styles.label}>Home Visit Address</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 4 }}>
              <Ionicons name="location" size={18} color={Colors.primary} style={{ marginTop: 2, marginRight: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.addressLineBold}>
                  {[booking.serviceAddress?.houseNumber, booking.serviceAddress?.buildingName, booking.serviceAddress?.street, booking.serviceAddress?.addressLine1]
                    .filter(Boolean)
                    .filter((v: any, i: any, a: any) => a.indexOf(v) === i)
                    .join(', ') || 'Address not specified'}
                </Text>
                {booking.serviceAddress?.landmark ? (
                  <Text style={styles.addressSubItalic}>Landmark: {booking.serviceAddress.landmark}</Text>
                ) : null}
                <Text style={styles.addressCityPin}>
                  {[booking.serviceAddress?.city, booking.serviceAddress?.state, booking.serviceAddress?.pincode].filter(Boolean).join(' - ') || 'Indore'}
                </Text>
              </View>
            </View>
            <TouchableOpacity style={styles.detailsMapBtn} onPress={handleOpenMaps} activeOpacity={0.8}>
              <Ionicons name="navigate" size={14} color="#ffffff" />
              <Text style={styles.detailsMapBtnText}>📍 View Route on Google Maps</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Pricing & Net Earnings Breakdown */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="cash" size={18} color={Colors.primary} />
            <Text style={styles.cardTitle}>Financial Breakdown</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Gross Service Amount</Text>
            <Text style={styles.val}>₹{grossAmount}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Vitlojas Platform Fee (20%)</Text>
            <Text style={[styles.val, { color: Colors.danger }]}>-₹{platformFee}</Text>
          </View>

          <View style={[styles.detailRow, styles.netRow]}>
            <Text style={styles.netLabel}>Your Net Earning</Text>
            <Text style={styles.netVal}>₹{netEarning}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Payment Method</Text>
            <Text style={styles.val}>{booking.paymentMethod || 'Online Payment'}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>Payment Status</Text>
            <Text style={[styles.val, { color: isCompleted ? Colors.success : Colors.warning }]}>
              {booking.paymentStatus || 'PENDING'}
            </Text>
          </View>
        </View>

        {/* Operational Flow Actions */}
        {isRequested && (
          <View style={styles.requestActionRow}>
            <TouchableOpacity
              style={styles.detailRejectBtn}
              onPress={handleRejectBooking}
              disabled={actionLoading}
              activeOpacity={0.8}
            >
              <Ionicons name="close-circle-outline" size={18} color="#ef4444" />
              <Text style={styles.detailRejectText}>Decline</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.detailAcceptBtn}
              onPress={handleAcceptBooking}
              disabled={actionLoading}
              activeOpacity={0.8}
            >
              {actionLoading ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                  <Text style={styles.detailAcceptText}>Accept Booking</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}

        {isAccepted && (
          <TouchableOpacity
            style={styles.startDutyBtn}
            onPress={() => {
              setOtpCode('');
              setOtpModalVisible(true);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="play-circle" size={20} color="#ffffff" />
            <Text style={styles.startDutyBtnText}>Start Service (Enter Patient OTP)</Text>
          </TouchableOpacity>
        )}

        {isInProgress && (
          <View style={{ marginHorizontal: 16 }}>
            <SlideToComplete
              onComplete={handleCompleteService}
              loading={actionLoading}
              label="Slide to Complete Service"
              completedLabel="Service Completed ✓"
            />
          </View>
        )}

        {booking.status === 'PAYMENT_PENDING' && (
          <View style={styles.paymentPendingBanner}>
            <View style={styles.paymentPendingIconBox}>
              <Ionicons name="time" size={24} color="#ea580c" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.paymentPendingTitle}>Service Completed • Payment Pending</Text>
              <Text style={styles.paymentPendingDesc}>
                Treatment session finished. Awaiting patient payment of ₹{grossAmount}.
              </Text>
            </View>
          </View>
        )}

        {isCancelled && (
          <View style={styles.cancelledBanner}>
            <View style={styles.cancelledIconBox}>
              <Ionicons name="close-circle" size={26} color="#dc2626" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.cancelledTitle}>
                {booking.cancelledByRole === 'CUSTOMER' ? 'Cancelled by Patient' : 'Booking Cancelled'}
              </Text>
              {booking.cancelledAt && (
                <Text style={styles.cancelledTime}>
                  Cancelled on: {new Date(booking.cancelledAt).toLocaleString()}
                </Text>
              )}
              {booking.cancellationReason && (
                <Text style={styles.cancelledReason}>
                  Reason: "{booking.cancellationReason}"
                </Text>
              )}
              <Text style={styles.cancelledNote}>
                This booking has been cancelled and closed. No service is required.
              </Text>
            </View>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Single Initial Start OTP Verification Modal */}
      <Modal visible={otpModalVisible} transparent animationType="slide" onRequestClose={() => setOtpModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Start Patient Care</Text>
              <TouchableOpacity onPress={() => setOtpModalVisible(false)}>
                <Ionicons name="close" size={24} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.otpInstructions}>
              Please ask the patient for the 4-digit verification OTP shown on their Vitlojas app to commence treatment.
            </Text>

            <TextInput
              style={styles.otpInput}
              value={otpCode}
              onChangeText={setOtpCode}
              placeholder="0 0 0 0"
              keyboardType="numeric"
              maxLength={4}
              textAlign="center"
              autoFocus
            />

            <TouchableOpacity
              style={styles.verifyOtpBtn}
              onPress={handleVerifyStartOtp}
              disabled={actionLoading}
              activeOpacity={0.8}
            >
              {actionLoading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.verifyOtpBtnText}>Confirm Start OTP</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: Colors.textMuted,
  },
  scrollContent: {
    padding: 16,
  },
  notFoundBox: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  notFoundTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 12,
  },
  backBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: Colors.primaryLight,
    borderRadius: 8,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  statusBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    padding: 16,
    borderRadius: 14,
    marginBottom: 16,
  },
  statusLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  statusVal: {
    fontSize: 16,
    fontWeight: '900',
    color: Colors.primaryDark,
    marginTop: 2,
  },
  engagementBadge: {
    backgroundColor: Colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  engagementBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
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
    paddingBottom: 10,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  val: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  netRow: {
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    borderRadius: 8,
    marginTop: 4,
  },
  netLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#065f46',
  },
  netVal: {
    fontSize: 16,
    fontWeight: '900',
    color: '#065f46',
  },
  actionBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  callBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.success,
    paddingVertical: 12,
    borderRadius: 10,
  },
  callBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  mapBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    paddingVertical: 12,
    borderRadius: 10,
  },
  mapBtnText: {
    color: Colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  startDutyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 16,
    borderRadius: 14,
    marginBottom: 16,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  startDutyBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  completeDutyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 16,
    borderRadius: 14,
    marginBottom: 16,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  completeDutyBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
  },
  otpInstructions: {
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 18,
    marginBottom: 20,
  },
  otpInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 2,
    borderColor: Colors.primary,
    borderRadius: 14,
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 12,
    color: Colors.textMain,
    paddingVertical: 14,
    marginBottom: 24,
  },
  verifyOtpBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  verifyOtpBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  paymentPendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff7ed',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  paymentPendingIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffedd5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentPendingTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#c2410c',
    marginBottom: 2,
  },
  paymentPendingDesc: {
    fontSize: 12,
    color: '#9a3412',
    lineHeight: 17,
  },
  notesBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  notesLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    marginBottom: 2,
  },
  notesVal: {
    fontSize: 13,
    color: Colors.textMain,
    fontWeight: '600',
  },
  addressCardSection: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  addressLineBold: {
    fontSize: 13,
    color: Colors.textMain,
    fontWeight: '700',
    lineHeight: 18,
  },
  addressSubItalic: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
    marginTop: 2,
  },
  addressCityPin: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
    marginTop: 2,
  },
  detailsMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginTop: 10,
    gap: 6,
  },
  detailsMapBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  requestActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  detailRejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#fca5a5',
    backgroundColor: '#fff1f2',
    gap: 6,
  },
  detailRejectText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ef4444',
  },
  detailAcceptBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    gap: 6,
  },
  detailAcceptText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  cancelledBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fef2f2',
    marginHorizontal: 16,
    borderWidth: 1.5,
    borderColor: '#fecaca',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  cancelledIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelledTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#991b1b',
    marginBottom: 2,
  },
  cancelledTime: {
    fontSize: 12,
    color: '#7f1d1d',
    fontWeight: '600',
    marginBottom: 3,
  },
  cancelledReason: {
    fontSize: 12,
    color: '#4b5563',
    fontStyle: 'italic',
    marginBottom: 4,
  },
  cancelledNote: {
    fontSize: 11,
    color: '#991b1b',
    fontWeight: '600',
  },
});
