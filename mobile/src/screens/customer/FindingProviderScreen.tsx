import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  BackHandler,
  ScrollView,
  Image,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import api from '../../api/client';
import { LiveTrackingMap } from '../../components/common/LiveTrackingMap';
import { useLiveLocationTracking } from '../../hooks/useLiveLocationTracking';
import { PreviousProvidersModal } from '../../components/common/PreviousProvidersModal';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { ProviderProfileModal } from '../../components/common/ProviderProfileModal';

export const FindingProviderScreen: React.FC<{ route: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const { bookingId } = route.params || {};

  const [booking, setBooking] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [nearbyCount, setNearbyCount] = useState<number>(route.params?.initialNearbyCount || 0);
  const [isAccepted, setIsAccepted] = useState(false);
  const [providerDetails, setProviderDetails] = useState<any>(null);
  const [showAcceptedProfileModal, setShowAcceptedProfileModal] = useState(false);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  // Dedicated Rejection and Previous Provider selection states
  const [isRejected, setIsRejected] = useState(false);
  const [rejectionInfo, setRejectionInfo] = useState<{
    providerName: string;
    providerPhoto?: string;
    categoryName?: string;
    reason?: string;
    providerId?: string;
  } | null>(null);
  const [previousModalVisible, setPreviousModalVisible] = useState(false);
  const [excludedProviderIds, setExcludedProviderIds] = useState<string[]>(
    route.params?.excludeProviderIds || []
  );

  const liveTracking = useLiveLocationTracking({
    bookingId,
    userRole: 'CUSTOMER',
    initialStatus: isAccepted ? 'ACCEPTED' : (booking?.status || 'SEARCHING'),
    enabled: isAccepted || booking?.status === 'ACCEPTED',
  });

  // Animation values for radar pulses
  const pulseAnim1 = useRef(new Animated.Value(0)).current;
  const pulseAnim2 = useRef(new Animated.Value(0)).current;
  const pulseAnim3 = useRef(new Animated.Value(0)).current;

  // Start smooth radar pulse animation loop
  useEffect(() => {
    const createPulse = (anim: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: 2400,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      );
    };

    const anim1 = createPulse(pulseAnim1, 0);
    const anim2 = createPulse(pulseAnim2, 800);
    const anim3 = createPulse(pulseAnim3, 1600);

    anim1.start();
    anim2.start();
    anim3.start();

    return () => {
      anim1.stop();
      anim2.stop();
      anim3.stop();
    };
  }, []);

  // Safe Back navigation: do NOT cancel the request
  const handleSafeBack = useCallback(() => {
    navigation.navigate('HomeTab');
  }, [navigation]);

  // Android hardware back handler: prevent cancelling booking on back
  useEffect(() => {
    const backAction = () => {
      handleSafeBack();
      return true; // handled
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [handleSafeBack]);

  // Polling function for real-time live status updates
  const pollStatus = async () => {
    if (!bookingId) return;
    try {
      const res = await api.get(`/bookings/${bookingId}/live-status`);
      if (res.data.success && res.data.booking) {
        const b = res.data.booking;
        setBooking(b);
        if (b.nearbyProviderCount !== undefined) {
          setNearbyCount(b.nearbyProviderCount);
        }

        // Check if a provider has accepted or started service
        if (['IN_PROGRESS', 'PAYMENT_PENDING', 'COMPLETED', 'PAID'].includes(b.status)) {
          navigation.replace('MyBookingsTab', {
            screen: 'BookingDetail',
            params: { bookingId },
          });
          return;
        }

        if (b.status === 'ACCEPTED') {
          setIsAccepted(true);
          if (b.assignedProvider) {
            setProviderDetails(b.assignedProvider);
          }
        } else if (b.status === 'REJECTED' || b.status === 'NO_PROVIDER_FOUND') {
          setIsRejected(true);
          const provName =
            b.assignedProvider?.fullName ||
            b.providerId?.fullName ||
            route.params?.providerName ||
            'Healthcare Provider';
          const provId =
            b.assignedProvider?._id ||
            b.providerId?._id ||
            b.assignedProvider ||
            b.providerId;
          const rejReason =
            b.rejectionReason ||
            (b.status === 'NO_PROVIDER_FOUND'
              ? 'No nearby providers accepted the request'
              : 'Provider declined your booking request');
          setRejectionInfo({
            providerName: provName,
            providerPhoto: b.assignedProvider?.photo || b.providerId?.photo,
            categoryName: b.serviceCategoryId?.name || route.params?.categoryName,
            reason: rejReason,
            providerId: provId ? provId.toString() : undefined,
          });
          if (provId) {
            setExcludedProviderIds((prev) => [
              ...new Set([...prev, provId.toString()]),
            ]);
          }
        } else if (b.status === 'CANCELLED') {
          Alert.alert('Request Cancelled', 'This booking request has been cancelled.', [
            { text: 'OK', onPress: () => navigation.navigate('HomeTab') },
          ]);
        }
      }
    } catch (err: any) {
      console.warn('Polling error on finding provider:', err.message);
    } finally {
      setLoading(false);
    }
  };

  // Setup interval for polling every 3 seconds
  useEffect(() => {
    pollStatus();
    const interval = setInterval(pollStatus, 3000);
    return () => clearInterval(interval);
  }, [bookingId]);

  // Real-time socket event for instant booking rejection
  useEffect(() => {
    let socket: any;
    try {
      const { getSocket } = require('../../api/socket');
      socket = getSocket();
      if (socket && bookingId) {
        socket.emit('booking:join', { bookingId });
        socket.on('booking:rejected', (data: any) => {
          setIsRejected(true);
          setRejectionInfo((prev) => ({
            providerName: data?.providerName || prev?.providerName || 'Healthcare Provider',
            reason: data?.reason || 'Provider declined request',
            providerId: data?.rejectedBy || prev?.providerId,
          }));
          if (data?.rejectedBy) {
            setExcludedProviderIds((prev) => [...new Set([...prev, data.rejectedBy.toString()])]);
          }
        });
      }
    } catch (_) {}
    return () => {
      if (socket && bookingId) {
        socket.off('booking:rejected');
      }
    };
  }, [bookingId]);

  // Cancel Request Action
  const handleConfirmCancel = async () => {
    if (!bookingId) return;
    setCancelling(true);
    try {
      const res = await api.patch(`/bookings/${bookingId}/cancel`, {
        cancellationReason: isAccepted
          ? 'Cancelled by patient after provider accepted'
          : 'Cancelled by patient during search',
        reason: isAccepted
          ? 'Cancelled by patient after provider accepted'
          : 'Cancelled by patient during search',
      });
      setShowCancelModal(false);
      if (res.data.success) {
        Alert.alert(
          isAccepted ? 'Booking Cancelled' : 'Request Cancelled',
          'Your booking request has been cancelled.',
          [
            {
              text: 'Return to Home',
              onPress: () => navigation.navigate('HomeTab'),
            },
            {
              text: 'Book Again',
              onPress: () => navigation.navigate('HomeTab', { screen: 'HomeScreen' }),
            },
          ]
        );
      } else {
        Alert.alert('Notice', res.data.message || 'Could not cancel request');
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Could not cancel request');
    } finally {
      setCancelling(false);
    }
  };

  const serviceTitle =
    booking?.serviceId?.name ||
    booking?.serviceCategoryId?.name ||
    route.params?.serviceName ||
    'Home Healthcare Visit';

  const categoryTitle =
    booking?.serviceCategoryId?.name ||
    route.params?.categoryName ||
    'Healthcare Service';

  const addressText =
    booking?.serviceAddress?.addressLine1 ||
    route.params?.addressText ||
    'Home Visit Address';

  const cityText =
    booking?.serviceAddress?.city ||
    route.params?.city ||
    'Indore';

  const displayPrice =
    booking?.pricing?.totalAmount ||
    route.params?.totalAmount ||
    450;

  const bookingCode =
    booking?.bookingNumber ||
    (booking?._id ? `#${booking._id.slice(-6).toUpperCase()}` : '#SEARCHING');

  const waitingHeadline = (() => {
    const cat = categoryTitle.toLowerCase();
    if (cat.includes('lab') || cat.includes('diagnostic')) {
      return 'Finding a Laboratory Test Specialist near you';
    } else if (cat.includes('physio')) {
      return 'Finding nearby Physiotherapy providers';
    } else if (cat.includes('occupational')) {
      return 'Finding Occupational Therapy providers';
    } else if (cat.includes('elder') || cat.includes('adult')) {
      return 'Finding Elder Care providers';
    }
    return `Finding nearby ${categoryTitle} providers`;
  })();

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleSafeBack}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textMain} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.headerTitle}>
            {isAccepted ? 'Provider Assigned' : 'Finding Healthcare Provider'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {isAccepted ? 'Request accepted by provider' : '5 KM Search Radius'}
          </Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {isRejected ? (
          <View style={styles.rejectedContainer}>
            <View style={styles.rejectedCard}>
              <View style={styles.rejectedIconBox}>
                <Ionicons name="close-circle" size={54} color={Colors.danger} />
              </View>

              <View style={styles.rejectedBadge}>
                <Text style={styles.rejectedBadgeText}>❌ Request Rejected</Text>
              </View>

              <Text style={styles.rejectedMainTitle}>
                {rejectionInfo?.providerName || 'Healthcare Provider'} has rejected your booking request.
              </Text>

              <Text style={styles.rejectedSubtitle}>
                {categoryTitle} • {serviceTitle}
              </Text>

              {rejectionInfo?.reason ? (
                <View style={styles.reasonCard}>
                  <Text style={styles.reasonLabel}>Provider Note:</Text>
                  <Text style={styles.reasonValue}>"{rejectionInfo.reason}"</Text>
                </View>
              ) : null}

              <View style={styles.actionDivider} />

              <Text style={styles.whatNextTitle}>What would you like to do?</Text>

              {/* Option 1: Find Available Provider (5 KM) */}
              <TouchableOpacity
                style={styles.findAvailableBtn}
                onPress={() => {
                  navigation.navigate('BookService', {
                    service: booking?.serviceId || { name: serviceTitle },
                    category: booking?.serviceCategoryId,
                    categoryId: (booking?.serviceCategoryId as any)?._id || booking?.serviceCategoryId,
                    serviceId: (booking?.serviceId as any)?._id || booking?.serviceId,
                    excludeProviderIds: excludedProviderIds,
                    rebookedFromBookingId: bookingId,
                    autoSearchAvailable: true,
                    bookingFor: booking?.bookingFor,
                    patientType: booking?.patientType,
                    preferredProviderGender: booking?.preferredProviderGender,
                  });
                }}
                activeOpacity={0.88}
              >
                <View style={styles.optionIconCircleGreen}>
                  <Ionicons name="locate" size={20} color="#ffffff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.findAvailableBtnTitle}>Find Available Provider</Text>
                  <Text style={styles.findAvailableBtnSub}>
                    Search verified available providers within 5 KM
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#ffffff" />
              </TouchableOpacity>

              {/* Option 2: Choose From Previously Booked */}
              <TouchableOpacity
                style={styles.choosePreviousBtn}
                onPress={() => setPreviousModalVisible(true)}
                activeOpacity={0.88}
              >
                <View style={styles.optionIconCircleBlue}>
                  <Ionicons name="repeat" size={20} color={Colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.choosePreviousBtnTitle}>Choose From Previously Booked</Text>
                  <Text style={styles.choosePreviousBtnSub}>
                    Pick from your verified past specialists
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
              </TouchableOpacity>
            </View>
          </View>
        ) : !isAccepted ? (
          <>
            {/* Animated Radar Pulse Searching Graphic */}
            <View style={styles.radarContainer}>
              <Animated.View
                style={[
                  styles.pulseRing,
                  {
                    transform: [
                      {
                        scale: pulseAnim1.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 2.6],
                        }),
                      },
                    ],
                    opacity: pulseAnim1.interpolate({
                      inputRange: [0, 0.7, 1],
                      outputRange: [0.6, 0.2, 0],
                    }),
                  },
                ]}
              />
              <Animated.View
                style={[
                  styles.pulseRing,
                  {
                    transform: [
                      {
                        scale: pulseAnim2.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 2.6],
                        }),
                      },
                    ],
                    opacity: pulseAnim2.interpolate({
                      inputRange: [0, 0.7, 1],
                      outputRange: [0.6, 0.2, 0],
                    }),
                  },
                ]}
              />
              <Animated.View
                style={[
                  styles.pulseRing,
                  {
                    transform: [
                      {
                        scale: pulseAnim3.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 2.6],
                        }),
                      },
                    ],
                    opacity: pulseAnim3.interpolate({
                      inputRange: [0, 0.7, 1],
                      outputRange: [0.6, 0.2, 0],
                    }),
                  },
                ]}
              />

              <View style={styles.radarCenterCircle}>
                <Ionicons name="fitness" size={38} color="#ffffff" />
              </View>
            </View>

            {/* Headline and Status */}
            <View style={styles.statusSection}>
              <Text style={styles.mainHeadline}>{waitingHeadline}</Text>
              <Text style={styles.subHeadline}>
                Searching for nearby verified providers within 5 KM...
              </Text>
              <View style={styles.radiusBadge}>
                <Ionicons name="location-outline" size={14} color="#0284c7" />
                <Text style={styles.radiusBadgeText}>Approx. 5 KM Search Radius</Text>
              </View>
            </View>

            {/* Live Stats Row (Nearby Provider Status Card) */}
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <View style={styles.statIconBox}>
                  <Ionicons name="people" size={20} color={Colors.primary} />
                </View>
                <Text style={styles.statNumber}>{nearbyCount > 0 ? nearbyCount : 1}</Text>
                <Text style={styles.statLabel}>Nearby Providers</Text>
                <Text style={styles.statSub}>Verified in 5 KM</Text>
              </View>

              <View style={styles.statCard}>
                <View style={[styles.statIconBox, { backgroundColor: '#fef3c7' }]}>
                  <Ionicons name="time" size={20} color="#d97706" />
                </View>
                <View style={styles.liveDotRow}>
                  <View style={styles.liveGreenDot} />
                  <Text style={styles.statNumberText}>Searching...</Text>
                </View>
                <Text style={styles.statLabel}>Request Status</Text>
                <Text style={styles.statSub}>Broadcasting</Text>
              </View>
            </View>

            {/* Cancel Request Button — below nearby-provider status card and above payment protection info */}
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setShowCancelModal(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="close-circle-outline" size={18} color={Colors.danger} />
              <Text style={styles.cancelButtonText}>Cancel Request</Text>
            </TouchableOpacity>

            {/* Post-Service Payment Protection Information */}
            <View style={styles.noticeBox}>
              <Ionicons name="shield-checkmark" size={18} color="#059669" />
              <Text style={styles.noticeText}>
                🛡️ Post-Service Payment Protection: No upfront payment required. You only pay after your specialist completes the service session.
              </Text>
            </View>

            {/* Booking Details Card */}
            <View style={styles.detailsCard}>
              <View style={styles.detailsHeader}>
                <View>
                  <Text style={styles.requestNumber}>{bookingCode}</Text>
                  <Text style={styles.serviceName}>{serviceTitle}</Text>
                  <Text style={styles.categoryName}>{categoryTitle}</Text>
                </View>
                <View style={styles.amountPill}>
                  <Text style={styles.amountText}>₹{displayPrice}</Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <Ionicons name="location" size={18} color={Colors.primary} style={styles.infoIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Visit Location</Text>
                  <Text style={styles.infoValue}>{addressText}, {cityText}</Text>
                </View>
              </View>

              {booking?.bookingDate ? (
                <View style={[styles.infoRow, { marginTop: 10 }]}>
                  <Ionicons name="calendar" size={18} color={Colors.primary} style={styles.infoIcon} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoLabel}>Appointment Time</Text>
                    <Text style={styles.infoValue}>
                      {new Date(booking.bookingDate).toDateString()} • {booking.timeSlot?.startTime || 'Day slot'}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          </>
        ) : (
          /* Provider Found State */
          <View style={styles.acceptedContainer}>
            <View style={styles.successIconCircle}>
              <Ionicons name="checkmark" size={48} color="#ffffff" />
            </View>

            <Text style={styles.acceptedHeadline}>Provider Found! ✓</Text>
            <Text style={styles.acceptedSubtitle}>
              Your healthcare provider has accepted your request.
            </Text>

            {/* Provider Profile Card */}
            <View style={styles.providerCard}>
              <View style={styles.providerAvatarCircle}>
                {providerDetails?.photo && !avatarLoadFailed ? (
                  <Image
                    source={{ uri: getProviderPhotoUrl(providerDetails.photo) }}
                    style={styles.providerAvatar}
                    resizeMode="cover"
                    onError={() => setAvatarLoadFailed(true)}
                  />
                ) : (
                  <Ionicons name="person" size={32} color={Colors.primary} />
                )}
              </View>

              <View style={{ flex: 1, marginLeft: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={styles.providerName}>
                    {providerDetails?.fullName || 'Assigned Healthcare Specialist'}
                  </Text>
                  {providerDetails?.rating && (
                    <View style={styles.ratingBadgeSm}>
                      <Ionicons name="star" size={12} color="#f59e0b" />
                      <Text style={styles.ratingBadgeSmText}>
                        {Number(providerDetails.rating).toFixed(1)}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.verifiedBadge}>
                  <Ionicons name="shield-checkmark" size={12} color="#15803d" />
                  <Text style={styles.verifiedBadgeText}>Verified Specialist ✓</Text>
                </View>
                {providerDetails?.qualification ? (
                  <Text style={styles.providerDegree}>{providerDetails.qualification}</Text>
                ) : null}

                <TouchableOpacity
                  style={styles.viewAcceptedProfileBtn}
                  onPress={() => setShowAcceptedProfileModal(true)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="eye-outline" size={14} color={Colors.primary} />
                  <Text style={styles.viewAcceptedProfileText}>View Profile</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Live Real-time Tracking Map & Contact Card */}
            <LiveTrackingMap
              userRole="CUSTOMER"
              bookingId={bookingId}
              bookingStatus={booking?.status || 'ACCEPTED'}
              providerLocation={liveTracking.otherLocation}
              destinationAddress={booking?.serviceAddress}
              distanceFormatted={liveTracking.distanceFormatted}
              distanceMeters={liveTracking.distanceMeters}
              connectionStatus={liveTracking.connectionStatus}
              lastUpdatedAt={liveTracking.lastUpdatedAt}
              isStale={liveTracking.isStale}
              contactName={liveTracking.contact?.name || providerDetails?.fullName}
              contactPhone={liveTracking.contact?.phone || providerDetails?.phone}
              contactCarePulseId={liveTracking.contact?.carePulseId || providerDetails?.carePulseId}
              contactPhoto={liveTracking.contact?.photo || providerDetails?.photo}
              contactRating={liveTracking.contact?.rating || 4.9}
              locationPermissionDenied={liveTracking.permissionDenied}
              onRequestPermission={liveTracking.requestPermission}
            />

            {/* Start OTP Display */}
            {booking?.serviceOtp ? (
              <View style={styles.findingOtpCard}>
                <Ionicons name="key" size={20} color="#047857" />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.findingOtpLabel}>START SERVICE OTP</Text>
                  <Text style={styles.findingOtpDesc}>Share this code with the specialist when they arrive</Text>
                </View>
                <Text style={styles.findingOtpCode}>{booking.serviceOtp}</Text>
              </View>
            ) : null}

            {/* Summary Details */}
            <View style={styles.detailsCard}>
              <View style={styles.detailsHeader}>
                <View>
                  <Text style={styles.serviceName}>{serviceTitle}</Text>
                  <Text style={styles.categoryName}>{categoryTitle}</Text>
                </View>
                <View style={styles.amountPill}>
                  <Text style={styles.amountText}>₹{displayPrice}</Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <Ionicons name="location" size={18} color={Colors.primary} style={styles.infoIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Visit Address</Text>
                  <Text style={styles.infoValue}>{addressText}, {cityText}</Text>
                </View>
              </View>
            </View>

            {/* Action Button: View Appointment */}
            <TouchableOpacity
              style={styles.viewAppointmentBtn}
              onPress={() => {
                navigation.navigate('MyBookingsTab', {
                  screen: 'BookingDetail',
                  params: { bookingId },
                });
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.viewAppointmentBtnText}>View Appointment Details</Text>
              <Ionicons name="arrow-forward" size={18} color="#ffffff" style={{ marginLeft: 6 }} />
            </TouchableOpacity>

            {/* Cancel Booking Button for Accepted Booking */}
            <TouchableOpacity
              style={[styles.cancelButton, { marginTop: 12 }]}
              onPress={() => setShowCancelModal(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="close-circle-outline" size={18} color={Colors.danger} />
              <Text style={styles.cancelButtonText}>Cancel Booking</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* CANCEL CONFIRMATION MODAL */}
      <Modal
        visible={showCancelModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCancelModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconBox}>
              <Ionicons name="alert-circle-outline" size={32} color={Colors.danger} />
            </View>
            <Text style={styles.modalTitle}>
              {isAccepted ? 'Cancel Booking?' : 'Cancel Request?'}
            </Text>
            <Text style={styles.modalMessage}>
              {isAccepted
                ? 'Are you sure you want to cancel this booking? The assigned specialist will be notified immediately.'
                : 'Are you sure you want to cancel this request? Nearby healthcare specialists are currently being notified.'}
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.keepSearchingBtn}
                onPress={() => setShowCancelModal(false)}
                disabled={cancelling}
              >
                <Text style={styles.keepSearchingText}>
                  {isAccepted ? 'Keep Booking' : 'Keep Request'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={handleConfirmCancel}
                disabled={cancelling}
              >
                {cancelling ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.confirmCancelText}>
                    {isAccepted ? 'Yes, Cancel Booking' : 'Yes, Cancel Request'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* CHOOSE FROM PREVIOUSLY BOOKED PROFESSIONALS MODAL */}
      <PreviousProvidersModal
        visible={previousModalVisible}
        onClose={() => setPreviousModalVisible(false)}
        categoryId={(booking?.serviceCategoryId as any)?._id || booking?.serviceCategoryId}
        serviceId={(booking?.serviceId as any)?._id || booking?.serviceId}
        categoryName={categoryTitle}
        excludeProviderIds={excludedProviderIds}
        latitude={booking?.serviceAddress?.latitude}
        longitude={booking?.serviceAddress?.longitude}
        city={cityText}
        onSelectProvider={(prov) => {
          navigation.navigate('BookService', {
            service: booking?.serviceId || { name: serviceTitle },
            preferredProvider: prov,
            providerId: prov.providerId,
            preselectedProviderId: prov.providerId,
            excludeProviderIds: excludedProviderIds,
            rebookedFromBookingId: bookingId,
            bookingFor: booking?.bookingFor,
            patientType: booking?.patientType,
            preferredProviderGender: booking?.preferredProviderGender,
          });
        }}
      />

      <ProviderProfileModal
        visible={showAcceptedProfileModal}
        provider={
          providerDetails
            ? {
                providerId: providerDetails._id || providerDetails.providerId || 'accepted-provider',
                fullName: providerDetails.fullName,
                photo: providerDetails.photo,
                rating: providerDetails.rating,
                reviewCount: providerDetails.reviewsCount || providerDetails.reviewCount || 0,
                experienceYears: providerDetails.experienceYears || providerDetails.experience || 0,
                qualification: providerDetails.qualification,
                bio: providerDetails.bio,
                specializations: providerDetails.specializations || [],
                servicesOffered: providerDetails.servicesOffered || [],
                category: providerDetails.category || { name: categoryTitle },
                isAvailable: true,
              }
            : null
        }
        onClose={() => setShowAcceptedProfileModal(false)}
        showSelectButton={false}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 1,
  },
  scrollContent: {
    padding: 20,
    alignItems: 'center',
  },
  radarContainer: {
    width: 220,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    marginBottom: 20,
  },
  pulseRing: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#38bdf8',
  },
  radarCenterCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  statusSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  mainHeadline: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0f172a',
    textAlign: 'center',
  },
  subHeadline: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 4,
    textAlign: 'center',
  },
  radiusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#e0f2fe',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 999,
    marginTop: 10,
  },
  radiusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369a1',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  statIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  statNumber: {
    fontSize: 26,
    fontWeight: '900',
    color: '#0f172a',
  },
  liveDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveGreenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22c55e',
  },
  statNumberText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 2,
  },
  statSub: {
    fontSize: 10,
    color: '#94a3b8',
    marginTop: 2,
  },
  detailsCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  detailsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  requestNumber: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.5,
  },
  serviceName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 2,
  },
  categoryName: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1,
  },
  amountPill: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  amountText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#15803d',
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 14,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  infoIcon: {
    marginRight: 10,
    marginTop: 2,
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1e293b',
    marginTop: 1,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    padding: 12,
    borderRadius: 12,
    width: '100%',
    gap: 8,
    marginBottom: 20,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    color: '#166534',
    fontWeight: '600',
    lineHeight: 16,
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#fca5a5',
    backgroundColor: '#fff5f5',
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.danger,
  },

  // Provider Accepted Styling
  acceptedContainer: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 10,
  },
  successIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: '#16a34a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  acceptedHeadline: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0f172a',
    textAlign: 'center',
  },
  acceptedSubtitle: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 24,
  },
  providerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#bbf7d0',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 3,
  },
  providerAvatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  providerAvatar: {
    width: '100%',
    height: '100%',
  },
  providerName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#dcfce7',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    alignSelf: 'flex-start',
    marginTop: 3,
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803d',
  },
  providerDegree: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 3,
  },
  ratingBadgeSm: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
  },
  ratingBadgeSmText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#b45309',
  },
  viewAcceptedProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#eff6ff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    marginTop: 8,
    gap: 4,
  },
  viewAcceptedProfileText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  viewAppointmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 16,
    borderRadius: 14,
    width: '100%',
    marginTop: 8,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  viewAppointmentBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },

  // Modal Styling
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
  },
  modalIconBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 20,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  keepSearchingBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepSearchingText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  findingOtpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1.5,
    borderColor: '#a7f3d0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    width: '100%',
  },
  findingOtpLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#065f46',
    letterSpacing: 0.5,
  },
  findingOtpDesc: {
    fontSize: 11,
    color: '#047857',
    marginTop: 1,
  },
  findingOtpCode: {
    fontSize: 22,
    fontWeight: '900',
    color: '#065f46',
    letterSpacing: 3,
    paddingLeft: 8,
  },
  rejectedContainer: {
    padding: 16,
    width: '100%',
  },
  rejectedCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#fecaca',
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  rejectedIconBox: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  rejectedBadge: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 9999,
    marginBottom: 12,
  },
  rejectedBadgeText: {
    color: '#dc2626',
    fontSize: 13,
    fontWeight: '800',
  },
  rejectedMainTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    lineHeight: 24,
  },
  rejectedSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '600',
  },
  reasonCard: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
    width: '100%',
  },
  reasonLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
  },
  reasonValue: {
    fontSize: 13,
    color: '#334155',
    fontStyle: 'italic',
    marginTop: 2,
  },
  actionDivider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    width: '100%',
    marginVertical: 20,
  },
  whatNextTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 14,
    alignSelf: 'flex-start',
  },
  findAvailableBtn: {
    backgroundColor: '#059669',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 12,
    gap: 12,
  },
  optionIconCircleGreen: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  findAvailableBtnTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  findAvailableBtnSub: {
    color: '#d1fae5',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  choosePreviousBtn: {
    backgroundColor: '#f0f9ff',
    borderWidth: 1.5,
    borderColor: '#bae6fd',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 12,
  },
  optionIconCircleBlue: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  choosePreviousBtnTitle: {
    color: Colors.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  choosePreviousBtnSub: {
    color: '#0369a1',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
});
