import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
  Image,
  TextInput,
  Linking,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Colors } from '../../theme/colors';
import api from '../../api/client';
import { Booking } from '../../types';
import { Ionicons } from '@expo/vector-icons';
import { LiveTrackingMap } from '../../components/common/LiveTrackingMap';
import { useLiveLocationTracking } from '../../hooks/useLiveLocationTracking';
import { PreviousProvidersModal } from '../../components/common/PreviousProvidersModal';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { ProviderProfileModal } from '../../components/common/ProviderProfileModal';

const CANCELLATION_REASONS = [
  'Changed my plans',
  'Provider is taking too long',
  'No longer required',
  'Found another provider',
  'Other',
];

export const BookingDetailScreen: React.FC<{ route: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const { bookingId } = route.params;
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [cancelPreview, setCancelPreview] = useState<any>(null);
  const [cancelPreviewLoading, setCancelPreviewLoading] = useState(false);
  const [previousModalVisible, setPreviousModalVisible] = useState(false);
  const [showProviderProfileModal, setShowProviderProfileModal] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>('Changed my plans');
  const [otherReasonText, setOtherReasonText] = useState<string>('');
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [paying, setPaying] = useState(false);

  // Specialist Rating & Review State
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [submittedReview, setSubmittedReview] = useState<any | null>(null);
  const [labReports, setLabReports] = useState<any[]>([]);

  const liveTracking = useLiveLocationTracking({
    bookingId,
    userRole: 'CUSTOMER',
    initialStatus: booking?.status || 'ACCEPTED',
    enabled: ['ACCEPTED', 'IN_PROGRESS'].includes(booking?.status || ''),
  });

  const fetchDetail = async (isPull = false) => {
    if (isPull) setRefreshing(true);
    try {
      const res = await api.get(`/bookings/${bookingId}`);
      if (res.data.success && res.data.booking) {
        setBooking(res.data.booking);
        // Check if review exists for completed booking
        if (
          res.data.booking.hasReview ||
          ['COMPLETED', 'PAYMENT_PENDING', 'PAID'].includes(res.data.booking.status)
        ) {
          try {
            const revRes = await api.get(`/reviews/booking/${bookingId}`);
            if (revRes.data.success && revRes.data.review) {
              setSubmittedReview(revRes.data.review);
            }
          } catch (e) {
            // silent fallback
          }
        }

        // Check if digital lab reports exist for this booking
        try {
          const repRes = await api.get(`/reports/booking/${bookingId}`);
          if (repRes.data?.success && repRes.data.reports) {
            setLabReports(repRes.data.reports);
          }
        } catch (e) {
          // silent fallback
        }
      }
    } catch (e) {
      console.warn('Failed to load booking details:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleSubmitReview = async () => {
    if (!booking) return;
    if (reviewRating < 1 || reviewRating > 5) {
      Alert.alert('Invalid Rating', 'Please select a star rating between 1 and 5.');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await api.post('/reviews', {
        bookingId: booking._id,
        rating: reviewRating,
        comment: reviewComment.trim() || undefined,
      });
      if (res.data.success) {
        setSubmittedReview(res.data.review);
        setReviewModalVisible(false);
        setBooking((prev) => (prev ? { ...prev, hasReview: true } : prev));
        Alert.alert('Review Submitted ⭐', 'Thank you for rating your specialist!');
      } else {
        Alert.alert('Error', res.data.message || 'Could not submit review.');
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to submit review.';
      Alert.alert('Review Error', msg);
    } finally {
      setSubmittingReview(false);
    }
  };

  useEffect(() => {
    if (route?.params?.openPayment) {
      setPaymentModalVisible(true);
    }
  }, [route?.params?.openPayment]);

  useFocusEffect(
    useCallback(() => {
      fetchDetail();
      const interval = setInterval(() => {
        fetchDetail();
      }, 4000);
      return () => clearInterval(interval);
    }, [bookingId])
  );

  const handleOnlinePayment = async () => {
    if (!booking) return;
    setPaying(true);
    try {
      // 1. Create Razorpay order
      const orderRes = await api.post('/payments/create-order', { bookingId: booking._id });
      if (!orderRes.data.success) {
        Alert.alert('Payment Failed', orderRes.data.message || 'Could not initiate payment order');
        return;
      }

      const { orderId } = orderRes.data;
      const mockPaymentId = `pay_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
      const mockSignature = `sig_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;

      // 2. Verify payment server-side
      const verifyRes = await api.post('/payments/verify', {
        bookingId: booking._id,
        razorpay_order_id: orderId,
        razorpay_payment_id: mockPaymentId,
        razorpay_signature: mockSignature,
      });

      if (verifyRes.data.success) {
        setPaymentModalVisible(false);
        Alert.alert(
          'Payment Successful! 🎉',
          `Payment of ₹${booking.pricing?.totalAmount || booking.totalAmount || 450} has been verified and completed.`
        );
        fetchDetail();
      } else {
        Alert.alert('Payment Error', verifyRes.data.message || 'Payment verification failed');
      }
    } catch (err: any) {
      console.warn('Online payment error:', err);
      Alert.alert('Payment Error', err.response?.data?.message || 'Could not process online payment');
    } finally {
      setPaying(false);
    }
  };

  const handleCashPayment = async () => {
    if (!booking) return;
    const amount = booking.pricing?.totalAmount || booking.totalAmount || 450;
    Alert.alert(
      'Pay in Cash to Specialist',
      `Are you paying ₹${amount} in cash directly to the visiting staff?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Cash Paid',
          onPress: async () => {
            setPaying(true);
            try {
              const res = await api.post('/payments/cash-payment', { bookingId: booking._id });
              if (res.data.success) {
                setPaymentModalVisible(false);
                Alert.alert(
                  'Cash Payment Recorded! 🎉',
                  `Payment of ₹${amount} to the specialist has been confirmed.`
                );
                fetchDetail();
              } else {
                Alert.alert('Error', res.data.message || 'Could not record cash payment');
              }
            } catch (err: any) {
              console.warn('Cash payment error:', err);
              Alert.alert('Error', err.response?.data?.message || 'Failed to record cash payment');
            } finally {
              setPaying(false);
            }
          },
        },
      ]
    );
  };

  const handleOpenCancelModal = async () => {
    setSelectedReason('Changed my plans');
    setOtherReasonText('');
    setCancelModalVisible(true);
    setCancelPreviewLoading(true);
    try {
      const res = await api.get(`/policies/booking/${bookingId}/cancellation-preview`);
      if (res.data?.success) {
        setCancelPreview(res.data);
      }
    } catch (_) {
      setCancelPreview(null);
    } finally {
      setCancelPreviewLoading(false);
    }
  };

  const handleConfirmCancellation = async () => {
    const finalReason =
      selectedReason === 'Other'
        ? (otherReasonText.trim() || 'Other reason')
        : selectedReason;

    setCancelling(true);
    try {
      const res = await api.patch(`/bookings/${bookingId}/cancel`, {
        cancellationReason: finalReason,
        reason: finalReason,
      });
      if (res.data.success) {
        setCancelModalVisible(false);
        Alert.alert(
          'Appointment Cancelled',
          'Appointment cancelled successfully.',
          [
            {
              text: 'OK',
              onPress: () => {
                fetchDetail();
              },
            },
          ]
        );
        fetchDetail();
      } else {
        Alert.alert('Notice', res.data.message || 'Could not cancel booking');
      }
    } catch (err: any) {
      Alert.alert(
        'Notice',
        err.response?.data?.message || 'Could not cancel booking'
      );
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>Booking not found</Text>
      </View>
    );
  }

  const serviceName =
    (typeof booking.serviceId === 'object' && booking.serviceId?.name) ||
    (typeof booking.serviceCategoryId === 'object' && booking.serviceCategoryId?.name) ||
    booking.serviceCategory ||
    'Home Healthcare Visit';

  const otpCode = booking.serviceOtp || booking.startOtp;
  const patientName =
    booking.customerDetails?.name ||
    (typeof booking.customerId === 'object' && booking.customerId?.fullName) ||
    booking.customerName ||
    'Patient';
  const patientPhone =
    booking.customerDetails?.phone ||
    (typeof booking.customerId === 'object' && booking.customerId?.phone) ||
    booking.customerPhone ||
    'N/A';
  const addressLine =
    booking.serviceAddress?.addressLine1 ||
    booking.address?.addressLine1 ||
    'Home Visit Address';
  const city = booking.serviceAddress?.city || booking.address?.city || 'Indore';
  const pincode = booking.serviceAddress?.pincode || booking.address?.pincode || '';
  const cityPincode = pincode ? `${city} (${pincode})` : city;

  const basePrice =
    booking.pricing?.baseFee ??
    booking.totalAmount ??
    (typeof booking.serviceId === 'object' ? booking.serviceId?.basePrice : 0) ??
    450;
  const totalPrice =
    booking.pricing?.totalAmount ??
    booking.finalPayableAmount ??
    booking.totalAmount ??
    basePrice;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchDetail(true)}
          colors={[Colors.primary]}
        />
      }
    >
      {/* Header card */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.bookingNumber}>
            #{booking.bookingNumber || booking._id.slice(-6).toUpperCase()}
          </Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{booking.status}</Text>
          </View>
        </View>

        <Text style={styles.serviceName}>{serviceName}</Text>
        <Text style={styles.dateText}>
          📅 {new Date(booking.bookingDate).toDateString()} • {booking.timeSlot?.startTime || 'Morning'} - {booking.timeSlot?.endTime || ''}
        </Text>
      </View>

      {/* 1. When Payment is Pending (Service Completed) */}
      {booking.status === 'PAYMENT_PENDING' && (
        <View style={styles.paymentDueCard}>
          <View style={styles.paymentDueTop}>
            <View style={styles.paymentDueIconBg}>
              <Ionicons name="alert-circle" size={24} color="#ea580c" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.paymentDueTitle}>Service Completed • Payment Due</Text>
              <Text style={styles.paymentDueSubtitle}>
                Specialist has completed your home visit. Please complete the payment.
              </Text>
            </View>
          </View>

          <View style={styles.paymentDueAmountRow}>
            <Text style={styles.paymentDueAmountLabel}>Payable Amount:</Text>
            <Text style={styles.paymentDueAmountValue}>₹{totalPrice}</Text>
          </View>

          <TouchableOpacity
            style={styles.payNowMainBtn}
            onPress={() => setPaymentModalVisible(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="card" size={20} color="#fff" />
            <Text style={styles.payNowMainBtnText}>Pay Now • ₹{totalPrice}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 2. When Paid */}
      {(booking.status === 'PAID' || booking.paymentStatus === 'PAID') && (
        <View style={styles.paidCard}>
          <Ionicons name="checkmark-circle" size={28} color={Colors.success} />
          <View style={{ flex: 1 }}>
            <Text style={styles.paidTitle}>Payment Completed</Text>
            <Text style={styles.paidSubtitle}>
              ₹{totalPrice} paid successfully. Thank you for choosing Vitlojas!
            </Text>
          </View>
        </View>
      )}

      {/* 3. Live Searching Status Banner when in REQUESTED / SEARCHING */}
      {['REQUESTED', 'SEARCHING', 'PENDING'].includes(booking.status) && (
        <TouchableOpacity
          style={styles.searchingDetailCard}
          onPress={() =>
            navigation.navigate('FindingProvider', {
              bookingId: booking._id,
              initialNearbyCount: booking.nearbyProviderCount || 8,
              serviceName,
              addressText: addressLine,
              city,
              totalAmount: totalPrice,
            })
          }
          activeOpacity={0.85}
        >
          <View style={styles.searchingDetailTop}>
            <View style={styles.searchingDot} />
            <Text style={styles.searchingDetailTitle}>🔎 Finding Healthcare Provider</Text>
          </View>
          <Text style={styles.searchingDetailSub}>
            Searching for nearby verified providers within 5 KM...
          </Text>
          <View style={styles.openRadarBtn}>
            <Text style={styles.openRadarBtnText}>Open Search Radar</Text>
            <Ionicons name="locate-outline" size={16} color="#0284c7" />
          </View>
        </TouchableOpacity>
      )}

      {/* 4. Provider Accepted Banner */}
      {booking.status === 'ACCEPTED' && (
        <View style={styles.acceptedDetailCard}>
          <Ionicons name="checkmark-circle" size={24} color="#16a34a" />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.acceptedDetailTitle}>✓ Provider Accepted</Text>
            <Text style={styles.acceptedDetailSub}>
              Specialist has accepted your visit request. Please share your Start OTP upon arrival.
            </Text>
            {booking.serviceOtp ? (
              <View style={styles.otpBannerPill}>
                <Ionicons name="key" size={16} color="#047857" />
                <Text style={styles.otpBannerLabel}>SERVICE START OTP:</Text>
                <Text style={styles.otpBannerDigits}>{booking.serviceOtp}</Text>
              </View>
            ) : null}
          </View>
        </View>
      )}

      {/* 5. In-Progress Banner */}
      {booking.status === 'IN_PROGRESS' && (
        <View style={[styles.acceptedDetailCard, { backgroundColor: '#fffbeb', borderColor: '#fde68a' }]}>
          <Ionicons name="lock-closed" size={24} color="#d97706" />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[styles.acceptedDetailTitle, { color: '#b45309' }]}>● Service in progress</Text>
            <Text style={[styles.acceptedDetailSub, { color: '#92400e' }]}>
              Healthcare specialist has verified OTP and started your session. Direct cancellation is locked.
            </Text>
            <TouchableOpacity
              style={{
                marginTop: 8,
                paddingVertical: 6,
                paddingHorizontal: 12,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#d97706',
                alignSelf: 'flex-start',
                backgroundColor: '#fef3c7',
              }}
              onPress={() =>
                Alert.alert(
                  'Contact Support',
                  'For urgent assistance regarding an active service session in progress, please reach out to Vitlojas Helpdesk at +91 98765 43210 or email support@vitlojas.com.'
                )
              }
            >
              <Text style={{ fontSize: 12, color: '#b45309', fontWeight: '700' }}>
                Contact Support
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Real-time Live Tracking Map for Accepted / In-Progress Visits */}
      {['ACCEPTED', 'IN_PROGRESS'].includes(booking.status) && (
        <LiveTrackingMap
          userRole="CUSTOMER"
          bookingId={booking._id}
          bookingStatus={booking.status}
          providerLocation={liveTracking.otherLocation}
          destinationAddress={booking.serviceAddress || booking.address}
          distanceFormatted={liveTracking.distanceFormatted}
          distanceMeters={liveTracking.distanceMeters}
          connectionStatus={liveTracking.connectionStatus}
          lastUpdatedAt={liveTracking.lastUpdatedAt}
          isStale={liveTracking.isStale}
          contactName={
            liveTracking.contact?.name ||
            (typeof booking.providerId === 'object' ? (booking.providerId as any)?.fullName : undefined)
          }
          contactPhone={
            liveTracking.contact?.phone ||
            (typeof booking.providerId === 'object' ? (booking.providerId as any)?.phone : undefined)
          }
          contactCarePulseId={
            liveTracking.contact?.carePulseId ||
            booking.providerCarePulseId ||
            (typeof booking.providerId === 'object' ? (booking.providerId as any)?.carePulseId : undefined)
          }
          contactPhoto={
            booking.providerPhotoSnapshot ||
            liveTracking.contact?.photo ||
            (typeof booking.providerId === 'object' ? (booking.providerId as any)?.photo : null)
          }
          contactRating={liveTracking.contact?.rating || 4.9}
          locationPermissionDenied={liveTracking.permissionDenied}
          onRequestPermission={liveTracking.requestPermission}
        />
      )}

      {/* 6. WHO IS COMING — Verified Assigned Healthcare Professional (Individual Provider, Team Member, or Lab Phlebotomist) */}
      {(() => {
        const ap = (booking as any).assignedProfessional;
        const emp = (booking as any).assignedEmployeeDetails || (booking as any).assignedStaff;
        const hasProvObj = typeof booking.providerId === 'object' && booking.providerId;
        const prof = ap?.fullName
          ? ap
          : emp?.name
          ? {
              fullName: emp.name,
              photo: emp.photo,
              category: 'Phlebotomist',
              qualification: emp.qualification || 'Certified Phlebotomist',
              experienceYears: emp.experienceYears ?? 1,
              specialization: emp.specialization || 'Home Blood Sample Collection',
              isVerified: true,
              rating: 4.8,
              phone: emp.phone,
            }
          : hasProvObj
          ? {
              fullName: (booking.providerId as any)?.fullName || 'Verified Specialist',
              photo: booking.providerPhotoSnapshot || (booking.providerId as any)?.photo,
              category: (booking as any).providerProfile?.category?.name || 'Healthcare Specialist',
              qualification: (booking.providerId as any)?.qualification || (booking as any).providerProfile?.qualification || 'Certified Specialist',
              experienceYears: (booking.providerId as any)?.experienceYears ?? (booking as any).providerProfile?.experienceYears ?? 0,
              isVerified: true,
              rating: (booking.providerId as any)?.rating ?? (booking as any).providerProfile?.rating ?? 4.9,
              phone: (booking.providerId as any)?.phone,
            }
          : null;

        if (!prof || !['ASSIGNED', 'ON_THE_WAY', 'ACCEPTED', 'IN_PROGRESS', 'SAMPLE_COLLECTED', 'REPORTS_PENDING', 'COMPLETED', 'PAYMENT_PENDING', 'PAID'].includes(booking.status)) {
          return null;
        }

        const photoSrc = getProviderPhotoUrl(prof.photo);
        const qualExp = [
          prof.qualification,
          prof.experienceYears && prof.experienceYears > 0 ? `${prof.experienceYears} Years Experience` : null,
        ]
          .filter(Boolean)
          .join(' | ');

        return (
          <View style={[styles.card, { borderColor: '#bfdbfe', borderWidth: 1.5, backgroundColor: '#f8fbff' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={[styles.sectionHeader, { color: '#0c4a6e' }]}>
                {prof.source === 'LAB_EMPLOYEE' ? 'YOUR SAMPLE COLLECTION PROFESSIONAL' : 'Assigned to Your Home Visit'}
              </Text>
              {booking.providerId ? (
                <TouchableOpacity
                  onPress={() => setShowProviderProfileModal(true)}
                  style={styles.viewProfileTextBtn}
                  activeOpacity={0.8}
                >
                  <Ionicons name="eye-outline" size={14} color={Colors.primary} />
                  <Text style={styles.viewProfileTextLink}>View Profile</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.providerRow}>
              <View style={[styles.providerAvatarBox, { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: '#0284c7' }]}>
                {photoSrc ? (
                  <Image source={{ uri: photoSrc }} style={[styles.providerAvatarImg, { width: 60, height: 60, borderRadius: 30 }]} resizeMode="cover" />
                ) : (
                  <Ionicons name="person" size={28} color={Colors.primary} />
                )}
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.providerNameText}>{prof.fullName}</Text>
                <View style={styles.providerVerifiedBadge}>
                  <Ionicons name="shield-checkmark" size={12} color="#15803d" />
                  <Text style={styles.providerVerifiedText}>
                    Verified {prof.category || 'Healthcare Professional'}
                  </Text>
                </View>
                {qualExp ? (
                  <Text style={{ fontSize: 12, color: '#475569', fontWeight: '600', marginTop: 3 }}>{qualExp}</Text>
                ) : null}
                {prof.labName ? (
                  <Text style={{ fontSize: 12, color: '#0369a1', fontWeight: '700', marginTop: 2 }}>
                    Laboratory: {prof.labName}
                  </Text>
                ) : null}
                <Text style={{ fontSize: 12, color: '#a16207', fontWeight: '700', marginTop: 2 }}>
                  ⭐ {Number(prof.rating || 4.9).toFixed(1)} Rating
                </Text>
                {booking.timeSlot?.startTime ? (
                  <Text style={{ fontSize: 11, color: '#0369a1', fontWeight: '700', marginTop: 3 }}>
                    Expected Arrival: {booking.bookingDate} • {booking.timeSlot.startTime}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        );
      })()}

      {/* Diagnostic Centre & Assigned Field Phlebotomist */}
      {(booking.labId || booking.assignedStaff) && (
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Diagnostic Centre & Phlebotomist</Text>
          
          <View style={{ marginBottom: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: Colors.text }}>
              🏥 {typeof booking.labId === 'object' ? (booking.labId as any).labName : 'Certified Pathology Lab'}
            </Text>
            {typeof booking.labId === 'object' && (booking.labId as any).addressLine1 ? (
              <Text style={{ fontSize: 12, color: Colors.textLight, marginTop: 2 }}>
                📍 {(booking.labId as any).addressLine1}, {(booking.labId as any).city}
              </Text>
            ) : null}
          </View>

          {booking.assignedStaff ? (
            <View style={styles.providerRow}>
              <View style={styles.providerAvatarBox}>
                {booking.assignedStaff.photo ? (
                  <Image
                    source={{ uri: booking.assignedStaff.photo }}
                    style={styles.providerAvatarImg}
                    resizeMode="cover"
                  />
                ) : (
                  <Ionicons name="person" size={24} color={Colors.primary} />
                )}
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.providerNameText}>{booking.assignedStaff.name}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 3 }}>
                  <View style={{ backgroundColor: '#e0f2fe', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#0369a1' }}>
                      Phlebotomist ({booking.assignedStaff.employeeId || 'EMP-COLL'})
                    </Text>
                  </View>
                </View>
                {booking.assignedStaff.phone ? (
                  <Text style={styles.providerPhoneText}>📞 {booking.assignedStaff.phone}</Text>
                ) : null}
                <View style={{ marginTop: 4 }}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#16a34a' }}>
                    Status: {booking.status === 'ON_THE_WAY' ? '🚗 On The Way for Collection' : booking.status === 'SAMPLE_COLLECTED' ? '🩸 Sample Collected' : 'Assigned for Visit'}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <View style={{ backgroundColor: '#f8fafc', padding: 10, borderRadius: 8 }}>
              <Text style={{ fontSize: 13, color: Colors.textLight }}>
                ⏳ Certified phlebotomist assignment in progress by laboratory.
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Multi-Test Cart Items List */}
      {booking.items && booking.items.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Ordered Blood Tests ({booking.items.length})</Text>
          {booking.items.map((item: any, idx: number) => (
            <View
              key={item.serviceId || idx}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 10,
                borderBottomWidth: idx < (booking.items?.length || 0) - 1 ? 1 : 0,
                borderBottomColor: '#f1f5f9',
              }}
            >
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }}>
                  {item.name || item.serviceName || 'Blood Test'}
                </Text>
                <Text style={{ fontSize: 12, color: Colors.textLight, marginTop: 2 }}>
                  ⏱️ {item.turnaroundHours || 24} hrs turnaround • Home Collection
                </Text>
              </View>
              <Text style={{ fontSize: 14, fontWeight: '800', color: Colors.primary }}>
                ₹{item.finalPrice || item.price}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Digital Pathology Reports */}
      {labReports.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Digital Lab Reports ({labReports.length})</Text>
          {labReports.map((rep: any) => (
            <View
              key={rep._id}
              style={{
                backgroundColor: '#f8fafc',
                borderRadius: 10,
                padding: 12,
                marginBottom: 8,
                borderWidth: 1,
                borderColor: '#e2e8f0',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: Colors.text }}>
                    {rep.title || 'Blood Test Pathology Report'}
                  </Text>
                  <Text style={{ fontSize: 11, color: Colors.textLight, marginTop: 2 }}>
                    Uploaded {new Date(rep.createdAt).toLocaleDateString()} • v{rep.version || 1}
                  </Text>
                </View>
                <TouchableOpacity
                  style={{
                    backgroundColor: Colors.primary,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 8,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                  }}
                  onPress={async () => {
                    const reportId = rep._id || rep.id;
                    try {
                      const res = await api.get(`/reports/${reportId}/signed-url`, {
                        params: { inline: false },
                      });
                      const signedUrl = res.data?.signedUrl;
                      if (!signedUrl) {
                        Alert.alert('Download Failed', 'Secure report URL was not issued.');
                        return;
                      }
                      const supported = await Linking.canOpenURL(signedUrl);
                      if (supported) {
                        await Linking.openURL(signedUrl);
                      } else {
                        Alert.alert('Download Link', `Open in browser:\n${signedUrl}`);
                      }
                    } catch (e: any) {
                      Alert.alert(
                        'Download Error',
                        e?.response?.data?.message || 'Unable to authorize secure report download.'
                      );
                    }
                  }}
                >
                  <Ionicons name="download-outline" size={14} color="#fff" />
                  <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Download</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* 6.1. Provider Rating & Reviews (Completed Bookings Only) */}
      {['COMPLETED', 'PAYMENT_PENDING', 'PAID'].includes(booking.status) && booking.providerId && (
        <View style={styles.card}>
          {submittedReview || booking.hasReview ? (
            <View style={styles.reviewSubmittedContainer}>
              <View style={styles.reviewHeaderRow}>
                <View style={styles.reviewStarBadge}>
                  <Ionicons name="star" size={15} color="#d97706" />
                  <Text style={styles.reviewStarBadgeText}>
                    {submittedReview?.rating || 5}.0
                  </Text>
                </View>
                <Text style={styles.reviewSubmittedTitle}>Your Rating & Feedback</Text>
                <View style={styles.verifiedCheckPill}>
                  <Ionicons name="shield-checkmark" size={12} color="#15803d" />
                  <Text style={styles.verifiedCheckText}>Submitted</Text>
                </View>
              </View>

              <View style={styles.starRowStatic}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Ionicons
                    key={star}
                    name={star <= (submittedReview?.rating || 5) ? 'star' : 'star-outline'}
                    size={22}
                    color="#f59e0b"
                  />
                ))}
              </View>

              {submittedReview?.comment ? (
                <Text style={styles.submittedCommentText}>
                  "{submittedReview.comment}"
                </Text>
              ) : (
                <Text style={styles.submittedCommentMuted}>
                  ⭐ Rated {submittedReview?.rating || 5} out of 5 stars for care quality & professionalism.
                </Text>
              )}
            </View>
          ) : (
            <View style={styles.rateSpecialistCard}>
              <View style={styles.rateSpecialistTop}>
                <View style={styles.rateIconCircle}>
                  <Ionicons name="star" size={24} color="#ca8a04" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rateSpecialistTitle}>Rate Your Healthcare Specialist</Text>
                  <Text style={styles.rateSpecialistSubtitle}>
                    Share your experience with{' '}
                    <Text style={{ fontWeight: '700', color: Colors.textMain }}>
                      {typeof booking.providerId === 'object'
                        ? (booking.providerId as any)?.fullName
                        : 'your specialist'}
                    </Text>
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.openRateBtn}
                onPress={() => setReviewModalVisible(true)}
                activeOpacity={0.85}
              >
                <Ionicons name="star" size={17} color="#ffffff" />
                <Text style={styles.openRateBtnText}>Leave 1–5 Star Rating & Review</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {/* 7. OTP Display for Accepted/In-Progress Visit ONLY */}
      {otpCode && ['ACCEPTED', 'IN_PROGRESS'].includes(booking.status) && (
        <View style={styles.otpCard}>
          <Ionicons name="key" size={28} color={Colors.warning} />
          <View style={{ flex: 1 }}>
            <Text style={styles.otpTitle}>Service Verification OTP</Text>
            <Text style={styles.otpValue}>{otpCode}</Text>
            <Text style={styles.otpDesc}>
              Share this 4-digit code with the healthcare staff when they arrive
            </Text>
          </View>
        </View>
      )}

      {/* Patient & Location */}
      <View style={styles.card}>
        <Text style={styles.sectionHeader}>Patient & Visit Location</Text>
        <View style={styles.itemRow}>
          <Ionicons name="person" size={18} color={Colors.primary} />
          <Text style={styles.itemText}>{patientName}</Text>
        </View>
        {booking.bookingFor && (
          <View style={styles.itemRow}>
            <Ionicons name="people" size={18} color={Colors.primary} />
            <Text style={styles.itemText}>
              Booking For: {booking.bookingFor === 'SELF' ? 'Myself' : 'Someone Else (Family Member / Other Person)'}
            </Text>
          </View>
        )}
        {booking.patientType && (
          <View style={styles.itemRow}>
            <Ionicons name="medical" size={18} color="#0284c7" />
            <Text style={styles.itemText}>
              Patient's Gender: {booking.patientType === 'CHILD' ? 'Child Patient 🧒' : booking.patientType === 'FEMALE' ? 'Female Patient 👩' : 'Male Patient 👨'}
            </Text>
          </View>
        )}
        {booking.preferredProviderGender && booking.preferredProviderGender !== 'NO_PREFERENCE' && (
          <View style={styles.itemRow}>
            <Ionicons name="shield-checkmark" size={18} color="#059669" />
            <Text style={styles.itemText}>
              Matching: {booking.preferredProviderGender === 'FEMALE' ? 'Female Specialist Required 👩‍⚕️' : 'Male Specialist Required 👨‍⚕️'}
            </Text>
          </View>
        )}
        <View style={styles.itemRow}>
          <Ionicons name="call" size={18} color={Colors.primary} />
          <Text style={styles.itemText}>{patientPhone}</Text>
        </View>
        <View style={styles.itemRow}>
          <Ionicons name="location" size={18} color={Colors.primary} />
          <Text style={styles.itemText}>
            {addressLine}, {cityPincode}
          </Text>
        </View>
        {booking.notes ? (
          <View style={styles.itemRow}>
            <Ionicons name="document-text" size={18} color={Colors.textMuted} />
            <Text style={styles.itemText}>Notes: {booking.notes}</Text>
          </View>
        ) : null}
      </View>

      {/* Billing Summary */}
      <View style={styles.card}>
        <Text style={styles.sectionHeader}>Payment Summary</Text>
        <View style={styles.billingRow}>
          <Text style={styles.billingLabel}>
            {booking.items && booking.items.length > 0 ? 'Tests Subtotal' : 'Base Price'}
          </Text>
          <Text style={styles.billingValue}>₹{basePrice}</Text>
        </View>
        {(booking.pricing?.visitCharges !== undefined || (booking.pricing as any)?.homeCollectionFee !== undefined) && (
          <View style={styles.billingRow}>
            <Text style={styles.billingLabel}>Visiting / Collection Charge</Text>
            <Text
              style={[
                styles.billingValue,
                (booking.pricing?.visitCharges === 0 || (booking.pricing as any)?.visitChargeType === 'FREE')
                  ? { color: '#16a34a', fontWeight: '800' }
                  : null,
              ]}
            >
              {booking.pricing?.visitCharges === 0 || (booking.pricing as any)?.visitChargeType === 'FREE'
                ? 'FREE (₹0)'
                : `₹${booking.pricing?.visitCharges || (booking.pricing as any)?.homeCollectionFee || 30}`}
            </Text>
          </View>
        )}
        {booking.pricing?.discountFee ? (
          <View style={styles.billingRow}>
            <Text style={[styles.billingLabel, { color: '#16a34a' }]}>Discount</Text>
            <Text style={[styles.billingValue, { color: '#16a34a' }]}>-₹{booking.pricing.discountFee}</Text>
          </View>
        ) : null}
        <View style={[styles.billingRow, styles.billingTotalRow]}>
          <Text style={styles.billingTotalLabel}>Total Payable Amount</Text>
          <Text style={styles.billingTotalValue}>₹{totalPrice}</Text>
        </View>

        {booking.status === 'PAYMENT_PENDING' && (
          <TouchableOpacity
            style={styles.billingPayBtn}
            onPress={() => setPaymentModalVisible(true)}
          >
            <Text style={styles.billingPayBtnText}>Pay ₹{totalPrice} Now</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Cancel button if applicable */}
      {['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED'].includes(booking.status) && (
        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={handleOpenCancelModal}
          disabled={cancelling}
          activeOpacity={0.8}
        >
          {cancelling ? (
            <ActivityIndicator color={Colors.danger} />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="close-circle-outline" size={18} color={Colors.danger} />
              <Text style={styles.cancelBtnText}>
                {booking.status === 'ACCEPTED' ? 'Cancel Booking' : 'Cancel Request'}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      )}

      {/* 4.5. Rejected Banner & Immediate Options */}
      {booking.status === 'REJECTED' && (
        <View style={styles.rejectedDetailCard}>
          <View style={styles.rejectedDetailTop}>
            <View style={styles.rejectedIconCircle}>
              <Ionicons name="close-circle" size={28} color="#dc2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rejectedDetailTitle}>❌ Request Rejected</Text>
              <Text style={styles.rejectedDetailSub}>
                {typeof booking.providerId === 'object' && (booking.providerId as any)?.fullName
                  ? `${(booking.providerId as any).fullName} has rejected your booking request.`
                  : 'Specialist has rejected your booking request.'}
              </Text>
              {booking.rejectionReason ? (
                <Text style={styles.rejectionReasonNote}>
                  Reason: "{booking.rejectionReason}"
                </Text>
              ) : null}
            </View>
          </View>

          <Text style={styles.rejectedPromptText}>What would you like to do?</Text>

          <View style={styles.rejectedActionCol}>
            <TouchableOpacity
              style={styles.findAvailableBtn}
              onPress={() => {
                const srv = typeof booking.serviceId === 'object' ? booking.serviceId : undefined;
                const rejectedProvId = typeof booking.providerId === 'object' ? (booking.providerId as any)?._id : booking.providerId;
                navigation.navigate('BookService', {
                  service: srv,
                  prefilledAddress: booking.serviceAddress || booking.address,
                  excludeProviderIds: rejectedProvId ? [rejectedProvId] : [],
                });
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="search" size={17} color="#fff" />
              <Text style={styles.findAvailableBtnText}>Find Available Provider (5 KM)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.choosePreviousBtn}
              onPress={() => setPreviousModalVisible(true)}
              activeOpacity={0.85}
            >
              <Ionicons name="time" size={17} color={Colors.primary} />
              <Text style={styles.choosePreviousBtnText}>Choose From Previously Booked</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Cancelled Banner & Rebook Option */}
      {booking.status === 'CANCELLED' && (
        <View style={styles.cancelledDetailCard}>
          <Ionicons name="close-circle" size={26} color="#dc2626" />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.cancelledDetailTitle}>Cancelled by Patient</Text>
            {booking.cancelledAt && (
              <Text style={{ fontSize: 12, color: '#991b1b', marginTop: 2, fontWeight: '600' }}>
                Cancelled on: {new Date(booking.cancelledAt).toLocaleString()}
              </Text>
            )}
            <Text style={styles.cancelledDetailSub}>
              {booking.cancellationReason ? `Reason: ${booking.cancellationReason}` : 'This appointment was cancelled by you.'}
            </Text>
            <Text style={{ fontSize: 12, color: '#15803d', fontWeight: '700', marginTop: 4 }}>
              ✓ ₹0 Cancellation Fee Charged
            </Text>
          </View>
        </View>
      )}

      {booking.status === 'CANCELLED' && (
        <TouchableOpacity
          style={styles.rebookBtn}
          onPress={() => {
            const srv = typeof booking.serviceId === 'object' ? booking.serviceId : undefined;
            navigation.navigate('BookService', {
              service: srv,
              prefilledAddress: booking.serviceAddress || booking.address,
              rebookedFromBookingId: booking._id,
              bookingFor: booking.bookingFor,
              patientType: booking.patientType,
              preferredProviderGender: booking.preferredProviderGender,
            });
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="repeat" size={18} color="#fff" />
          <Text style={styles.rebookBtnText}>Book Again</Text>
        </TouchableOpacity>
      )}

      {/* Completed Booking: Rebook / Book Again with this Specialist */}
      {['COMPLETED', 'PAID'].includes(booking.status) && (
        <TouchableOpacity
          style={styles.completedRebookBtn}
          onPress={() => {
            const srv = typeof booking.serviceId === 'object' ? booking.serviceId : undefined;
            const provId = typeof booking.providerId === 'object' ? (booking.providerId as any)?._id : booking.providerId;
            navigation.navigate('BookService', {
              service: srv,
              providerId: provId,
              preselectedProviderId: provId,
              prefilledAddress: booking.serviceAddress || booking.address,
              rebookedFromBookingId: booking._id,
              bookingFor: booking.bookingFor,
              patientType: booking.patientType,
              preferredProviderGender: booking.preferredProviderGender,
            });
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="repeat" size={18} color="#ffffff" />
          <Text style={styles.completedRebookBtnText}>
            {typeof booking.providerId === 'object' && (booking.providerId as any)?.fullName
              ? `Book Again with ${(booking.providerId as any).fullName}`
              : 'Book Again with this Specialist'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Cancellation Confirmation & Reason Modal */}
      <Modal
        visible={cancelModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!cancelling) setCancelModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.cancelModalSheet}>
            <View style={styles.cancelModalHeader}>
              <View style={styles.cancelIconCircle}>
                <Ionicons name="alert-circle" size={24} color="#dc2626" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cancelModalTitle}>Cancel Appointment?</Text>
                <Text style={styles.cancelModalSubtitle}>
                  Are you sure you want to cancel this appointment?
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setCancelModalVisible(false)}
                disabled={cancelling}
              >
                <Ionicons name="close" size={22} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Cancellation Charges & Refund Preview Box */}
            {cancelPreviewLoading ? (
              <View style={{ paddingVertical: 14, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={{ fontSize: 12, color: Colors.textMuted, marginTop: 4 }}>Checking cancellation charges...</Text>
              </View>
            ) : cancelPreview ? (
              <View
                style={{
                  backgroundColor: cancelPreview.canCancelNormally === false ? '#fffbeb' : '#f8fafc',
                  borderWidth: 1,
                  borderColor: cancelPreview.canCancelNormally === false ? '#fcd34d' : '#e2e8f0',
                  borderRadius: 10,
                  padding: 10,
                  marginBottom: 12,
                }}
              >
                {cancelPreview.canCancelNormally === false ? (
                  <View>
                    <Text style={{ fontSize: 12, color: '#92400e', lineHeight: 17, fontWeight: '600' }}>
                      {cancelPreview.blockReason}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        setCancelModalVisible(false);
                        navigation.navigate('ReportIssue', { reportType: 'PROVIDER_COMPLAINT' });
                      }}
                      style={{
                        backgroundColor: '#ea580c',
                        paddingVertical: 8,
                        borderRadius: 8,
                        alignItems: 'center',
                        marginTop: 8,
                      }}
                    >
                      <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '800' }}>
                        Report Non-Arrival / Raise Complaint
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 11, color: Colors.textMuted }}>Cancellation Charge:</Text>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: cancelPreview.cancellationCharge === 0 ? '#15803d' : '#dc2626' }}>
                        ₹{cancelPreview.cancellationCharge}{cancelPreview.beforeProviderAcceptance ? ' (Free)' : ''}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 11, color: Colors.textMuted }}>Refund Eligibility:</Text>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#0f172a' }}>
                        {cancelPreview.isPaidOnline
                          ? cancelPreview.refundEligible
                            ? `Eligible (₹${cancelPreview.refundAmount})`
                            : 'No refund'
                          : 'No advance paid (₹0 due)'}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 10, color: '#64748b', marginTop: 2, borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 4 }}>
                      {cancelPreview.policyNotes}
                    </Text>
                  </View>
                )}
              </View>
            ) : null}

            <Text style={styles.cancelReasonHeader}>Please select a reason for cancellation:</Text>

            <View style={styles.reasonRadioList}>
              {CANCELLATION_REASONS.map((reason) => {
                const isSelected = selectedReason === reason;
                return (
                  <TouchableOpacity
                    key={reason}
                    style={[
                      styles.reasonRadioItem,
                      isSelected && styles.reasonRadioItemSelected,
                    ]}
                    onPress={() => setSelectedReason(reason)}
                    activeOpacity={0.7}
                    disabled={cancelling}
                  >
                    <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                      {isSelected && <View style={styles.radioDot} />}
                    </View>
                    <Text
                      style={[
                        styles.reasonRadioText,
                        isSelected && styles.reasonRadioTextSelected,
                      ]}
                    >
                      {reason}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {selectedReason === 'Other' && (
              <TextInput
                style={styles.otherReasonInput}
                placeholder="Please enter your reason (optional)..."
                placeholderTextColor={Colors.textMuted}
                value={otherReasonText}
                onChangeText={setOtherReasonText}
                multiline
                numberOfLines={2}
                editable={!cancelling}
              />
            )}

            <View style={styles.cancelModalActions}>
              <TouchableOpacity
                style={styles.keepBtn}
                onPress={() => setCancelModalVisible(false)}
                disabled={cancelling}
                activeOpacity={0.8}
              >
                <Text style={styles.keepBtnText}>Keep Appointment</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={handleConfirmCancellation}
                disabled={cancelling}
                activeOpacity={0.85}
              >
                {cancelling ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmCancelBtnText}>Cancel Appointment</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Payment Selection Modal */}
      <Modal
        visible={paymentModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPaymentModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose Payment Method</Text>
              <TouchableOpacity
                onPress={() => setPaymentModalVisible(false)}
                disabled={paying}
              >
                <Ionicons name="close-circle" size={26} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Complete payment for booking #{booking.bookingNumber || booking._id.slice(-6).toUpperCase()}
            </Text>

            {/* Total display box */}
            <View style={styles.modalAmountBox}>
              <Text style={styles.modalAmountLabel}>Total to Pay</Text>
              <Text style={styles.modalAmountValue}>₹{totalPrice}</Text>
            </View>

            {/* Option 1: Online UPI / Cards / Razorpay */}
            <TouchableOpacity
              style={styles.paymentOptionCard}
              onPress={handleOnlinePayment}
              disabled={paying}
              activeOpacity={0.8}
            >
              <View style={styles.paymentOptionIconWrap}>
                <Ionicons name="card" size={24} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.paymentOptionTitle}>Online UPI / Cards / Razorpay</Text>
                  <View style={styles.instantBadge}>
                    <Text style={styles.instantBadgeText}>Instant</Text>
                  </View>
                </View>
                <Text style={styles.paymentOptionDesc}>
                  GPay, PhonePe, Paytm, Debit/Credit Card, NetBanking
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
            </TouchableOpacity>

            {/* Option 2: Cash / Direct to Specialist */}
            <TouchableOpacity
              style={styles.paymentOptionCard}
              onPress={handleCashPayment}
              disabled={paying}
              activeOpacity={0.8}
            >
              <View style={[styles.paymentOptionIconWrap, { backgroundColor: '#f0fdf4' }]}>
                <Ionicons name="cash" size={24} color={Colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.paymentOptionTitle}>Pay Cash to Specialist</Text>
                <Text style={styles.paymentOptionDesc}>
                  Handed over ₹{totalPrice} in cash directly to visiting staff
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
            </TouchableOpacity>

            {paying && (
              <View style={styles.payingIndicator}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.payingText}>Processing payment securely...</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={() => setPaymentModalVisible(false)}
              disabled={paying}
            >
              <Text style={styles.modalCancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Specialist Rating & Review Modal */}
      <Modal
        visible={reviewModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!submittingReview) setReviewModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.reviewModalBox}>
            <View style={styles.reviewModalHeaderRow}>
              <View style={styles.reviewModalIconCircle}>
                <Ionicons name="star" size={24} color="#ca8a04" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.reviewModalTitle}>Rate Your Specialist</Text>
                <Text style={styles.reviewModalSubtitle} numberOfLines={1}>
                  {typeof booking.providerId === 'object'
                    ? (booking.providerId as any)?.fullName
                    : 'Healthcare Specialist'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setReviewModalVisible(false)}
                disabled={submittingReview}
              >
                <Ionicons name="close-circle" size={26} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Interactive Stars */}
            <View style={styles.starRowInteractive}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setReviewRating(star)}
                  activeOpacity={0.7}
                  style={styles.starTouch}
                  disabled={submittingReview}
                >
                  <Ionicons
                    name={star <= reviewRating ? 'star' : 'star-outline'}
                    size={38}
                    color={star <= reviewRating ? '#f59e0b' : '#cbd5e1'}
                  />
                </TouchableOpacity>
              ))}
            </View>

            {/* Rating Sentiment Label */}
            <View style={styles.ratingSentimentBadge}>
              <Text style={styles.ratingSentimentText}>
                {reviewRating === 5
                  ? '⭐⭐⭐⭐⭐ Excellent Service'
                  : reviewRating === 4
                  ? '⭐⭐⭐⭐ Very Good'
                  : reviewRating === 3
                  ? '⭐⭐⭐ Good Experience'
                  : reviewRating === 2
                  ? '⭐⭐ Fair'
                  : '⭐ Needs Improvement'}
              </Text>
            </View>

            {/* Written Review Input */}
            <Text style={styles.reviewInputLabel}>Written Review / Feedback (Optional)</Text>
            <TextInput
              style={styles.reviewTextInput}
              placeholder="Tell others how was the treatment, punctuality, and staff behavior..."
              placeholderTextColor={Colors.textLight}
              value={reviewComment}
              onChangeText={setReviewComment}
              multiline
              numberOfLines={3}
              maxLength={500}
              editable={!submittingReview}
            />

            <View style={styles.reviewModalActions}>
              <TouchableOpacity
                style={styles.reviewCancelBtn}
                onPress={() => setReviewModalVisible(false)}
                disabled={submittingReview}
                activeOpacity={0.8}
              >
                <Text style={styles.reviewCancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.submitReviewBtn, submittingReview && styles.btnDisabled]}
                onPress={handleSubmitReview}
                disabled={submittingReview}
                activeOpacity={0.85}
              >
                {submittingReview ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="checkmark-circle" size={18} color="#fff" />
                    <Text style={styles.submitReviewBtnText}>Submit Review</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <PreviousProvidersModal
        visible={previousModalVisible}
        onClose={() => setPreviousModalVisible(false)}
        category={
          booking.serviceCategory ||
          (typeof booking.serviceCategoryId === 'object' ? (booking.serviceCategoryId as any)?.name : undefined)
        }
        excludeProviderIds={
          booking.providerId
            ? [typeof booking.providerId === 'object' ? (booking.providerId as any)?._id : booking.providerId]
            : []
        }
        onSelectProvider={(prov) => {
          setPreviousModalVisible(false);
          const srv = typeof booking.serviceId === 'object' ? booking.serviceId : undefined;
          navigation.navigate('BookService', {
            service: srv,
            providerId: prov.providerId,
            preselectedProviderId: prov.providerId,
            prefilledAddress: booking.serviceAddress || booking.address,
            rebookedFromBookingId: booking._id,
            bookingFor: booking.bookingFor,
            patientType: booking.patientType,
            preferredProviderGender: booking.preferredProviderGender,
          });
        }}
      />

      <ProviderProfileModal
        visible={showProviderProfileModal}
        provider={
          booking?.providerId && typeof booking.providerId === 'object'
            ? {
                providerId: (booking.providerId as any)._id || (booking.providerId as any).providerId || 'specialist',
                fullName: (booking.providerId as any).fullName,
                photo: (booking.providerId as any).photo,
                rating: (booking.providerId as any).rating,
                reviewCount: (booking.providerId as any).reviewsCount || (booking.providerId as any).reviewCount || 0,
                experienceYears: (booking.providerId as any).experience || (booking.providerId as any).experienceYears || 0,
                qualification: (booking.providerId as any).qualification,
                bio: (booking.providerId as any).bio,
                specializations: (booking.providerId as any).specializations || [],
                servicesOffered: (booking.providerId as any).servicesOffered || [],
                category: typeof booking.serviceCategoryId === 'object' ? booking.serviceCategoryId : { name: booking.serviceCategory },
                isAvailable: true,
              }
            : null
        }
        onClose={() => setShowProviderProfileModal(false)}
        showSelectButton={false}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 40,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  bookingNumber: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  badge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    color: Colors.primary,
    fontWeight: '800',
    fontSize: 12,
  },
  serviceName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 4,
  },
  dateText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  otpCard: {
    backgroundColor: Colors.warningLight,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#fde68a',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  otpTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.warning,
  },
  otpValue: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textMain,
    letterSpacing: 4,
    marginVertical: 2,
  },
  otpDesc: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 12,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  itemText: {
    fontSize: 14,
    color: Colors.textMain,
    flex: 1,
  },
  billingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  billingLabel: {
    fontSize: 14,
    color: Colors.textMuted,
  },
  billingValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  billingTotalRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: 10,
    marginTop: 6,
  },
  billingTotalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  billingTotalValue: {
    fontSize: 17,
    fontWeight: '900',
    color: Colors.secondary,
  },
  cancelBtn: {
    borderWidth: 1.5,
    borderColor: Colors.danger,
    borderRadius: 14,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  cancelBtnText: {
    color: Colors.danger,
    fontSize: 14,
    fontWeight: '800',
  },
  errorText: {
    fontSize: 16,
    color: Colors.danger,
  },
  // Payment Due Card
  paymentDueCard: {
    backgroundColor: '#fff7ed',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
  },
  searchingDetailCard: {
    backgroundColor: '#f0f9ff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#38bdf8',
  },
  searchingDetailTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  searchingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0284c7',
  },
  searchingDetailTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0369a1',
  },
  searchingDetailSub: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 10,
  },
  openRadarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#e0f2fe',
    paddingTop: 8,
  },
  openRadarBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0284c7',
  },
  acceptedDetailCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
  },
  acceptedDetailTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#15803d',
  },
  acceptedDetailSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  providerAvatarBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  providerAvatarImg: {
    width: '100%',
    height: '100%',
  },
  viewProfileTextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  viewProfileTextLink: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  providerNameText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  providerVerifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#dcfce7',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  providerVerifiedText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803d',
  },
  providerPhoneText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  paymentDueTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  paymentDueIconBg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffedd5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  paymentDueTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#9a3412',
  },
  paymentDueSubtitle: {
    fontSize: 12,
    color: '#c2410c',
    marginTop: 2,
    lineHeight: 16,
  },
  paymentDueAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  paymentDueAmountLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  paymentDueAmountValue: {
    fontSize: 20,
    fontWeight: '900',
    color: Colors.secondary,
  },
  payNowMainBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    height: 50,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  payNowMainBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
  // Paid Success Card
  paidCard: {
    backgroundColor: Colors.successLight,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  paidTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.success,
  },
  paidSubtitle: {
    fontSize: 12,
    color: '#065f46',
    marginTop: 2,
  },
  // Billing pay button
  billingPayBtn: {
    marginTop: 14,
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  billingPayBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
  },
  // Payment Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  modalSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 16,
  },
  modalAmountBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  modalAmountLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  modalAmountValue: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.primary,
  },
  paymentOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  paymentOptionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paymentOptionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
  },
  instantBadge: {
    backgroundColor: Colors.successLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  instantBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.success,
  },
  paymentOptionDesc: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  payingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginVertical: 10,
  },
  payingText: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '700',
  },
  modalCancelBtn: {
    marginTop: 6,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCancelBtnText: {
    color: Colors.textMuted,
    fontWeight: '700',
    fontSize: 14,
  },
  // Cancelled Banner
  cancelledDetailCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#fecaca',
  },
  cancelledDetailTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#dc2626',
  },
  cancelledDetailSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  rebookBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  rebookBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
  // Cancellation Modal
  cancelModalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
  },
  cancelModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  cancelIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  cancelModalSubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  cancelReasonHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
    marginTop: 8,
    marginBottom: 10,
  },
  reasonRadioList: {
    gap: 8,
    marginBottom: 12,
  },
  reasonRadioItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#f8fafc',
  },
  reasonRadioItemSelected: {
    borderColor: '#ef4444',
    backgroundColor: '#fef2f2',
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#94a3b8',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  radioCircleSelected: {
    borderColor: '#ef4444',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ef4444',
  },
  reasonRadioText: {
    fontSize: 14,
    color: '#334155',
    fontWeight: '600',
    flex: 1,
  },
  reasonRadioTextSelected: {
    color: '#b91c1c',
    fontWeight: '700',
  },
  otherReasonInput: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: Colors.textMain,
    backgroundColor: '#fff',
    minHeight: 56,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  cancelModalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  keepBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  keepBtnText: {
    color: '#334155',
    fontWeight: '700',
    fontSize: 14,
  },
  confirmCancelBtn: {
    flex: 1.2,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#dc2626',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  confirmCancelBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
  },

  // Specialist Rating & Review Styles
  rateSpecialistCard: {
    paddingVertical: 4,
  },
  rateSpecialistTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  rateIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateSpecialistTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  rateSpecialistSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  openRateBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 12,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  openRateBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  reviewSubmittedContainer: {
    paddingVertical: 2,
  },
  reviewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  reviewStarBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  reviewStarBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#b45309',
  },
  reviewSubmittedTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
    flex: 1,
    marginLeft: 8,
  },
  verifiedCheckPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  verifiedCheckText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803d',
  },
  starRowStatic: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 8,
  },
  submittedCommentText: {
    fontSize: 13,
    fontStyle: 'italic',
    color: Colors.textMain,
    lineHeight: 18,
  },
  submittedCommentMuted: {
    fontSize: 12,
    color: Colors.textMuted,
  },

  // Rating Modal Styles
  reviewModalBox: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    width: '90%',
    maxWidth: 420,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  reviewModalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  reviewModalIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
  },
  reviewModalSubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  starRowInteractive: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginVertical: 10,
  },
  starTouch: {
    padding: 4,
  },
  ratingSentimentBadge: {
    alignSelf: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    marginBottom: 14,
  },
  ratingSentimentText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  reviewInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
    marginBottom: 6,
  },
  reviewTextInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: Colors.textMain,
    height: 80,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  reviewModalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  reviewCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  reviewCancelBtnText: {
    color: '#64748b',
    fontWeight: '700',
    fontSize: 14,
  },
  submitReviewBtn: {
    flex: 2,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#0284c7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitReviewBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  completedRebookBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 14,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    marginBottom: 16,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  completedRebookBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  otpBannerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    borderWidth: 1.5,
    borderColor: '#86efac',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: 10,
    gap: 8,
  },
  otpBannerLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#15803d',
    letterSpacing: 0.5,
  },
  otpBannerDigits: {
    fontSize: 17,
    fontWeight: '900',
    color: '#14532d',
    letterSpacing: 2,
  },
  // Rejected State Styles
  rejectedDetailCard: {
    backgroundColor: '#fff1f2',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#fecdd3',
  },
  rejectedDetailTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  rejectedIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rejectedDetailTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#dc2626',
  },
  rejectedDetailSub: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
    lineHeight: 18,
  },
  rejectionReasonNote: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#b91c1c',
    marginTop: 4,
  },
  rejectedPromptText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
    marginTop: 14,
    marginBottom: 10,
  },
  rejectedActionCol: {
    gap: 10,
  },
  findAvailableBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  findAvailableBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },
  choosePreviousBtn: {
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
  },
  choosePreviousBtnText: {
    color: Colors.primary,
    fontSize: 14,
    fontWeight: '800',
  },
});
