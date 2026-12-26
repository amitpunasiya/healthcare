import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
  BackHandler,
  ScrollView,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { LiveTrackingMap } from '../../components/common/LiveTrackingMap';
import { useLiveLocationTracking } from '../../hooks/useLiveLocationTracking';
import { PreviousProvidersModal } from '../../components/common/PreviousProvidersModal';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { ProviderProfileModal } from '../../components/common/ProviderProfileModal';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, ConfirmDialog, Modal, useToast } from '../../components/ui';

export const FindingProviderScreen: React.FC<{ route: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { bookingId } = route.params || {};

  const [booking, setBooking] = useState<any>(null);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelledSuccessModalOpen, setCancelledSuccessModalOpen] = useState(false);
  const [nearbyCount, setNearbyCount] = useState<number>(route.params?.initialNearbyCount || 0);
  const [isAccepted, setIsAccepted] = useState(false);
  const [providerDetails, setProviderDetails] = useState<any>(null);
  const [showAcceptedProfileModal, setShowAcceptedProfileModal] = useState(false);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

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

  const pulseAnim1 = useRef(new Animated.Value(0)).current;
  const pulseAnim2 = useRef(new Animated.Value(0)).current;
  const pulseAnim3 = useRef(new Animated.Value(0)).current;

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
  }, [pulseAnim1, pulseAnim2, pulseAnim3]);

  const handleSafeBack = useCallback(() => {
    navigation.navigate('HomeTab');
  }, [navigation]);

  useEffect(() => {
    const backAction = () => {
      handleSafeBack();
      return true;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [handleSafeBack]);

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
          toast.info('This booking request has been cancelled.');
          navigation.navigate('HomeTab');
        }
      }
    } catch (err: any) {
      console.warn('Polling error on finding provider:', err.message);
    }
  };

  useEffect(() => {
    pollStatus();
    const interval = setInterval(pollStatus, 3000);
    return () => clearInterval(interval);
  }, [bookingId]);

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
        setCancelledSuccessModalOpen(true);
      } else {
        toast.error(res.data.message || 'Could not cancel request');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not cancel request');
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
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) },
        ]}
      >
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleSafeBack}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.headerTitle}>
            {isAccepted ? 'Provider Assigned' : 'Finding Healthcare Provider'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {isAccepted ? 'Request accepted by provider' : '5 KM Search Radius'}
          </Text>
        </View>
        <View style={{ width: TouchTarget.minWidth }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {isRejected ? (
          <View style={styles.rejectedContainer}>
            <View style={styles.rejectedCard}>
              <View style={styles.rejectedIconBox}>
                <Ionicons name="close-circle" size={48} color={Palette.danger} />
              </View>

              <Badge label="Request Declined" variant="danger" />

              <Text style={styles.rejectedMainTitle}>
                {rejectionInfo?.providerName || 'Healthcare Provider'} declined your booking request.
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

              <Text style={styles.whatNextTitle}>Choose next step</Text>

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
                accessibilityRole="button"
              >
                <View style={styles.optionIconCircleGreen}>
                  <Ionicons name="locate" size={20} color={Palette.textInverse} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.findAvailableBtnTitle}>Find Available Provider</Text>
                  <Text style={styles.findAvailableBtnSub}>
                    Search verified available providers within 5 KM
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Palette.textInverse} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.choosePreviousBtn}
                onPress={() => setPreviousModalVisible(true)}
                activeOpacity={0.88}
                accessibilityRole="button"
              >
                <View style={styles.optionIconCircleBlue}>
                  <Ionicons name="repeat" size={20} color={Palette.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.choosePreviousBtnTitle}>Choose From Previously Booked</Text>
                  <Text style={styles.choosePreviousBtnSub}>
                    Pick from your verified past specialists
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Palette.primary} />
              </TouchableOpacity>
            </View>
          </View>
        ) : !isAccepted ? (
          <>
            <View style={styles.radarContainer}>
              <Animated.View
                style={[
                  styles.pulseRing,
                  {
                    transform: [
                      {
                        scale: pulseAnim1.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 2.4],
                        }),
                      },
                    ],
                    opacity: pulseAnim1.interpolate({
                      inputRange: [0, 0.7, 1],
                      outputRange: [0.45, 0.15, 0],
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
                          outputRange: [1, 2.4],
                        }),
                      },
                    ],
                    opacity: pulseAnim2.interpolate({
                      inputRange: [0, 0.7, 1],
                      outputRange: [0.45, 0.15, 0],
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
                          outputRange: [1, 2.4],
                        }),
                      },
                    ],
                    opacity: pulseAnim3.interpolate({
                      inputRange: [0, 0.7, 1],
                      outputRange: [0.45, 0.15, 0],
                    }),
                  },
                ]}
              />

              <View style={styles.radarCenterCircle}>
                <Ionicons name="fitness" size={36} color={Palette.textInverse} />
              </View>
            </View>

            <View style={styles.statusSection}>
              <Text style={styles.mainHeadline}>{waitingHeadline}</Text>
              <Text style={styles.subHeadline}>
                Searching for nearby verified providers within 5 KM...
              </Text>
              <View style={styles.radiusBadge}>
                <Ionicons name="location-outline" size={14} color={Palette.infoText} />
                <Text style={styles.radiusBadgeText}>Approx. 5 KM Search Radius</Text>
              </View>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <View style={styles.statIconBox}>
                  <Ionicons name="people" size={20} color={Palette.primary} />
                </View>
                <Text style={styles.statNumber}>{nearbyCount > 0 ? nearbyCount : 1}</Text>
                <Text style={styles.statLabel}>Nearby Providers</Text>
                <Text style={styles.statSub}>Verified in 5 KM</Text>
              </View>

              <View style={styles.statCard}>
                <View style={[styles.statIconBox, { backgroundColor: Palette.warningBg }]}>
                  <Ionicons name="time" size={20} color={Palette.warningText} />
                </View>
                <View style={styles.liveDotRow}>
                  <View style={styles.liveGreenDot} />
                  <Text style={styles.statNumberText}>Searching...</Text>
                </View>
                <Text style={styles.statLabel}>Request Status</Text>
                <Text style={styles.statSub}>Broadcasting</Text>
              </View>
            </View>

            <View style={{ width: '100%', marginBottom: Spacing[4] }}>
              <Button
                title="Cancel Request"
                variant="danger"
                size="md"
                leftIcon={<Ionicons name="close-circle-outline" size={18} color={Palette.textInverse} />}
                onPress={() => setShowCancelModal(true)}
                fullWidth
              />
            </View>

            <View style={styles.noticeBox}>
              <Ionicons name="shield-checkmark" size={18} color={Palette.successText} />
              <Text style={styles.noticeText}>
                Post-Service Payment Protection: No upfront payment required. You pay after your specialist completes the visit.
              </Text>
            </View>

            <View style={styles.detailsCard}>
              <View style={styles.detailsHeader}>
                <View style={{ flex: 1, paddingRight: Spacing[2] }}>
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
                <Ionicons name="location" size={18} color={Palette.primary} style={styles.infoIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Visit Location</Text>
                  <Text style={styles.infoValue}>
                    {addressText}, {cityText}
                  </Text>
                </View>
              </View>

              {booking?.bookingDate ? (
                <View style={[styles.infoRow, { marginTop: Spacing[3] }]}>
                  <Ionicons name="calendar" size={18} color={Palette.primary} style={styles.infoIcon} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoLabel}>Appointment Time</Text>
                    <Text style={styles.infoValue}>
                      {new Date(booking.bookingDate).toDateString()} •{' '}
                      {booking.timeSlot?.startTime || 'Day slot'}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          </>
        ) : (
          <View style={styles.acceptedContainer}>
            <View style={styles.successIconCircle}>
              <Ionicons name="checkmark" size={44} color={Palette.textInverse} />
            </View>

            <Text style={styles.acceptedHeadline}>Provider Assigned</Text>
            <Text style={styles.acceptedSubtitle}>
              Your healthcare specialist has accepted your request.
            </Text>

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
                  <Ionicons name="person" size={32} color={Palette.primary} />
                )}
              </View>

              <View style={{ flex: 1, marginLeft: Spacing[3] }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={styles.providerName}>
                    {providerDetails?.fullName || 'Assigned Healthcare Specialist'}
                  </Text>
                  {providerDetails?.rating ? (
                    <View style={styles.ratingBadgeSm}>
                      <Ionicons name="star" size={12} color={Palette.warningText} />
                      <Text style={styles.ratingBadgeSmText}>
                        {Number(providerDetails.rating).toFixed(1)}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <View style={{ marginTop: Spacing[1], alignSelf: 'flex-start' }}>
                  <Badge label="Verified Specialist" variant="success" />
                </View>
                {providerDetails?.qualification ? (
                  <Text style={styles.providerDegree}>{providerDetails.qualification}</Text>
                ) : null}

                <View style={{ marginTop: Spacing[2], alignSelf: 'flex-start' }}>
                  <Button
                    title="View Profile"
                    variant="secondary"
                    size="sm"
                    leftIcon={<Ionicons name="eye-outline" size={14} color={Palette.text} />}
                    onPress={() => setShowAcceptedProfileModal(true)}
                  />
                </View>
              </View>
            </View>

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
              contactRating={liveTracking.contact?.rating ?? providerDetails?.rating}
              locationPermissionDenied={liveTracking.permissionDenied}
              onRequestPermission={liveTracking.requestPermission}
            />

            {booking?.serviceOtp ? (
              <View style={styles.findingOtpCard}>
                <Ionicons name="key" size={20} color={Palette.successText} />
                <View style={{ flex: 1, marginLeft: Spacing[3] }}>
                  <Text style={styles.findingOtpLabel}>START SERVICE OTP</Text>
                  <Text style={styles.findingOtpDesc}>
                    Share this code with the specialist when they arrive
                  </Text>
                </View>
                <Text style={styles.findingOtpCode}>{booking.serviceOtp}</Text>
              </View>
            ) : null}

            <View style={styles.detailsCard}>
              <View style={styles.detailsHeader}>
                <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                  <Text style={styles.serviceName}>{serviceTitle}</Text>
                  <Text style={styles.categoryName}>{categoryTitle}</Text>
                </View>
                <View style={styles.amountPill}>
                  <Text style={styles.amountText}>₹{displayPrice}</Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <Ionicons name="location" size={18} color={Palette.primary} style={styles.infoIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>Visit Address</Text>
                  <Text style={styles.infoValue}>
                    {addressText}, {cityText}
                  </Text>
                </View>
              </View>
            </View>

            <View style={{ width: '100%', gap: Spacing[3] }}>
              <Button
                title="View Appointment Details"
                variant="primary"
                size="lg"
                rightIcon={<Ionicons name="arrow-forward" size={18} color={Palette.textInverse} />}
                onPress={() => {
                  navigation.navigate('MyBookingsTab', {
                    screen: 'BookingDetail',
                    params: { bookingId },
                  });
                }}
                fullWidth
              />
              <Button
                title="Cancel Booking"
                variant="danger"
                size="md"
                leftIcon={<Ionicons name="close-circle-outline" size={18} color={Palette.textInverse} />}
                onPress={() => setShowCancelModal(true)}
                fullWidth
              />
            </View>
          </View>
        )}
      </ScrollView>

      <ConfirmDialog
        open={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        onConfirm={handleConfirmCancel}
        title={isAccepted ? 'Cancel Booking?' : 'Cancel Request?'}
        message={
          isAccepted
            ? 'Cancel this confirmed booking? The assigned specialist will be notified immediately.'
            : 'Cancel this request? Nearby healthcare specialists are currently being notified.'
        }
        confirmLabel={isAccepted ? 'Yes, Cancel Booking' : 'Yes, Cancel Request'}
        cancelLabel={isAccepted ? 'Keep Booking' : 'Keep Request'}
        confirmVariant="danger"
        loading={cancelling}
      />

      <Modal
        open={cancelledSuccessModalOpen}
        onClose={() => {
          setCancelledSuccessModalOpen(false);
          navigation.navigate('HomeTab');
        }}
        title={isAccepted ? 'Booking Cancelled' : 'Request Cancelled'}
        description="Your booking request has been cancelled."
        footer={
          <View style={{ gap: Spacing[2] }}>
            <Button
              title="Book Again"
              variant="primary"
              onPress={() => {
                setCancelledSuccessModalOpen(false);
                navigation.navigate('HomeTab', { screen: 'HomeScreen' });
              }}
              fullWidth
            />
            <Button
              title="Return to Home"
              variant="secondary"
              onPress={() => {
                setCancelledSuccessModalOpen(false);
                navigation.navigate('HomeTab');
              }}
              fullWidth
            />
          </View>
        }
      >
        <Text style={{ fontFamily: FontFamily, fontSize: FontSize.sm, color: Palette.textSecondary }}>
          You can submit a new booking request whenever you are ready.
        </Text>
      </Modal>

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
    backgroundColor: Palette.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  backButton: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  headerSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textMuted,
    marginTop: 2,
  },
  scrollContent: {
    padding: Spacing[4],
    alignItems: 'center',
  },
  radarContainer: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing[3],
    marginBottom: Spacing[4],
  },
  pulseRing: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: Radius.full,
    backgroundColor: Palette.info,
  },
  radarCenterCircle: {
    width: 76,
    height: 76,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusSection: {
    alignItems: 'center',
    marginBottom: Spacing[6],
  },
  mainHeadline: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.text,
    textAlign: 'center',
  },
  subHeadline: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    marginTop: Spacing[1],
    textAlign: 'center',
  },
  radiusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    backgroundColor: Palette.infoBg,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
    paddingVertical: Spacing[1],
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.full,
    marginTop: Spacing[2],
  },
  radiusBadgeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.infoText,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing[3],
    width: '100%',
    marginBottom: Spacing[4],
  },
  statCard: {
    flex: 1,
    backgroundColor: Palette.surface,
    padding: Spacing[4],
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
  },
  statIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Palette.infoBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing[2],
  },
  statNumber: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.text,
  },
  liveDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
  },
  liveGreenDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.success,
  },
  statNumberText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  statLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textSecondary,
    marginTop: 2,
  },
  statSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
    marginTop: 2,
  },
  detailsCard: {
    width: '100%',
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[4],
  },
  detailsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  requestNumber: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
    letterSpacing: 0.5,
  },
  serviceName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginTop: 2,
  },
  categoryName: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  amountPill: {
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    paddingVertical: Spacing[1],
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
  },
  amountText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.successText,
  },
  divider: {
    height: 1,
    backgroundColor: Palette.border,
    marginVertical: Spacing[3],
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  infoIcon: {
    marginRight: Spacing[2],
    marginTop: 2,
  },
  infoLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
  },
  infoValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
    marginTop: 2,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    padding: Spacing[3],
    borderRadius: Radius.md,
    width: '100%',
    gap: Spacing[2],
    marginBottom: Spacing[4],
  },
  noticeText: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    fontWeight: '600',
    lineHeight: 18,
  },
  acceptedContainer: {
    width: '100%',
    alignItems: 'center',
    paddingTop: Spacing[2],
  },
  successIconCircle: {
    width: 72,
    height: 72,
    borderRadius: Radius.full,
    backgroundColor: Palette.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing[3],
  },
  acceptedHeadline: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.text,
    textAlign: 'center',
  },
  acceptedSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    textAlign: 'center',
    marginTop: Spacing[1],
    marginBottom: Spacing[4],
  },
  providerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.successBorder,
    marginBottom: Spacing[4],
  },
  providerAvatarCircle: {
    width: 60,
    height: 60,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  providerAvatar: {
    width: '100%',
    height: '100%',
  },
  providerName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  providerDegree: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: Spacing[1],
  },
  ratingBadgeSm: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.warningBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: 2,
    borderRadius: Radius.xs,
    gap: 3,
  },
  ratingBadgeSmText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.warningText,
  },
  findingOtpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    borderRadius: Radius.md,
    padding: Spacing[4],
    marginBottom: Spacing[4],
    width: '100%',
  },
  findingOtpLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.successText,
    letterSpacing: 0.5,
  },
  findingOtpDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    marginTop: 2,
  },
  findingOtpCode: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.successText,
    letterSpacing: 3,
    paddingLeft: Spacing[2],
  },
  rejectedContainer: {
    width: '100%',
  },
  rejectedCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    padding: Spacing[4],
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Palette.dangerBorder,
  },
  rejectedIconBox: {
    width: 68,
    height: 68,
    borderRadius: Radius.full,
    backgroundColor: Palette.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing[3],
  },
  rejectedMainTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
    textAlign: 'center',
    marginTop: Spacing[3],
    lineHeight: 24,
  },
  rejectedSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    marginTop: Spacing[1],
    textAlign: 'center',
    fontWeight: '600',
  },
  reasonCard: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.sm,
    padding: Spacing[3],
    marginTop: Spacing[3],
    width: '100%',
  },
  reasonLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
    textTransform: 'uppercase',
  },
  reasonValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  actionDivider: {
    height: 1,
    backgroundColor: Palette.border,
    width: '100%',
    marginVertical: Spacing[4],
  },
  whatNextTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[3],
    alignSelf: 'flex-start',
  },
  findAvailableBtn: {
    backgroundColor: Palette.primary,
    borderRadius: Radius.md,
    padding: Spacing[3],
    minHeight: TouchTarget.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: Spacing[3],
    gap: Spacing[3],
  },
  optionIconCircleGreen: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  findAvailableBtnTitle: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  findAvailableBtnSub: {
    fontFamily: FontFamily,
    color: Palette.primaryLight,
    fontSize: FontSize.xs,
    marginTop: 2,
  },
  choosePreviousBtn: {
    backgroundColor: Palette.infoBg,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
    borderRadius: Radius.md,
    padding: Spacing[3],
    minHeight: TouchTarget.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: Spacing[3],
  },
  optionIconCircleBlue: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choosePreviousBtnTitle: {
    fontFamily: FontFamily,
    color: Palette.primary,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  choosePreviousBtnSub: {
    fontFamily: FontFamily,
    color: Palette.infoText,
    fontSize: FontSize.xs,
    marginTop: 2,
  },
});
