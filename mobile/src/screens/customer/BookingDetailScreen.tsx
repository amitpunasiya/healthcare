import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Image,
  TextInput,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { Booking } from '../../types';
import { LiveTrackingMap } from '../../components/common/LiveTrackingMap';
import { useLiveLocationTracking } from '../../hooks/useLiveLocationTracking';
import { PreviousProvidersModal } from '../../components/common/PreviousProvidersModal';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { ProviderProfileModal } from '../../components/common/ProviderProfileModal';
import { normalizeMobileReport } from '../../utils/labReportHelpers';
import {
  downloadReportToDevice,
  markMobileReportViewed,
  openPdfReportWithNativeViewer,
  shareDownloadedReport,
} from '../../services/reportFileService';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
  OfflineBanner,
  SkeletonCard,
  useToast,
} from '../../components/ui';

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
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { bookingId } = route.params;
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [cancelPreview, setCancelPreview] = useState<any>(null);
  const [cancelPreviewLoading, setCancelPreviewLoading] = useState(false);
  const [previousModalVisible, setPreviousModalVisible] = useState(false);
  const [showProviderProfileModal, setShowProviderProfileModal] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>('Changed my plans');
  const [otherReasonText, setOtherReasonText] = useState<string>('');
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [cashConfirmOpen, setCashConfirmOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [reportFallbackUrl, setReportFallbackUrl] = useState<string | null>(null);
  const [profPhotoFailed, setProfPhotoFailed] = useState(false);
  const [staffPhotoFailed, setStaffPhotoFailed] = useState(false);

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
    setLoadError(null);
    try {
      const res = await api.get(`/bookings/${bookingId}`);
      if (res.data.success && res.data.booking) {
        setBooking(res.data.booking);
        if (
          res.data.booking.hasReview ||
          ['COMPLETED', 'PAYMENT_PENDING', 'PAID'].includes(res.data.booking.status)
        ) {
          try {
            const revRes = await api.get(`/reviews/booking/${bookingId}`);
            if (revRes.data.success && revRes.data.review) {
              setSubmittedReview(revRes.data.review);
            }
          } catch {
            // silent fallback
          }
        }

        try {
          const repRes = await api.get(`/reports/booking/${bookingId}`);
          if (repRes.data?.success && repRes.data.reports) {
            setLabReports(repRes.data.reports);
          }
        } catch {
          // silent fallback
        }
      }
    } catch (e: any) {
      console.warn('Failed to load booking details:', e);
      setLoadError(e?.response?.data?.message || 'Unable to load appointment details.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleSubmitReview = async () => {
    if (!booking) return;
    if (reviewRating < 1 || reviewRating > 5) {
      toast.error('Please select a star rating between 1 and 5.');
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
        toast.success('Thank you for rating your specialist.');
      } else {
        toast.error(res.data.message || 'Could not submit review.');
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to submit review.';
      toast.error(msg);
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
      const orderRes = await api.post('/payments/create-order', { bookingId: booking._id });
      if (!orderRes.data.success) {
        toast.error(orderRes.data.message || 'Could not initiate payment order');
        return;
      }

      const { orderId } = orderRes.data;
      const mockPaymentId = `pay_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
      const mockSignature = `sig_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;

      const verifyRes = await api.post('/payments/verify', {
        bookingId: booking._id,
        razorpay_order_id: orderId,
        razorpay_payment_id: mockPaymentId,
        razorpay_signature: mockSignature,
      });

      if (verifyRes.data.success) {
        setPaymentModalVisible(false);
        toast.success(
          `Payment of ₹${booking.pricing?.totalAmount || booking.totalAmount || 450} completed.`
        );
        fetchDetail();
      } else {
        toast.error(verifyRes.data.message || 'Payment verification failed');
      }
    } catch (err: any) {
      console.warn('Online payment error:', err);
      toast.error(err.response?.data?.message || 'Could not process online payment');
    } finally {
      setPaying(false);
    }
  };

  const handleCashPaymentConfirm = async () => {
    if (!booking) return;
    const amount = booking.pricing?.totalAmount || booking.totalAmount || 450;
    setPaying(true);
    try {
      const res = await api.post('/payments/cash-payment', { bookingId: booking._id });
      if (res.data.success) {
        setCashConfirmOpen(false);
        setPaymentModalVisible(false);
        toast.success(`Cash payment of ₹${amount} recorded.`);
        fetchDetail();
      } else {
        toast.error(res.data.message || 'Could not record cash payment');
      }
    } catch (err: any) {
      console.warn('Cash payment error:', err);
      toast.error(err.response?.data?.message || 'Failed to record cash payment');
    } finally {
      setPaying(false);
    }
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
    } catch {
      setCancelPreview(null);
    } finally {
      setCancelPreviewLoading(false);
    }
  };

  const handleConfirmCancellation = async () => {
    const finalReason =
      selectedReason === 'Other'
        ? otherReasonText.trim() || 'Other reason'
        : selectedReason;

    setCancelling(true);
    try {
      const res = await api.patch(`/bookings/${bookingId}/cancel`, {
        cancellationReason: finalReason,
        reason: finalReason,
      });
      if (res.data.success) {
        setCancelModalVisible(false);
        toast.success('Appointment cancelled.');
        fetchDetail();
      } else {
        toast.error(res.data.message || 'Could not cancel booking');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not cancel booking');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { padding: Spacing[4], gap: Spacing[3] }]}>
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={styles.container}>
        <OfflineBanner visible={Boolean(loadError)} onRetry={() => fetchDetail()} />
        <View style={styles.centerContainer}>
          <EmptyState
            icon="alert-circle-outline"
            title="Booking not found"
            description={loadError || 'Unable to find the selected appointment.'}
            actionLabel="Try again"
            onAction={() => fetchDetail()}
          />
        </View>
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

  const patientTypeLabel =
    booking.patientType === 'CHILD'
      ? 'Child Patient'
      : booking.patientType === 'FEMALE'
      ? 'Female Patient'
      : 'Male Patient';

  const statusBadgeVariant = ['COMPLETED', 'PAID'].includes(booking.status)
    ? 'success'
    : ['CANCELLED', 'REJECTED', 'NO_PROVIDER_FOUND'].includes(booking.status)
    ? 'danger'
    : ['PAYMENT_PENDING', 'ACCEPTED'].includes(booking.status)
    ? 'warning'
    : 'info';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <OfflineBanner visible={Boolean(loadError)} onRetry={() => fetchDetail()} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchDetail(true)}
            colors={[Palette.primary]}
          />
        }
      >
        {/* Header card */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.bookingNumber}>
              #{booking.bookingNumber || booking._id.slice(-6).toUpperCase()}
            </Text>
            <Badge label={booking.status} variant={statusBadgeVariant} />
          </View>

          <Text style={styles.serviceName}>{serviceName}</Text>
          <View style={styles.inlineMeta}>
            <Ionicons name="calendar-outline" size={14} color={Palette.textMuted} />
            <Text style={styles.dateText}>
              {new Date(booking.bookingDate).toDateString()} •{' '}
              {booking.timeSlot?.startTime || 'Morning'} - {booking.timeSlot?.endTime || ''}
            </Text>
          </View>
        </View>

        {/* 1. Payment Pending */}
        {booking.status === 'PAYMENT_PENDING' && (
          <View style={styles.paymentDueCard}>
            <View style={styles.paymentDueTop}>
              <View style={styles.paymentDueIconBg}>
                <Ionicons name="alert-circle" size={24} color={Palette.warningText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.paymentDueTitle}>Service Completed • Payment Due</Text>
                <Text style={styles.paymentDueSubtitle}>
                  Your specialist has completed the home visit. Please complete payment.
                </Text>
              </View>
            </View>

            <View style={styles.paymentDueAmountRow}>
              <Text style={styles.paymentDueAmountLabel}>Payable Amount:</Text>
              <Text style={styles.paymentDueAmountValue}>₹{totalPrice}</Text>
            </View>

            <Button
              title={`Pay Now • ₹${totalPrice}`}
              variant="primary"
              size="lg"
              leftIcon={<Ionicons name="card" size={20} color={Palette.textInverse} />}
              onPress={() => setPaymentModalVisible(true)}
              fullWidth
            />
          </View>
        )}

        {/* 2. Paid */}
        {(booking.status === 'PAID' || booking.paymentStatus === 'PAID') && (
          <View style={styles.paidCard}>
            <Ionicons name="checkmark-circle" size={28} color={Palette.successText} />
            <View style={{ flex: 1 }}>
              <Text style={styles.paidTitle}>Payment Completed</Text>
              <Text style={styles.paidSubtitle}>
                ₹{totalPrice} paid successfully. Thank you for choosing Vitlojas.
              </Text>
            </View>
          </View>
        )}

        {/* 3. Searching */}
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
            accessibilityRole="button"
          >
            <View style={styles.searchingDetailTop}>
              <View style={styles.searchingDot} />
              <Text style={styles.searchingDetailTitle}>Finding Healthcare Provider</Text>
            </View>
            <Text style={styles.searchingDetailSub}>
              Searching for nearby verified providers within 5 KM...
            </Text>
            <View style={styles.openRadarBtn}>
              <Text style={styles.openRadarBtnText}>Open Search Radar</Text>
              <Ionicons name="locate-outline" size={16} color={Palette.primary} />
            </View>
          </TouchableOpacity>
        )}

        {/* 4. Accepted */}
        {booking.status === 'ACCEPTED' && (
          <View style={styles.acceptedDetailCard}>
            <Ionicons name="checkmark-circle" size={24} color={Palette.successText} />
            <View style={{ flex: 1, marginLeft: Spacing[3] }}>
              <Text style={styles.acceptedDetailTitle}>Provider Accepted</Text>
              <Text style={styles.acceptedDetailSub}>
                Specialist has accepted your visit request. Share your Start OTP upon arrival.
              </Text>
              {booking.serviceOtp ? (
                <View style={styles.otpBannerPill}>
                  <Ionicons name="key" size={16} color={Palette.successText} />
                  <Text style={styles.otpBannerLabel}>SERVICE START OTP:</Text>
                  <Text style={styles.otpBannerDigits}>{booking.serviceOtp}</Text>
                </View>
              ) : null}
            </View>
          </View>
        )}

        {/* 5. In Progress */}
        {booking.status === 'IN_PROGRESS' && (
          <View style={styles.inProgressCard}>
            <Ionicons name="lock-closed" size={24} color={Palette.warningText} />
            <View style={{ flex: 1, marginLeft: Spacing[3] }}>
              <Text style={[styles.acceptedDetailTitle, { color: Palette.warningText }]}>
                Service in progress
              </Text>
              <Text style={[styles.acceptedDetailSub, { color: Palette.warningText }]}>
                Specialist has verified OTP and started your session. Cancellation is locked.
              </Text>
              <View style={{ marginTop: Spacing[2], alignSelf: 'flex-start' }}>
                <Button
                  title="Contact Support"
                  variant="secondary"
                  size="sm"
                  onPress={() => setSupportModalOpen(true)}
                />
              </View>
            </View>
          </View>
        )}

        {/* Live Tracking Map */}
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
            contactRating={
              liveTracking.contact?.rating ??
              (typeof booking.providerId === 'object' ? (booking.providerId as any)?.rating : undefined)
            }
            locationPermissionDenied={liveTracking.permissionDenied}
            onRequestPermission={liveTracking.requestPermission}
          />
        )}

        {/* 6. Assigned Professional */}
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
                rating: emp.rating,
                phone: emp.phone,
              }
            : hasProvObj
            ? {
                fullName: (booking.providerId as any)?.fullName || 'Verified Specialist',
                photo: booking.providerPhotoSnapshot || (booking.providerId as any)?.photo,
                category: (booking as any).providerProfile?.category?.name || 'Healthcare Specialist',
                qualification:
                  (booking.providerId as any)?.qualification ||
                  (booking as any).providerProfile?.qualification ||
                  'Certified Specialist',
                experienceYears:
                  (booking.providerId as any)?.experienceYears ??
                  (booking as any).providerProfile?.experienceYears ??
                  0,
                isVerified: true,
                rating: (booking.providerId as any)?.rating ?? (booking as any).providerProfile?.rating,
                phone: (booking.providerId as any)?.phone,
              }
            : null;

          if (
            !prof ||
            ![
              'ASSIGNED',
              'ON_THE_WAY',
              'ACCEPTED',
              'IN_PROGRESS',
              'SAMPLE_COLLECTED',
              'REPORTS_PENDING',
              'COMPLETED',
              'PAYMENT_PENDING',
              'PAID',
            ].includes(booking.status)
          ) {
            return null;
          }

          const photoSrc = !profPhotoFailed ? getProviderPhotoUrl(prof.photo) : null;
          const qualExp = [
            prof.qualification,
            prof.experienceYears && prof.experienceYears > 0
              ? `${prof.experienceYears} Years Experience`
              : null,
          ]
            .filter(Boolean)
            .join(' | ');

          return (
            <View style={[styles.card, styles.assignedCard]}>
              <View style={styles.assignedHeaderRow}>
                <Text style={[styles.sectionHeader, { color: Palette.infoText, marginBottom: 0 }]}>
                  {prof.source === 'LAB_EMPLOYEE'
                    ? 'Your Sample Collection Professional'
                    : 'Assigned to Your Home Visit'}
                </Text>
                {booking.providerId ? (
                  <Button
                    title="View Profile"
                    variant="secondary"
                    size="sm"
                    leftIcon={<Ionicons name="eye-outline" size={14} color={Palette.text} />}
                    onPress={() => setShowProviderProfileModal(true)}
                  />
                ) : null}
              </View>
              <View style={styles.providerRow}>
                <View style={styles.assignedAvatarBox}>
                  {photoSrc ? (
                    <Image
                      source={{ uri: photoSrc }}
                      style={styles.providerAvatarImg}
                      resizeMode="cover"
                      onError={() => setProfPhotoFailed(true)}
                    />
                  ) : (
                    <Ionicons name="person" size={28} color={Palette.primary} />
                  )}
                </View>
                <View style={{ flex: 1, marginLeft: Spacing[3] }}>
                  <Text style={styles.providerNameText}>{prof.fullName}</Text>
                  <View style={{ marginTop: 4, alignSelf: 'flex-start' }}>
                    <Badge
                      label={`Verified ${prof.category || 'Healthcare Professional'}`}
                      variant="success"
                    />
                  </View>
                  {qualExp ? <Text style={styles.qualExpText}>{qualExp}</Text> : null}
                  {prof.labName ? (
                    <Text style={styles.labMetaText}>Laboratory: {prof.labName}</Text>
                  ) : null}
                  {typeof prof.rating === 'number' && prof.rating > 0 ? (
                    <View style={[styles.inlineMeta, { marginTop: 4 }]}>
                      <Ionicons name="star" size={14} color={Palette.warningText} />
                      <Text style={styles.ratingValueText}>
                        {Number(prof.rating).toFixed(1)} Rating
                      </Text>
                    </View>
                  ) : null}
                  {booking.timeSlot?.startTime ? (
                    <Text style={styles.arrivalText}>
                      Expected Arrival: {booking.bookingDate} • {booking.timeSlot.startTime}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })()}

        {/* Diagnostic Centre & Assigned Phlebotomist */}
        {(booking.labId || booking.assignedStaff) && (
          <View style={styles.card}>
            <Text style={styles.sectionHeader}>Diagnostic Centre & Phlebotomist</Text>

            <View style={styles.labSubSection}>
              <View style={styles.inlineMeta}>
                <Ionicons name="business-outline" size={16} color={Palette.primary} />
                <Text style={styles.labTitleText}>
                  {typeof booking.labId === 'object'
                    ? (booking.labId as any).labName
                    : 'Certified Pathology Lab'}
                </Text>
              </View>
              {typeof booking.labId === 'object' && (booking.labId as any).addressLine1 ? (
                <View style={[styles.inlineMeta, { marginTop: 4 }]}>
                  <Ionicons name="location-outline" size={14} color={Palette.textMuted} />
                  <Text style={styles.labSubText}>
                    {(booking.labId as any).addressLine1}, {(booking.labId as any).city}
                  </Text>
                </View>
              ) : null}
            </View>

            {booking.assignedStaff ? (
              <View style={styles.providerRow}>
                <View style={styles.providerAvatarBox}>
                  {getProviderPhotoUrl(booking.assignedStaff.photo) && !staffPhotoFailed ? (
                    <Image
                      source={{ uri: getProviderPhotoUrl(booking.assignedStaff.photo)! }}
                      style={styles.providerAvatarImg}
                      resizeMode="cover"
                      onError={() => setStaffPhotoFailed(true)}
                    />
                  ) : (
                    <Ionicons name="person" size={24} color={Palette.primary} />
                  )}
                </View>
                <View style={{ flex: 1, marginLeft: Spacing[3] }}>
                  <Text style={styles.providerNameText}>{booking.assignedStaff.name}</Text>
                  <View style={{ marginVertical: 4, alignSelf: 'flex-start' }}>
                    <Badge
                      label={`Phlebotomist (${booking.assignedStaff.employeeId || 'EMP-COLL'})`}
                      variant="info"
                    />
                  </View>
                  {booking.assignedStaff.phone ? (
                    <View style={styles.inlineMeta}>
                      <Ionicons name="call-outline" size={13} color={Palette.textMuted} />
                      <Text style={styles.providerPhoneText}>{booking.assignedStaff.phone}</Text>
                    </View>
                  ) : null}
                  <Text style={styles.staffStatusText}>
                    Status:{' '}
                    {booking.status === 'ON_THE_WAY'
                      ? 'On the way for collection'
                      : booking.status === 'SAMPLE_COLLECTED'
                      ? 'Sample collected'
                      : 'Assigned for visit'}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.pendingStaffBox}>
                <Ionicons name="time-outline" size={16} color={Palette.textMuted} />
                <Text style={styles.pendingStaffText}>
                  Certified phlebotomist assignment in progress by laboratory.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Ordered Blood Tests */}
        {booking.items && booking.items.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionHeader}>Ordered Blood Tests ({booking.items.length})</Text>
            {booking.items.map((item: any, idx: number) => (
              <View
                key={item.serviceId || idx}
                style={[
                  styles.orderedTestRow,
                  idx < (booking.items?.length || 0) - 1 && styles.orderedTestRowBorder,
                ]}
              >
                <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                  <Text style={styles.orderedTestTitle}>
                    {item.name || item.serviceName || 'Blood Test'}
                  </Text>
                  <View style={[styles.inlineMeta, { marginTop: 2 }]}>
                    <Ionicons name="time-outline" size={13} color={Palette.textMuted} />
                    <Text style={styles.orderedTestSub}>
                      {item.turnaroundHours || 24} hrs turnaround • Home Collection
                    </Text>
                  </View>
                </View>
                <Text style={styles.orderedTestPrice}>₹{item.finalPrice || item.price}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Digital Pathology Reports */}
        {labReports.length > 0 && (
          <View style={styles.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing[2] }}>
              <Text style={[styles.sectionHeader, { marginBottom: 0 }]}>
                Digital Lab Reports ({labReports.length})
              </Text>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('MyLabReports', { bookingId: booking._id })
                }
                accessibilityRole="button"
              >
                <Text style={{ fontFamily: FontFamily, fontSize: FontSize.xs, fontWeight: '700', color: Palette.primary }}>
                  Open Lab Reports
                </Text>
              </TouchableOpacity>
            </View>
            {labReports.map((rawRep: any) => {
              const rep = normalizeMobileReport(rawRep);
              return (
                <View key={rep.id} style={styles.reportItemBox}>
                  <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2], flexWrap: 'wrap' }}>
                      <Text style={styles.reportItemTitle}>{rep.reportTitle}</Text>
                      <Badge
                        label={rep.isViewed ? 'Viewed' : 'New'}
                        variant={rep.isViewed ? 'success' : 'info'}
                        hideIcon
                      />
                    </View>
                    <Text style={styles.reportItemMeta}>
                      {rep.labName} • Uploaded{' '}
                      {rep.uploadedAt
                        ? new Date(rep.uploadedAt).toLocaleDateString('en-IN')
                        : 'Recently'}{' '}
                      • v{rep.version}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: Spacing[2], marginTop: Spacing[2] }}>
                      <Button
                        title="View"
                        variant="primary"
                        size="sm"
                        leftIcon={<Ionicons name="eye-outline" size={14} color={Palette.textInverse} />}
                        onPress={async () => {
                          if (rep.isImage) {
                            navigation.navigate('MyLabReports', {
                              reportId: rep.id,
                              bookingId: booking._id,
                            });
                            return;
                          }
                          try {
                            await markMobileReportViewed(rep.id);
                            const res = await openPdfReportWithNativeViewer(rep);
                            if (!res.openedNatively) {
                              setReportFallbackUrl(res.externalUrl);
                            }
                          } catch (e: any) {
                            toast.error(e?.response?.data?.message || e?.message || 'Unable to open report.');
                          }
                        }}
                      />
                      <Button
                        title="Download"
                        variant="secondary"
                        size="sm"
                        leftIcon={<Ionicons name="download-outline" size={14} color={Palette.primary} />}
                        onPress={async () => {
                          try {
                            const res = await downloadReportToDevice(rep, {
                              inline: false,
                              directory: 'document',
                            });
                            await markMobileReportViewed(rep.id);
                            toast.success(
                              res.savedLocally ? 'Report downloaded to device.' : 'Opened report link.'
                            );
                          } catch (e: any) {
                            toast.error(
                              e?.response?.data?.message || e?.message || 'Unable to download report.'
                            );
                          }
                        }}
                      />
                      <Button
                        title="Share"
                        variant="ghost"
                        size="sm"
                        leftIcon={<Ionicons name="share-social-outline" size={14} color={Palette.primary} />}
                        onPress={async () => {
                          try {
                            await shareDownloadedReport(rep);
                          } catch (e: any) {
                            toast.error(
                              e?.response?.data?.message || e?.message || 'Unable to share report.'
                            );
                          }
                        }}
                      />
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* 6.1. Provider Rating & Reviews */}
        {['COMPLETED', 'PAYMENT_PENDING', 'PAID'].includes(booking.status) && booking.providerId && (
          <View style={styles.card}>
            {submittedReview || booking.hasReview ? (
              <View>
                <View style={styles.reviewHeaderRow}>
                  <View style={styles.reviewStarBadge}>
                    <Ionicons name="star" size={15} color={Palette.warningText} />
                    <Text style={styles.reviewStarBadgeText}>
                      {submittedReview?.rating ? `${submittedReview.rating}.0` : 'Rated'}
                    </Text>
                  </View>
                  <Text style={styles.reviewSubmittedTitle}>Your Rating & Feedback</Text>
                  <Badge label="Submitted" variant="success" />
                </View>

                <View style={styles.starRowStatic}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                      key={star}
                      name={star <= (submittedReview?.rating || 5) ? 'star' : 'star-outline'}
                      size={22}
                      color={Palette.warning}
                    />
                  ))}
                </View>

                {submittedReview?.comment ? (
                  <Text style={styles.submittedCommentText}>"{submittedReview.comment}"</Text>
                ) : (
                  <Text style={styles.submittedCommentMuted}>
                    Rated {submittedReview?.rating ? `${submittedReview.rating} out of 5` : 'by you'} for care quality and professionalism.
                  </Text>
                )}
              </View>
            ) : (
              <View style={styles.rateSpecialistCard}>
                <View style={styles.rateSpecialistTop}>
                  <View style={styles.rateIconCircle}>
                    <Ionicons name="star" size={24} color={Palette.warningText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rateSpecialistTitle}>Rate Your Healthcare Specialist</Text>
                    <Text style={styles.rateSpecialistSubtitle}>
                      Share your experience with{' '}
                      <Text style={{ fontWeight: '700', color: Palette.text }}>
                        {typeof booking.providerId === 'object'
                          ? (booking.providerId as any)?.fullName
                          : 'your specialist'}
                      </Text>
                    </Text>
                  </View>
                </View>

                <Button
                  title="Leave 1-5 Star Rating & Review"
                  variant="primary"
                  size="md"
                  leftIcon={<Ionicons name="star" size={17} color={Palette.textInverse} />}
                  onPress={() => setReviewModalVisible(true)}
                  fullWidth
                />
              </View>
            )}
          </View>
        )}

        {/* 7. OTP Display */}
        {otpCode && ['ACCEPTED', 'IN_PROGRESS'].includes(booking.status) && (
          <View style={styles.otpCard}>
            <Ionicons name="key" size={28} color={Palette.warningText} />
            <View style={{ flex: 1 }}>
              <Text style={styles.otpTitle}>Service Verification OTP</Text>
              <Text style={styles.otpValue}>{otpCode}</Text>
              <Text style={styles.otpDesc}>
                Share this 4-digit code with the specialist when they arrive
              </Text>
            </View>
          </View>
        )}

        {/* Patient & Location */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Patient & Visit Location</Text>
          <View style={styles.itemRow}>
            <Ionicons name="person" size={18} color={Palette.primary} />
            <Text style={styles.itemText}>{patientName}</Text>
          </View>
          {booking.bookingFor && (
            <View style={styles.itemRow}>
              <Ionicons name="people" size={18} color={Palette.primary} />
              <Text style={styles.itemText}>
                Booking For:{' '}
                {booking.bookingFor === 'SELF'
                  ? 'Myself'
                  : 'Someone Else (Family Member / Other Person)'}
              </Text>
            </View>
          )}
          {booking.patientType && (
            <View style={styles.itemRow}>
              <Ionicons name="medical" size={18} color={Palette.info} />
              <Text style={styles.itemText}>Patient Profile: {patientTypeLabel}</Text>
            </View>
          )}
          {booking.preferredProviderGender && booking.preferredProviderGender !== 'NO_PREFERENCE' && (
            <View style={styles.itemRow}>
              <Ionicons name="shield-checkmark" size={18} color={Palette.successText} />
              <Text style={styles.itemText}>
                Preference:{' '}
                {booking.preferredProviderGender === 'FEMALE'
                  ? 'Female Specialist Requested'
                  : 'Male Specialist Requested'}
              </Text>
            </View>
          )}
          <View style={styles.itemRow}>
            <Ionicons name="call" size={18} color={Palette.primary} />
            <Text style={styles.itemText}>{patientPhone}</Text>
          </View>
          <View style={styles.itemRow}>
            <Ionicons name="location" size={18} color={Palette.primary} />
            <Text style={styles.itemText}>
              {addressLine}, {cityPincode}
            </Text>
          </View>
          {booking.notes ? (
            <View style={styles.itemRow}>
              <Ionicons name="document-text" size={18} color={Palette.textMuted} />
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
          {(booking.pricing?.visitCharges !== undefined ||
            (booking.pricing as any)?.homeCollectionFee !== undefined) && (
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>Visiting / Collection Charge</Text>
              <Text
                style={[
                  styles.billingValue,
                  (booking.pricing?.visitCharges === 0 ||
                    (booking.pricing as any)?.visitChargeType === 'FREE') && {
                    color: Palette.successText,
                    fontWeight: '800',
                  },
                ]}
              >
                {booking.pricing?.visitCharges === 0 ||
                (booking.pricing as any)?.visitChargeType === 'FREE'
                  ? 'FREE (₹0)'
                  : `₹${
                      booking.pricing?.visitCharges ||
                      (booking.pricing as any)?.homeCollectionFee ||
                      30
                    }`}
              </Text>
            </View>
          )}
          {booking.pricing?.discountFee ? (
            <View style={styles.billingRow}>
              <Text style={[styles.billingLabel, { color: Palette.successText }]}>Discount</Text>
              <Text style={[styles.billingValue, { color: Palette.successText }]}>
                -₹{booking.pricing.discountFee}
              </Text>
            </View>
          ) : null}
          <View style={[styles.billingRow, styles.billingTotalRow]}>
            <Text style={styles.billingTotalLabel}>Total Payable Amount</Text>
            <Text style={styles.billingTotalValue}>₹{totalPrice}</Text>
          </View>

          {booking.status === 'PAYMENT_PENDING' && (
            <View style={{ marginTop: Spacing[3] }}>
              <Button
                title={`Pay ₹${totalPrice} Now`}
                variant="primary"
                size="md"
                onPress={() => setPaymentModalVisible(true)}
                fullWidth
              />
            </View>
          )}
        </View>

        {/* Cancel button if applicable */}
        {['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED'].includes(booking.status) && (
          <Button
            title={booking.status === 'ACCEPTED' ? 'Cancel Booking' : 'Cancel Request'}
            variant="danger"
            size="lg"
            loading={cancelling}
            leftIcon={<Ionicons name="close-circle-outline" size={18} color={Palette.textInverse} />}
            onPress={handleOpenCancelModal}
            fullWidth
          />
        )}

        {/* Rejected Banner */}
        {booking.status === 'REJECTED' && (
          <View style={styles.rejectedDetailCard}>
            <View style={styles.rejectedDetailTop}>
              <View style={styles.rejectedIconCircle}>
                <Ionicons name="close-circle" size={26} color={Palette.dangerText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rejectedDetailTitle}>Request Rejected</Text>
                <Text style={styles.rejectedDetailSub}>
                  {typeof booking.providerId === 'object' && (booking.providerId as any)?.fullName
                    ? `${(booking.providerId as any).fullName} rejected your booking request.`
                    : 'Specialist rejected your booking request.'}
                </Text>
                {booking.rejectionReason ? (
                  <Text style={styles.rejectionReasonNote}>Reason: "{booking.rejectionReason}"</Text>
                ) : null}
              </View>
            </View>

            <Text style={styles.rejectedPromptText}>Choose next step</Text>

            <View style={styles.rejectedActionCol}>
              <Button
                title="Find Available Provider (5 KM)"
                variant="primary"
                size="md"
                leftIcon={<Ionicons name="search" size={17} color={Palette.textInverse} />}
                onPress={() => {
                  const srv = typeof booking.serviceId === 'object' ? booking.serviceId : undefined;
                  const rejectedProvId =
                    typeof booking.providerId === 'object'
                      ? (booking.providerId as any)?._id
                      : booking.providerId;
                  navigation.navigate('BookService', {
                    service: srv,
                    prefilledAddress: booking.serviceAddress || booking.address,
                    excludeProviderIds: rejectedProvId ? [rejectedProvId] : [],
                  });
                }}
                fullWidth
              />

              <Button
                title="Choose From Previously Booked"
                variant="secondary"
                size="md"
                leftIcon={<Ionicons name="time" size={17} color={Palette.text} />}
                onPress={() => setPreviousModalVisible(true)}
                fullWidth
              />
            </View>
          </View>
        )}

        {/* Cancelled Banner */}
        {booking.status === 'CANCELLED' && (
          <>
            <View style={styles.cancelledDetailCard}>
              <Ionicons name="close-circle" size={26} color={Palette.dangerText} />
              <View style={{ flex: 1, marginLeft: Spacing[3] }}>
                <Text style={styles.cancelledDetailTitle}>Cancelled by Patient</Text>
                {booking.cancelledAt && (
                  <Text style={styles.cancelledDateText}>
                    Cancelled on: {new Date(booking.cancelledAt).toLocaleString()}
                  </Text>
                )}
                <Text style={styles.cancelledDetailSub}>
                  {booking.cancellationReason
                    ? `Reason: ${booking.cancellationReason}`
                    : 'This appointment was cancelled by you.'}
                </Text>
                <Text style={styles.zeroFeeText}>₹0 Cancellation Fee Charged</Text>
              </View>
            </View>

            <Button
              title="Book Again"
              variant="primary"
              size="lg"
              leftIcon={<Ionicons name="repeat" size={18} color={Palette.textInverse} />}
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
              fullWidth
            />
          </>
        )}

        {/* Completed Rebook */}
        {['COMPLETED', 'PAID'].includes(booking.status) && (
          <Button
            title={
              typeof booking.providerId === 'object' && (booking.providerId as any)?.fullName
                ? `Book Again with ${(booking.providerId as any).fullName}`
                : 'Book Again with this Specialist'
            }
            variant="primary"
            size="lg"
            leftIcon={<Ionicons name="repeat" size={18} color={Palette.textInverse} />}
            onPress={() => {
              const srv = typeof booking.serviceId === 'object' ? booking.serviceId : undefined;
              const provId =
                typeof booking.providerId === 'object'
                  ? (booking.providerId as any)?._id
                  : booking.providerId;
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
            fullWidth
          />
        )}
      </ScrollView>

      {/* Cancellation Confirmation & Reason Modal */}
      <Modal
        open={cancelModalVisible}
        onClose={() => {
          if (!cancelling) setCancelModalVisible(false);
        }}
        title="Cancel Appointment?"
        description="Review cancellation terms and choose a reason"
        footer={
          <View style={styles.cancelModalActions}>
            <View style={{ flex: 1 }}>
              <Button
                title="Keep Appointment"
                variant="secondary"
                size="md"
                onPress={() => setCancelModalVisible(false)}
                disabled={cancelling}
                fullWidth
              />
            </View>
            <View style={{ flex: 1.2 }}>
              <Button
                title="Cancel Appointment"
                variant="danger"
                size="md"
                loading={cancelling}
                onPress={handleConfirmCancellation}
                fullWidth
              />
            </View>
          </View>
        }
      >
        {cancelPreviewLoading ? (
          <SkeletonCard />
        ) : cancelPreview ? (
          <View
            style={[
              styles.previewCard,
              cancelPreview.canCancelNormally === false && styles.previewCardWarn,
            ]}
          >
            {cancelPreview.canCancelNormally === false ? (
              <View style={{ gap: Spacing[2] }}>
                <Text style={styles.previewWarnText}>{cancelPreview.blockReason}</Text>
                <Button
                  title="Report Non-Arrival / Raise Complaint"
                  variant="danger"
                  size="sm"
                  onPress={() => {
                    setCancelModalVisible(false);
                    navigation.navigate('ReportIssue', { reportType: 'PROVIDER_COMPLAINT' });
                  }}
                />
              </View>
            ) : (
              <View style={{ gap: Spacing[1] }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.previewLabel}>Cancellation Charge:</Text>
                  <Text
                    style={[
                      styles.previewVal,
                      {
                        color:
                          cancelPreview.cancellationCharge === 0
                            ? Palette.successText
                            : Palette.dangerText,
                      },
                    ]}
                  >
                    ₹{cancelPreview.cancellationCharge}
                    {cancelPreview.beforeProviderAcceptance ? ' (Free)' : ''}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.previewLabel}>Refund Eligibility:</Text>
                  <Text style={styles.previewVal}>
                    {cancelPreview.isPaidOnline
                      ? cancelPreview.refundEligible
                        ? `Eligible (₹${cancelPreview.refundAmount})`
                        : 'No refund'
                      : 'No advance paid (₹0 due)'}
                  </Text>
                </View>
                <Text style={styles.previewNotes}>{cancelPreview.policyNotes}</Text>
              </View>
            )}
          </View>
        ) : null}

        <Text style={styles.cancelReasonHeader}>Select a reason for cancellation:</Text>
        <View style={styles.reasonRadioList}>
          {CANCELLATION_REASONS.map((reason) => {
            const isSelected = selectedReason === reason;
            return (
              <TouchableOpacity
                key={reason}
                style={[styles.reasonRadioItem, isSelected && styles.reasonRadioItemSelected]}
                onPress={() => setSelectedReason(reason)}
                activeOpacity={0.7}
                disabled={cancelling}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                  {isSelected && <View style={styles.radioDot} />}
                </View>
                <Text style={[styles.reasonRadioText, isSelected && styles.reasonRadioTextSelected]}>
                  {reason}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {selectedReason === 'Other' && (
          <TextInput
            style={styles.otherReasonInput}
            placeholder="Enter your reason (optional)"
            placeholderTextColor={Palette.textSubtle}
            value={otherReasonText}
            onChangeText={setOtherReasonText}
            multiline
            numberOfLines={2}
            editable={!cancelling}
          />
        )}
      </Modal>

      {/* Payment Selection Modal */}
      <Modal
        open={paymentModalVisible}
        onClose={() => {
          if (!paying) setPaymentModalVisible(false);
        }}
        title="Choose Payment Method"
        description={`Complete payment for booking #${booking.bookingNumber || booking._id.slice(-6).toUpperCase()}`}
        footer={
          <Button
            title="Cancel"
            variant="ghost"
            onPress={() => setPaymentModalVisible(false)}
            disabled={paying}
            fullWidth
          />
        }
      >
        <View style={styles.modalAmountBox}>
          <Text style={styles.modalAmountLabel}>Total to Pay</Text>
          <Text style={styles.modalAmountValue}>₹{totalPrice}</Text>
        </View>

        <TouchableOpacity
          style={styles.paymentOptionCard}
          onPress={handleOnlinePayment}
          disabled={paying}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <View style={styles.paymentOptionIconWrap}>
            <Ionicons name="card" size={24} color={Palette.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2] }}>
              <Text style={styles.paymentOptionTitle}>Online UPI / Cards / Razorpay</Text>
              <Badge label="Instant" variant="success" />
            </View>
            <Text style={styles.paymentOptionDesc}>
              GPay, PhonePe, Paytm, Debit/Credit Card, NetBanking
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Palette.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.paymentOptionCard}
          onPress={() => setCashConfirmOpen(true)}
          disabled={paying}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <View style={[styles.paymentOptionIconWrap, { backgroundColor: Palette.successBg }]}>
            <Ionicons name="cash" size={24} color={Palette.successText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.paymentOptionTitle}>Pay Cash to Specialist</Text>
            <Text style={styles.paymentOptionDesc}>
              Handed over ₹{totalPrice} in cash directly to visiting staff
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Palette.textMuted} />
        </TouchableOpacity>
      </Modal>

      <ConfirmDialog
        open={cashConfirmOpen}
        onClose={() => {
          if (!paying) setCashConfirmOpen(false);
        }}
        onConfirm={handleCashPaymentConfirm}
        title="Confirm Cash Payment"
        message={`Did you pay ₹${totalPrice} in cash directly to the visiting specialist?`}
        confirmLabel="Confirm Cash Paid"
        cancelLabel="Cancel"
        loading={paying}
      />

      {/* Specialist Rating & Review Modal */}
      <Modal
        open={reviewModalVisible}
        onClose={() => {
          if (!submittingReview) setReviewModalVisible(false);
        }}
        title="Rate Your Specialist"
        description={
          typeof booking.providerId === 'object'
            ? (booking.providerId as any)?.fullName
            : 'Healthcare Specialist'
        }
        footer={
          <View style={styles.reviewModalActions}>
            <View style={{ flex: 1 }}>
              <Button
                title="Cancel"
                variant="secondary"
                size="md"
                onPress={() => setReviewModalVisible(false)}
                disabled={submittingReview}
                fullWidth
              />
            </View>
            <View style={{ flex: 1.5 }}>
              <Button
                title="Submit Review"
                variant="primary"
                size="md"
                loading={submittingReview}
                leftIcon={<Ionicons name="checkmark-circle" size={18} color={Palette.textInverse} />}
                onPress={handleSubmitReview}
                fullWidth
              />
            </View>
          </View>
        }
      >
        <View style={styles.starRowInteractive}>
          {[1, 2, 3, 4, 5].map((star) => (
            <TouchableOpacity
              key={star}
              onPress={() => setReviewRating(star)}
              activeOpacity={0.7}
              style={styles.starTouch}
              disabled={submittingReview}
              accessibilityRole="button"
              accessibilityLabel={`Rate ${star} out of 5 stars`}
            >
              <Ionicons
                name={star <= reviewRating ? 'star' : 'star-outline'}
                size={34}
                color={star <= reviewRating ? Palette.warning : Palette.borderStrong}
              />
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.ratingSentimentBadge}>
          <Text style={styles.ratingSentimentText}>
            {reviewRating}/5 —{' '}
            {reviewRating === 5
              ? 'Excellent Service'
              : reviewRating === 4
              ? 'Very Good'
              : reviewRating === 3
              ? 'Good Experience'
              : reviewRating === 2
              ? 'Fair'
              : 'Needs Improvement'}
          </Text>
        </View>

        <Text style={styles.reviewInputLabel}>Written Review / Feedback (Optional)</Text>
        <TextInput
          style={styles.reviewTextInput}
          placeholder="Describe punctuality, care quality, and specialist professionalism"
          placeholderTextColor={Palette.textSubtle}
          value={reviewComment}
          onChangeText={setReviewComment}
          multiline
          numberOfLines={3}
          maxLength={500}
          editable={!submittingReview}
        />
      </Modal>

      <Modal
        open={supportModalOpen}
        onClose={() => setSupportModalOpen(false)}
        title="Active Session Support"
        description="Urgent assistance during an active home visit"
        footer={
          <View style={{ gap: Spacing[2] }}>
            <Button
              title="Call Vitlojas Helpdesk"
              variant="primary"
              leftIcon={<Ionicons name="call-outline" size={18} color={Palette.textInverse} />}
              onPress={() => Linking.openURL('tel:+919876543210')}
              fullWidth
            />
            <Button
              title="Close"
              variant="secondary"
              onPress={() => setSupportModalOpen(false)}
              fullWidth
            />
          </View>
        }
      >
        <Text style={styles.supportText}>
          Call +91 98765 43210 or email support@vitlojas.com for urgent support regarding this
          session in progress.
        </Text>
      </Modal>

      <Modal
        open={Boolean(reportFallbackUrl)}
        onClose={() => setReportFallbackUrl(null)}
        title="Report Download Link"
        description="Open this link in your browser to view your pathology report."
        footer={
          <Button
            title="Close"
            variant="secondary"
            onPress={() => setReportFallbackUrl(null)}
            fullWidth
          />
        }
      >
        <Text selectable style={{ fontFamily: FontFamily, fontSize: FontSize.sm, color: Palette.primary }}>
          {reportFallbackUrl}
        </Text>
      </Modal>

      <PreviousProvidersModal
        visible={previousModalVisible}
        onClose={() => setPreviousModalVisible(false)}
        category={
          booking.serviceCategory ||
          (typeof booking.serviceCategoryId === 'object'
            ? (booking.serviceCategoryId as any)?.name
            : undefined)
        }
        excludeProviderIds={
          booking.providerId
            ? [
                typeof booking.providerId === 'object'
                  ? (booking.providerId as any)?._id
                  : booking.providerId,
              ]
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
                providerId:
                  (booking.providerId as any)._id ||
                  (booking.providerId as any).providerId ||
                  'specialist',
                fullName: (booking.providerId as any).fullName,
                photo: (booking.providerId as any).photo,
                rating: (booking.providerId as any).rating,
                reviewCount:
                  (booking.providerId as any).reviewsCount ||
                  (booking.providerId as any).reviewCount ||
                  0,
                experienceYears:
                  (booking.providerId as any).experience ||
                  (booking.providerId as any).experienceYears ||
                  0,
                qualification: (booking.providerId as any).qualification,
                bio: (booking.providerId as any).bio,
                specializations: (booking.providerId as any).specializations || [],
                servicesOffered: (booking.providerId as any).servicesOffered || [],
                category:
                  typeof booking.serviceCategoryId === 'object'
                    ? booking.serviceCategoryId
                    : { name: booking.serviceCategory },
                isAvailable: true,
              }
            : null
        }
        onClose={() => setShowProviderProfileModal(false)}
        showSelectButton={false}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  content: {
    padding: Spacing[4],
    gap: Spacing[3],
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing[6],
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  assignedCard: {
    borderColor: Palette.infoBorder,
    backgroundColor: Palette.infoBg,
  },
  assignedHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing[2],
    gap: Spacing[2],
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
  },
  bookingNumber: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
  },
  serviceName: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Palette.text,
    marginBottom: Spacing[1],
  },
  dateText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  otpCard: {
    backgroundColor: Palette.warningBg,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.warningBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
  },
  otpTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.warningText,
  },
  otpValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.text,
    letterSpacing: 4,
    marginVertical: 2,
  },
  otpDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  sectionHeader: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[3],
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    marginBottom: Spacing[2],
  },
  itemText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.text,
    flex: 1,
  },
  billingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing[2],
  },
  billingLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
  },
  billingValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  billingTotalRow: {
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingTop: Spacing[3],
    marginTop: Spacing[1],
  },
  billingTotalLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.text,
  },
  billingTotalValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Palette.primary,
  },
  paymentDueCard: {
    backgroundColor: Palette.warningBg,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.warningBorder,
  },
  searchingDetailCard: {
    backgroundColor: Palette.infoBg,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.infoBorder,
  },
  searchingDetailTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    marginBottom: Spacing[1],
  },
  searchingDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.info,
  },
  searchingDetailTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.infoText,
  },
  searchingDetailSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    marginBottom: Spacing[3],
  },
  openRadarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    borderTopWidth: 1,
    borderTopColor: Palette.infoBorder,
    paddingTop: Spacing[2],
  },
  openRadarBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  acceptedDetailCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.successBg,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.successBorder,
  },
  inProgressCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Palette.warningBg,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.warningBorder,
  },
  acceptedDetailTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.successText,
  },
  acceptedDetailSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  providerAvatarBox: {
    width: 52,
    height: 52,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  assignedAvatarBox: {
    width: 60,
    height: 60,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: Palette.primary,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  providerAvatarImg: {
    width: '100%',
    height: '100%',
  },
  providerNameText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  qualExpText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    fontWeight: '600',
    marginTop: Spacing[1],
  },
  labMetaText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.infoText,
    fontWeight: '700',
    marginTop: 2,
  },
  ratingValueText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.warningText,
    fontWeight: '700',
  },
  arrivalText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.primary,
    fontWeight: '700',
    marginTop: Spacing[1],
  },
  labSubSection: {
    marginBottom: Spacing[3],
    paddingBottom: Spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  labTitleText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  labSubText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  providerPhoneText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  staffStatusText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.successText,
    marginTop: Spacing[1],
  },
  pendingStaffBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[3],
    borderRadius: Radius.sm,
  },
  pendingStaffText: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  orderedTestRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing[3],
  },
  orderedTestRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  orderedTestTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  orderedTestSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  orderedTestPrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: Palette.primary,
  },
  reportItemBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    marginBottom: Spacing[2],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  reportItemTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  reportItemMeta: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  paymentDueTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    marginBottom: Spacing[3],
  },
  paymentDueIconBg: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Palette.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paymentDueTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.warningText,
  },
  paymentDueSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.warningText,
    marginTop: 2,
    lineHeight: 18,
  },
  paymentDueAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[3],
    marginBottom: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.warningBorder,
  },
  paymentDueAmountLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.textMuted,
  },
  paymentDueAmountValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Palette.text,
  },
  paidCard: {
    backgroundColor: Palette.successBg,
    borderRadius: Radius.md,
    padding: Spacing[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.successBorder,
  },
  paidTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.successText,
  },
  paidSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    marginTop: 2,
  },
  modalAmountBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Palette.primaryLight,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[3],
    marginBottom: Spacing[3],
  },
  modalAmountLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
  },
  modalAmountValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.primary,
  },
  paymentOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    marginBottom: Spacing[2],
  },
  paymentOptionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paymentOptionTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  paymentOptionDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  cancelledDetailCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.dangerBg,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.dangerBorder,
  },
  cancelledDetailTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.dangerText,
  },
  cancelledDateText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.dangerText,
    marginTop: 2,
    fontWeight: '600',
  },
  cancelledDetailSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    marginTop: 2,
  },
  zeroFeeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    fontWeight: '700',
    marginTop: Spacing[1],
  },
  previewCard: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    marginBottom: Spacing[3],
  },
  previewCardWarn: {
    backgroundColor: Palette.warningBg,
    borderColor: Palette.warningBorder,
  },
  previewWarnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.warningText,
    lineHeight: 18,
    fontWeight: '600',
  },
  previewLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  previewVal: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.text,
  },
  previewNotes: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: Spacing[1],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingTop: Spacing[1],
  },
  cancelReasonHeader: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[2],
  },
  reasonRadioList: {
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  reasonRadioItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    paddingVertical: Spacing[2],
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surfaceSubtle,
  },
  reasonRadioItemSelected: {
    borderColor: Palette.danger,
    backgroundColor: Palette.dangerBg,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: Palette.borderStrong,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing[3],
  },
  radioCircleSelected: {
    borderColor: Palette.danger,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: Radius.full,
    backgroundColor: Palette.danger,
  },
  reasonRadioText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    fontWeight: '600',
    flex: 1,
  },
  reasonRadioTextSelected: {
    color: Palette.dangerText,
    fontWeight: '700',
  },
  otherReasonInput: {
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    backgroundColor: Palette.surface,
    minHeight: 60,
    textAlignVertical: 'top',
    marginBottom: Spacing[3],
  },
  cancelModalActions: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
  rateSpecialistCard: {
    paddingVertical: Spacing[1],
  },
  rateSpecialistTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    marginBottom: Spacing[3],
  },
  rateIconCircle: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Palette.warningBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateSpecialistTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  rateSpecialistSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  reviewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing[2],
  },
  reviewStarBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    backgroundColor: Palette.warningBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
  },
  reviewStarBadgeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '800',
    color: Palette.warningText,
  },
  reviewSubmittedTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
    flex: 1,
    marginLeft: Spacing[2],
  },
  starRowStatic: {
    flexDirection: 'row',
    gap: Spacing[1],
    marginBottom: Spacing[2],
  },
  submittedCommentText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontStyle: 'italic',
    color: Palette.text,
    lineHeight: 20,
  },
  submittedCommentMuted: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  starRowInteractive: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing[2],
    marginVertical: Spacing[2],
  },
  starTouch: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingSentimentBadge: {
    alignSelf: 'center',
    backgroundColor: Palette.surfaceSubtle,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[1],
    borderRadius: Radius.full,
    marginBottom: Spacing[3],
  },
  ratingSentimentText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textSecondary,
  },
  reviewInputLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
    marginBottom: Spacing[2],
  },
  reviewTextInput: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    minHeight: 84,
    textAlignVertical: 'top',
  },
  reviewModalActions: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
  otpBannerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    borderRadius: Radius.sm,
    paddingVertical: Spacing[2],
    paddingHorizontal: Spacing[3],
    marginTop: Spacing[2],
    gap: Spacing[2],
  },
  otpBannerLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.successText,
  },
  otpBannerDigits: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.successText,
    letterSpacing: 2,
  },
  rejectedDetailCard: {
    backgroundColor: Palette.dangerBg,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.dangerBorder,
  },
  rejectedDetailTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing[3],
  },
  rejectedIconCircle: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Palette.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rejectedDetailTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.dangerText,
  },
  rejectedDetailSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    marginTop: 2,
    lineHeight: 20,
  },
  rejectionReasonNote: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontStyle: 'italic',
    color: Palette.dangerText,
    marginTop: Spacing[1],
  },
  rejectedPromptText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
    marginTop: Spacing[3],
    marginBottom: Spacing[2],
  },
  rejectedActionCol: {
    gap: Spacing[2],
  },
  supportText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    lineHeight: 20,
  },
});
