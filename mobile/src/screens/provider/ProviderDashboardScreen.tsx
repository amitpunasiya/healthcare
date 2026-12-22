import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Linking,
  ScrollView,
  Switch,
  Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api, { getApiBaseUrl } from '../../api/client';
import { Booking } from '../../types';
import { Ionicons } from '@expo/vector-icons';
import { ProviderHeader } from '../../components/provider/ProviderHeader';
import { SlideToComplete } from '../../components/provider/SlideToComplete';
import { LiveTrackingMap } from '../../components/common/LiveTrackingMap';
import { useLiveLocationTracking } from '../../hooks/useLiveLocationTracking';
import { ProviderKpiSheetType } from '../../components/provider/ProviderSummaryGrid';
import { ProviderKpiSheetModal } from '../../components/provider/ProviderKpiSheetModal';

export const ProviderDashboardScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, token, refreshUser } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [cashPayables, setCashPayables] = useState<any[]>([]);
  const [cashSummary, setCashSummary] = useState<any>(null);
  const [activeKpiSheet, setActiveKpiSheet] = useState<ProviderKpiSheetType | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<string>(
    user?.verificationStatus || 'PENDING_VERIFICATION'
  );
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [regBreakdown, setRegBreakdown] = useState<any>(null);

  // Active Ongoing Booking (Persistence until PAID or CANCELLED)
  const [activeBooking, setActiveBooking] = useState<any | null>(null);

  const liveTracking = useLiveLocationTracking({
    bookingId: activeBooking?._id || '',
    userRole: 'PROVIDER',
    initialStatus: activeBooking?.status || '',
    enabled: Boolean(activeBooking && ['ACCEPTED', 'IN_PROGRESS'].includes(activeBooking.status)),
  });

  // Ready to Work Availability State
  const [isAvailable, setIsAvailable] = useState<boolean>(false);
  const [availabilityUpdating, setAvailabilityUpdating] = useState<boolean>(false);
  const [availabilityFeedback, setAvailabilityFeedback] = useState<string | null>(null);

  // Instant Popup Alert System for New Requests
  const notifiedRequestIdsRef = useRef<Set<string>>(new Set());
  const [popupQueue, setPopupQueue] = useState<Booking[]>([]);
  const [activePopupRequest, setActivePopupRequest] = useState<Booking | null>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  // Helper Modals
  const [otpModalVisible, setOtpModalVisible] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [payDueModalVisible, setPayDueModalVisible] = useState(false);
  const [selectedDetailBooking, setSelectedDetailBooking] = useState<any | null>(null);
  const [customTxnRef, setCustomTxnRef] = useState('');

  // Address & Google Maps Helpers
  const getFullAddressLines = (addr?: any) => {
    if (!addr) return { houseBuilding: '', streetArea: '', landmark: '', cityStatePin: 'Address not specified', fullAddress: 'Indore' };
    if (typeof addr === 'string') {
      return { houseBuilding: '', streetArea: addr, landmark: '', cityStatePin: '', fullAddress: addr };
    }
    const houseBuilding = [addr.houseNumber, addr.flatNumber, addr.buildingName].filter(Boolean).join(', ');
    const streetArea = [addr.street, addr.area, addr.addressLine1, addr.addressLine2]
      .filter(Boolean)
      .filter((v: any, i: any, a: any) => a.indexOf(v) === i)
      .join(', ');
    const landmark = addr.landmark ? `Landmark: ${addr.landmark}` : '';
    const cityStatePin = [addr.city, addr.state, addr.pincode].filter(Boolean).join(' - ') || addr.city || '';
    const fullAddress = [houseBuilding, streetArea, landmark, cityStatePin].filter(Boolean).join(', ') || addr.city || 'Indore';
    return { houseBuilding, streetArea, landmark, cityStatePin, fullAddress };
  };

  const openGoogleMaps = (addr?: any) => {
    if (!addr) {
      Alert.alert('Unavailable', 'Address not found.');
      return;
    }
    const lat = addr.latitude;
    const lng = addr.longitude;
    if (lat && lng) {
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
      return;
    }
    const fullText = [
      addr.houseNumber,
      addr.flatNumber,
      addr.buildingName,
      addr.street,
      addr.area,
      addr.addressLine1,
      addr.landmark,
      addr.city,
      addr.state,
      addr.pincode,
    ].filter(Boolean).join(', ') || addr.addressLine1 || addr.city || '';

    if (!fullText) {
      Alert.alert('Unavailable', 'Address coordinates and text not found.');
      return;
    }
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fullText)}`);
  };

  // Restore cached availability on mount
  useEffect(() => {
    const restoreCachedAvailability = async () => {
      if (user?.id) {
        try {
          const cached = await AsyncStorage.getItem(`@carepulse_provider_availability_${user.id}`);
          if (cached !== null) {
            setIsAvailable(cached === 'true');
          }
        } catch (e) {
          console.log('Failed to restore cached availability:', e);
        }
      }
    };
    restoreCachedAvailability();
  }, [user?.id]);

  // Main Data Loader
  const loadProviderData = useCallback(async () => {
    try {
      const [bRes, aRes, availRes, actRes, regRes, payRes] = await Promise.all([
        api.get('/bookings/provider'),
        api.get('/bookings/provider/analytics?range=today').catch(() => ({ data: { success: false } })),
        api.get('/provider/availability').catch(() => null),
        api.get('/bookings/active').catch(() => ({ data: { success: false } })),
        api.get('/providers/registration-progress').catch(() => null),
        api.get('/settlements/cash-payables').catch(() => null),
      ]);

      if (payRes?.data?.success) {
        setCashPayables(payRes.data.cashSettlements || []);
        setCashSummary(payRes.data.summary || null);
      }

      if (regRes?.data?.success && regRes.data.breakdown) {
        setRegBreakdown(regRes.data.breakdown);
      }

      let currentAvail = isAvailable;
      if (availRes?.data?.success && availRes.data.isAvailable !== undefined) {
        currentAvail = Boolean(availRes.data.isAvailable);
        setIsAvailable(currentAvail);
        if (user?.id) {
          AsyncStorage.setItem(`@carepulse_provider_availability_${user.id}`, String(currentAvail));
        }
      }

      if (actRes?.data?.success && actRes.data.hasActive && actRes.data.booking) {
        setActiveBooking(actRes.data.booking);
      } else {
        setActiveBooking(null);
      }

      if (bRes.data?.success) {
        const fetchedBookings: Booking[] = bRes.data.bookings || [];
        setBookings(fetchedBookings);

        // If actRes didn't return an active booking, check if fetchedBookings has one
        if (!actRes?.data?.hasActive) {
          const found = fetchedBookings.find((b: any) =>
            ['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'].includes(b.status) ||
            (b.status === 'COMPLETED' && b.paymentStatus !== 'PAID')
          );
          if (found) {
            setActiveBooking(found);
          }
        }

        if (bRes.data.verificationStatus) {
          setVerificationStatus(bRes.data.verificationStatus);
        }
        if (bRes.data.rejectionReason) {
          setRejectionReason(bRes.data.rejectionReason);
        }

        // Detect new actionable incoming requests for Popup Alert
        const incomingRequests = fetchedBookings.filter(
          (b: any) => b.status === 'REQUESTED' || b.status === 'SEARCHING' || b.status === 'PENDING'
        );

        if (currentAvail) {
          const unhandled = incomingRequests.filter(
            (b: any) => !notifiedRequestIdsRef.current.has(b._id)
          );

          if (unhandled.length > 0) {
            unhandled.forEach((b: any) => notifiedRequestIdsRef.current.add(b._id));
            setPopupQueue((prevQueue) => {
              const existingIds = new Set(prevQueue.map((q) => q._id));
              const freshItems = unhandled.filter((b) => !existingIds.has(b._id));
              return [...prevQueue, ...freshItems];
            });
          }
        } else {
          // If Ready to Work is OFF, clear popup & queue
          setActivePopupRequest(null);
          setPopupQueue([]);
        }
      }

      if (aRes?.data?.success) {
        setAnalytics(aRes.data);
      }
    } catch (err) {
      console.log('Failed to load provider data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAvailable, user?.id]);

  // Revalidate whenever Provider Home screen is focused or mounts
  useFocusEffect(
    useCallback(() => {
      loadProviderData();
      const interval = setInterval(async () => {
        try {
          const act = await api.get('/bookings/active');
          if (act.data?.success) {
            if (act.data.hasActive && act.data.booking) {
              setActiveBooking(act.data.booking);
            } else {
              setActiveBooking(null);
            }
          }
        } catch (e) {}
      }, 5000);
      return () => clearInterval(interval);
    }, [loadProviderData])
  );

  // Dedicated Start OTP Verification (Commences Service)
  const handleVerifyOtpAndStart = async () => {
    const bId = selectedBookingId || activeBooking?._id;
    if (!bId) return;
    if (!otpCode.trim() || otpCode.trim().length !== 4) {
      Alert.alert('Invalid OTP', 'Please enter the 4-digit start OTP provided by the patient.');
      return;
    }
    setActionLoading(true);
    try {
      const res = await api.patch(`/bookings/${bId}/start`, { otp: otpCode.trim() });
      if (res.data?.success) {
        Alert.alert('Service Started', 'Service session started! You can now commence treatment.');
        setOtpModalVisible(false);
        setOtpCode('');
        setSelectedBookingId(null);
        await loadProviderData();
      } else {
        throw new Error(res.data?.message || 'Failed to start service');
      }
    } catch (err: any) {
      Alert.alert('Verification Failed', err.response?.data?.message || err.message || 'Incorrect OTP code');
    } finally {
      setActionLoading(false);
    }
  };

  // Sequentially serve next popup request from queue
  useEffect(() => {
    if (!activePopupRequest && popupQueue.length > 0 && isAvailable) {
      const [nextReq, ...remaining] = popupQueue;
      setActivePopupRequest(nextReq);
      setPopupQueue(remaining);
    }
  }, [activePopupRequest, popupQueue, isAvailable]);

  // Polling mechanism every 8 seconds for real-time background request detection
  useEffect(() => {
    loadProviderData();
    const interval = setInterval(() => {
      loadProviderData();
    }, 8000);
    return () => clearInterval(interval);
  }, [loadProviderData]);

  useFocusEffect(
    useCallback(() => {
      loadProviderData();
    }, [loadProviderData])
  );

  useEffect(() => {
    if (user?.verificationStatus) {
      setVerificationStatus(user.verificationStatus);
    }
  }, [user?.verificationStatus]);

  const onRefresh = () => {
    setRefreshing(true);
    loadProviderData();
  };

  // Toggle Ready to Work Availability
  const handleToggleAvailability = async (newVal: boolean) => {
    setAvailabilityUpdating(true);
    const prevVal = isAvailable;
    setIsAvailable(newVal);

    try {
      const res = await api.patch('/provider/availability', { isAvailable: newVal });
      if (res.data?.success) {
        const confirmedVal = res.data.isAvailable ?? newVal;
        setIsAvailable(confirmedVal);
        if (user?.id) {
          await AsyncStorage.setItem(
            `@carepulse_provider_availability_${user.id}`,
            String(confirmedVal)
          );
        }
        if (!confirmedVal) {
          // Dismiss popup if switched off
          setActivePopupRequest(null);
          setPopupQueue([]);
        }
        const msg = confirmedVal
          ? 'You are now ready to receive new bookings.'
          : 'You are now offline. No new requests will be sent.';
        setAvailabilityFeedback(msg);
        setTimeout(() => setAvailabilityFeedback(null), 3500);
        await loadProviderData();
      } else {
        throw new Error(res.data?.message || 'Unable to update availability');
      }
    } catch (err: any) {
      setIsAvailable(prevVal);
      Alert.alert(
        'Availability Error',
        err.response?.data?.message || 'Unable to update availability. Please try again.'
      );
    } finally {
      setAvailabilityUpdating(false);
    }
  };

  // Accept Booking Request (from Popup or from Screen Card)
  const handleAcceptRequest = async (booking: any, fromPopup = false) => {
    if (verificationStatus !== 'VERIFIED' && user?.verificationStatus !== 'VERIFIED') {
      Alert.alert(
        'Verification Required',
        'Your provider account must be verified by Admin before accepting booking requests.'
      );
      return;
    }
    const id = booking._id;
    setAcceptingId(id);

    try {
      const res = await api.patch(`/bookings/${id}/accept`);
      if (res.data?.success) {
        if (fromPopup) {
          setActivePopupRequest(null);
        }
        setBookings((prev) =>
          prev.map((b) => (b._id === id ? { ...b, status: 'ACCEPTED' } : b))
        );
        Alert.alert('Visit Accepted! 🎉', 'You have accepted this home visit assignment.');
        await loadProviderData();
      } else {
        Alert.alert('Action Failed', res.data?.message || 'Could not accept booking');
      }
    } catch (err: any) {
      Alert.alert(
        'Accept Failed',
        err.response?.data?.message || 'Could not accept booking request'
      );
    } finally {
      setAcceptingId(null);
    }
  };

  // Reject Booking Request (with confirmation)
  const handleRejectRequest = (booking: any, fromPopup = false) => {
    const id = booking._id;
    Alert.alert(
      'Decline Booking Request?',
      'Are you sure you want to decline this home visit request?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Decline',
          style: 'destructive',
          onPress: async () => {
            setRejectingId(id);
            try {
              const res = await api.patch(`/bookings/${id}/reject`, {
                rejectionReason: 'Provider unavailable at requested time',
              });
              if (res.data?.success) {
                if (fromPopup) {
                  setActivePopupRequest(null);
                }
                setBookings((prev) => prev.filter((b) => b._id !== id));
                await loadProviderData();
              }
            } catch (err: any) {
              Alert.alert('Decline Failed', err.response?.data?.message || 'Could not decline booking');
            } finally {
              setRejectingId(null);
            }
          },
        },
      ]
    );
  };


  // Confirm Platform Due Payment
  const handleConfirmPayDue = async () => {
    setActionLoading(true);
    try {
      const ref = customTxnRef.trim() || `UPI-CASH-${Date.now()}`;
      const res = await api.post('/settlements/pay-platform-fee', {
        txnReference: ref,
      });
      if (res.data?.success) {
        Alert.alert('Payment Successful! 🎉', res.data.message || 'Platform fee cleared.');
        setPayDueModalVisible(false);
        setCustomTxnRef('');
        loadProviderData();
      } else {
        Alert.alert('Payment Error', res.data?.message || 'Could not process platform fee payment.');
      }
    } catch (err: any) {
      Alert.alert('Payment Failed', err.response?.data?.message || 'Failed to pay platform fee.');
    } finally {
      setActionLoading(false);
    }
  };

  // Helper extraction for Summary Data
  const summary = analytics?.summary || analytics || {};
  const filtered = analytics?.filteredAnalytics || {};
  const todayBookingsList: any[] = filtered.bookingsList || [];

  const todayBookingsCount =
    typeof summary.todayBookings === 'number'
      ? summary.todayBookings
      : todayBookingsList.filter((b: any) => !b.isCancelled).length;

  const todayNet =
    summary.todayEarnings ??
    filtered.totalEarnings ??
    analytics?.todayEarnings ??
    0;

  const todayPlatformCommission = filtered.totalPlatformFee ?? 0;

  const platformDue =
    cashSummary?.totalPlatformFeeDue ??
    summary.totalPlatformAmountDue ??
    summary.platformAmountDue ??
    filtered.platformFeeDue ??
    analytics?.platformAmountDue ??
    0;

  // Deduplicate bookings strictly into non-overlapping buckets
  const uniqueBookingsMap = new Map<string, any>();
  bookings.forEach((b: any) => {
    if (b?._id) uniqueBookingsMap.set(b._id, b);
  });
  const uniqueBookings = Array.from(uniqueBookingsMap.values());

  // 1. Incoming Booking Requests (strictly REQUESTED, SEARCHING, PENDING)
  const newRequests = uniqueBookings.filter(
    (b: any) => b.status === 'REQUESTED' || b.status === 'SEARCHING' || b.status === 'PENDING'
  );
  const pendingRequestsCount = newRequests.length;

  // 2. Active Bookings (strictly ACCEPTED, IN_PROGRESS, PAYMENT_PENDING — NEVER Completed/Paid)
  const ongoingActiveBookings = uniqueBookings.filter((b: any) =>
    ['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'].includes(b.status)
  );
  // Ensure primary activeBooking (if valid and non-completed) is first without duplication
  const activeBookingIsOngoing =
    activeBooking && ['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'].includes(activeBooking.status);
  const activeBookingsDisplayList = activeBookingIsOngoing
    ? [
        activeBooking,
        ...ongoingActiveBookings.filter((b: any) => b._id !== activeBooking._id),
      ]
    : ongoingActiveBookings;

  // 3. Completed Bookings (strictly COMPLETED, PAID — zero overlap with Active)
  const completedBookings = uniqueBookings.filter(
    (b: any) => b.status === 'COMPLETED' || b.status === 'PAID'
  );

  // Service-Specific Operational Labels (Part 3 Section 1 Parity)
  const rawSpecLabel =
    (typeof user?.profile?.category === 'object' ? user?.profile?.category?.name : '') ||
    user?.profile?.qualification ||
    'Healthcare Specialist';
  const normSpec = rawSpecLabel.toLowerCase();
  const serviceLabels = normSpec.includes('physio')
    ? {
        sectionTitle: 'Physiotherapy Operations',
        todayLabel: "Today's Physio",
        pendingLabel: 'Pending Physio',
        activeLabel: 'Active Sessions',
      }
    : normSpec.includes('occupational') || normSpec === 'ot'
    ? {
        sectionTitle: 'Occupational Therapy Operations',
        todayLabel: "Today's OT",
        pendingLabel: 'Pending OT',
        activeLabel: 'Active OT',
      }
    : normSpec.includes('elder') || normSpec.includes('caregiver') || normSpec.includes('adult')
    ? {
        sectionTitle: 'Elder Care Operations',
        todayLabel: "Today's Elder Care",
        pendingLabel: 'Pending Requests',
        activeLabel: 'Active Services',
      }
    : {
        sectionTitle: `${rawSpecLabel} Operations`,
        todayLabel: "Today's Bookings",
        pendingLabel: 'Pending Requests',
        activeLabel: 'Active Sessions',
      };

  const todayCompletedCount =
    summary.todayCompletedBookings ?? todayBookingsList.filter((b: any) => b.isCompleted).length;
  const submittedPlatformFee =
    cashSummary?.totalPlatformFeeSubmitted ?? summary.totalPlatformAmountSubmitted ?? 0;
  const verifiedPlatformFee =
    cashSummary?.totalPlatformFeePaid ?? summary.totalPlatformAmountVerified ?? summary.totalPlatformAmountPaid ?? 0;
  const dueDateLabel =
    cashSummary?.earliestDeadline || summary.earliestDeadline
      ? new Date(cashSummary?.earliestDeadline || summary.earliestDeadline).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'No pending deadline';

  const isVerifiedProvider =
    verificationStatus === 'VERIFIED' || user?.verificationStatus === 'VERIFIED';
  const isPendingVerification =
    !isVerifiedProvider &&
    (verificationStatus === 'PENDING_VERIFICATION' ||
      user?.verificationStatus === 'PENDING_VERIFICATION');
  const isRejected =
    !isVerifiedProvider &&
    (verificationStatus === 'REJECTED' || user?.verificationStatus === 'REJECTED');

  const selfieDocId =
    user?.profile?.selfieDocId?._id ||
    (typeof user?.profile?.selfieDocId === 'string' ? user?.profile?.selfieDocId : null);
  const selfieUri =
    selfieDocId && token ? `${getApiBaseUrl()}/documents/view/${selfieDocId}` : null;

  // Unverified and Rejected statuses are presented via prominent non-blocking banners inside the main dashboard below

  // Active Popup Helper Details
  const activeServiceTitle = activePopupRequest
    ? (typeof activePopupRequest.serviceId === 'object' && activePopupRequest.serviceId?.name) ||
      (typeof activePopupRequest.serviceCategoryId === 'object' && activePopupRequest.serviceCategoryId?.name) ||
      activePopupRequest.serviceCategory ||
      'Home Healthcare Visit'
    : '';

  const activePatientName = activePopupRequest
    ? (typeof activePopupRequest.customerId === 'object' && activePopupRequest.customerId?.fullName) ||
      activePopupRequest.customerDetails?.name ||
      activePopupRequest.customerName ||
      'Patient'
    : 'Patient';

  const activePatientPhone = activePopupRequest
    ? (typeof activePopupRequest.customerId === 'object' && activePopupRequest.customerId?.phone) ||
      activePopupRequest.customerDetails?.phone ||
      activePopupRequest.customerPhone ||
      ''
    : '';

  const activeDistanceText = activePopupRequest
    ? (activePopupRequest as any).distanceKm
      ? `${(activePopupRequest as any).distanceKm} km away`
      : activePopupRequest.serviceAddress?.city || activePopupRequest.address?.city || 'Within City Limit (2-3 km)'
    : '2.5 km away';

  const activeDateTimeText = activePopupRequest
    ? `${activePopupRequest.bookingDate ? new Date(activePopupRequest.bookingDate).toDateString() : 'Today'} • ${activePopupRequest.timeSlot?.startTime || 'Preferred Slot'}`
    : 'Today • Scheduled Slot';

  const activeAmount = activePopupRequest
    ? activePopupRequest.pricing?.totalAmount ?? activePopupRequest.totalAmount ?? 450
    : 450;

  return (
    <View style={styles.container}>
      {/* 1. Header Bar with ☰ Hamburger Menu, Badge & Prominent Online/Offline Toggle */}
      <ProviderHeader
        title="Vitlojas Specialist"
        subtitle={`Duty Portal • ${user?.fullName || 'Provider'}`}
        navigation={navigation}
        currentRoute="ProviderHome"
        onRefreshTrigger={loadProviderData}
        rightComponent={
          <TouchableOpacity
            style={[
              styles.headerAvailabilityPill,
              {
                backgroundColor: isAvailable ? '#dcfce7' : '#f1f5f9',
                borderColor: isAvailable ? '#86efac' : '#cbd5e1',
              },
            ]}
            onPress={() => handleToggleAvailability(!isAvailable)}
            disabled={availabilityUpdating}
            activeOpacity={0.7}
            accessibilityLabel="Toggle Online Offline Availability"
          >
            <View
              style={[
                styles.headerAvailabilityDot,
                { backgroundColor: isAvailable ? '#16a34a' : '#94a3b8' },
              ]}
            />
            <Text
              style={[
                styles.headerAvailabilityText,
                { color: isAvailable ? '#15803d' : '#64748b' },
              ]}
            >
              {availabilityUpdating ? '...' : isAvailable ? 'ONLINE' : 'OFFLINE'}
            </Text>
          </TouchableOpacity>
        }
      />

      {/* 2. ENTIRE HOME DASHBOARD IS SCROLLABLE (Smooth Up & Down Scrolling) */}
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
        }
      >
        {/* VERIFICATION PENDING BANNER */}
        {isPendingVerification && (
          <View style={styles.dashboardVerPendingBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="time" size={24} color="#d97706" />
              <View style={{ flex: 1 }}>
                <Text style={styles.dashboardVerPendingTitle}>Verification Pending Admin Review</Text>
                <Text style={styles.dashboardVerPendingSub}>
                  Your profile and documents have been submitted. Once verified by admin, you will receive bookings.
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <TouchableOpacity
                style={styles.dashboardVerActionBtn}
                onPress={() => navigation.navigate('RegistrationCompletionDashboard')}
              >
                <Ionicons name="clipboard-outline" size={15} color="#ffffff" />
                <Text style={styles.dashboardVerActionBtnText}>Registration Status</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dashboardVerActionBtn, { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#d97706' }]}
                onPress={async () => {
                  setActionLoading(true);
                  if (refreshUser) await refreshUser();
                  await loadProviderData();
                  setActionLoading(false);
                }}
              >
                <Ionicons name="sync" size={15} color="#d97706" />
                <Text style={[styles.dashboardVerActionBtnText, { color: '#d97706' }]}>Check Status</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* APPLICATION REJECTED BANNER */}
        {isRejected && (
          <View style={styles.dashboardVerRejectedBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="alert-circle" size={24} color="#dc2626" />
              <View style={{ flex: 1 }}>
                <Text style={styles.dashboardVerRejectedTitle}>Application Action Required</Text>
                <Text style={styles.dashboardVerRejectedSub}>
                  {rejectionReason || user?.rejectionReason || 'Please review your uploaded documents or contact support.'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={[styles.dashboardVerActionBtn, { backgroundColor: '#dc2626', marginTop: 10 }]}
              onPress={() => navigation.navigate('RegistrationCompletionDashboard', { step: 3 })}
            >
              <Ionicons name="cloud-upload-outline" size={15} color="#ffffff" />
              <Text style={styles.dashboardVerActionBtnText}>Re-upload Rejected Documents</Text>
            </TouchableOpacity>
          </View>
        )}
        {/* OVERDUE RESTRICTION WARNING BANNER */}
        {(analytics?.summary?.isRestricted || analytics?.isRestricted) && (
          <View
            style={{
              backgroundColor: '#fef2f2',
              borderColor: '#ef4444',
              borderWidth: 1.5,
              borderRadius: 12,
              padding: 14,
              marginBottom: 14,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Ionicons name="alert-circle" size={22} color="#dc2626" />
              <Text style={{ fontWeight: '800', color: '#991b1b', fontSize: 14 }}>
                Account Restricted (Requests Paused)
              </Text>
            </View>
            <Text style={{ color: '#b91c1c', fontSize: 12, lineHeight: 18, marginBottom: 10 }}>
              {analytics?.summary?.restrictionReason ||
                analytics?.restrictionReason ||
                'Your platform cash settlement is overdue. Pay the outstanding amount to receive new booking requests again.'}
            </Text>
            <TouchableOpacity
              onPress={() => setPayDueModalVisible(true)}
              style={{
                backgroundColor: '#dc2626',
                paddingVertical: 8,
                paddingHorizontal: 14,
                borderRadius: 8,
                alignSelf: 'flex-start',
              }}
            >
              <Text style={{ color: 'white', fontWeight: '800', fontSize: 12 }}>
                Pay Overdue Due (₹{analytics?.summary?.totalPlatformAmountDue || platformDue})
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* APPROACHING 24H DEADLINE WARNING BANNER */}
        {!(analytics?.summary?.isRestricted || analytics?.isRestricted) &&
          platformDue > 0 &&
          (analytics?.summary?.earliestDeadline || analytics?.earliestDeadline) && (
            <View
              style={{
                backgroundColor: '#fffbeb',
                borderColor: '#fde68a',
                borderWidth: 1,
                borderRadius: 12,
                padding: 12,
                marginBottom: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ flex: 1, marginRight: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                  <Ionicons name="time" size={16} color="#d97706" />
                  <Text style={{ fontWeight: '700', color: '#92400e', fontSize: 13 }}>
                    24-Hour Settlement Active
                  </Text>
                </View>
                <Text style={{ color: '#b45309', fontSize: 11 }}>
                  Pay ₹{platformDue} within 24 hours of cash collection to stay eligible.
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setPayDueModalVisible(true)}
                style={{
                  backgroundColor: '#d97706',
                  paddingVertical: 6,
                  paddingHorizontal: 10,
                  borderRadius: 6,
                }}
              >
                <Text style={{ color: 'white', fontWeight: '700', fontSize: 11 }}>Pay Due</Text>
              </TouchableOpacity>
            </View>
          )}

        {/* 1. PROMINENT READY TO WORK / ONLINE-OFFLINE TOGGLE CARD */}
        <View style={styles.availabilityCard}>
          <View style={styles.availabilityMainRow}>
            <View style={styles.availabilityTextContainer}>
              <Text style={styles.availabilityCardTitle}>READY TO WORK</Text>
              <View style={styles.availabilityStatusRow}>
                <Text style={styles.availabilityStatusDot}>{isAvailable ? '🟢' : '⚪'}</Text>
                <Text
                  style={[
                    styles.availabilityStatusHeadline,
                    { color: isAvailable ? '#16a34a' : '#64748b' },
                  ]}
                >
                  {isAvailable ? 'Ready to Work' : 'Not Available'}
                </Text>
              </View>
              <Text style={styles.availabilityStatusSubtitle}>
                {isAvailable
                  ? 'Receiving new patient booking requests'
                  : 'Offline — New booking alerts paused'}
              </Text>
            </View>

            <View style={styles.availabilityToggleContainer}>
              {availabilityUpdating ? (
                <ActivityIndicator size="small" color={Colors.primary} style={{ marginHorizontal: 12 }} />
              ) : (
                <Switch
                  value={isAvailable}
                  onValueChange={handleToggleAvailability}
                  trackColor={{ false: '#e2e8f0', true: '#86efac' }}
                  thumbColor={isAvailable ? '#16a34a' : '#94a3b8'}
                  ios_backgroundColor="#e2e8f0"
                  style={{ transform: [{ scaleX: 1.15 }, { scaleY: 1.15 }] }}
                />
              )}
              <Text
                style={[
                  styles.toggleStateLabel,
                  { color: isAvailable ? '#16a34a' : '#64748b' },
                ]}
              >
                {isAvailable ? 'ON' : 'OFF'}
              </Text>
            </View>
          </View>

          {availabilityFeedback ? (
            <View
              style={[
                styles.feedbackBanner,
                isAvailable ? styles.feedbackBannerOn : styles.feedbackBannerOff,
              ]}
            >
              <Ionicons
                name={isAvailable ? 'checkmark-circle' : 'information-circle'}
                size={14}
                color={isAvailable ? '#15803d' : '#475569'}
              />
              <Text
                style={[
                  styles.feedbackBannerText,
                  { color: isAvailable ? '#15803d' : '#475569' },
                ]}
              >
                {availabilityFeedback}
              </Text>
            </View>
          ) : null}
        </View>

        {/* 1. SERVICE-SPECIFIC OPERATIONAL SECTION (Physiotherapy / OT / Elder Care) */}
        <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
          <Text style={{ fontSize: 13, fontWeight: '900', color: '#0f172a', marginBottom: 8 }}>
            {serviceLabels.sectionTitle}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <TouchableOpacity
              style={{ flex: 1, backgroundColor: '#eff6ff', borderWidth: 1.5, borderColor: '#bfdbfe', borderRadius: 14, padding: 11 }}
              activeOpacity={0.8}
              onPress={() => setActiveKpiSheet('today_bookings')}
            >
              <Ionicons name="calendar-outline" size={18} color="#2563eb" />
              <Text style={{ fontSize: 20, fontWeight: '900', color: '#1d4ed8', marginTop: 5 }}>{todayBookingsCount}</Text>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#0f172a', marginTop: 2 }} numberOfLines={2}>
                {serviceLabels.todayLabel}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ flex: 1, backgroundColor: '#fff7ed', borderWidth: 1.5, borderColor: '#fed7aa', borderRadius: 14, padding: 11 }}
              activeOpacity={0.8}
              onPress={() => setActiveKpiSheet('pending_bookings')}
            >
              <Ionicons name="time-outline" size={18} color="#ea580c" />
              <Text style={{ fontSize: 20, fontWeight: '900', color: '#c2410c', marginTop: 5 }}>{pendingRequestsCount}</Text>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#0f172a', marginTop: 2 }} numberOfLines={2}>
                {serviceLabels.pendingLabel}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ flex: 1, backgroundColor: '#f0f9ff', borderWidth: 1.5, borderColor: '#bae6fd', borderRadius: 14, padding: 11 }}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('ProviderBookings')}
            >
              <Ionicons name="shield-checkmark-outline" size={18} color="#0284c7" />
              <Text style={{ fontSize: 20, fontWeight: '900', color: '#0369a1', marginTop: 5 }}>{activeBookingsDisplayList.length}</Text>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#0f172a', marginTop: 2 }} numberOfLines={2}>
                {serviceLabels.activeLabel}
              </Text>
            </TouchableOpacity>
          </View>

          {/* 2. TOTAL EARNINGS TODAY (PROMINENT GREEN CARD) */}
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => navigation.navigate('ProviderEarnings')}
            style={{
              backgroundColor: '#ecfdf5',
              borderWidth: 1.5,
              borderColor: '#86efac',
              borderRadius: 16,
              padding: 14,
              marginBottom: 14,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
              <View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: '#16a34a', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="wallet-outline" size={22} color="#ffffff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, fontWeight: '900', color: '#15803d', letterSpacing: 0.5 }}>TOTAL EARNINGS TODAY</Text>
                <Text style={{ fontSize: 24, fontWeight: '900', color: '#047857', marginTop: 1 }}>
                  ₹{Math.round(todayNet).toLocaleString('en-IN')}
                </Text>
                <Text style={{ fontSize: 11, fontWeight: '600', color: '#166534', marginTop: 2 }}>
                  Net after fees • {todayCompletedCount} Completed Today
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#059669" />
          </TouchableOpacity>
        </View>

        {/* 3. CURRENT BOOKINGS (STRICTLY ACCEPTED / IN_PROGRESS / PAYMENT_PENDING — NEVER COMPLETED) */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeaderTitle}>Current Bookings</Text>
          <View style={[styles.requestCountBadge, { backgroundColor: '#dbeafe' }]}>
            <Text style={[styles.requestCountBadgeText, { color: '#1d4ed8' }]}>
              {activeBookingsDisplayList.length} Active
            </Text>
          </View>
        </View>

        {activeBookingsDisplayList.length === 0 ? (
          <View style={[styles.emptyRequestsCard, { borderStyle: 'dashed', marginBottom: 14 }]}>
            <Ionicons name="shield-checkmark-outline" size={30} color="#16a34a" />
            <Text style={[styles.emptyRequestsTitle, { marginTop: 8 }]}>No current active visits</Text>
            <Text style={styles.emptyRequestsSubtitle}>
              Accepted visits and in-progress sessions appear here with Maps navigation, OTP verification, and session controls.
            </Text>
          </View>
        ) : (
          activeBookingsDisplayList.map((actItem: any, idx: number) => {
            const isPrimaryTracked = idx === 0 && activeBooking && actItem._id === activeBooking._id;
            return (
              <View key={actItem._id} style={styles.providerActiveCard}>
                <View style={styles.providerActiveHeader}>
                  <View style={styles.activePillLive}>
                    <View style={styles.activePillLiveDot} />
                    <Text style={styles.activePillLiveText}>CURRENT BOOKING</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View
                      style={[
                        styles.activeStatusBadge,
                        actItem.status === 'ACCEPTED' && { backgroundColor: '#dcfce7' },
                        actItem.status === 'IN_PROGRESS' && { backgroundColor: '#e0f2fe' },
                        actItem.status === 'PAYMENT_PENDING' && { backgroundColor: '#ffedd5' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.activeStatusBadgeText,
                          actItem.status === 'ACCEPTED' && { color: '#16a34a' },
                          actItem.status === 'IN_PROGRESS' && { color: '#0284c7' },
                          actItem.status === 'PAYMENT_PENDING' && { color: '#ea580c' },
                        ]}
                      >
                        {actItem.status === 'ACCEPTED'
                          ? 'Ready to Start'
                          : actItem.status === 'IN_PROGRESS'
                          ? 'Service in Progress'
                          : 'Payment Pending'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => {
                        navigation.navigate('ProviderBookingDetails', {
                          bookingId: actItem._id,
                        });
                      }}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      activeOpacity={0.7}
                      style={styles.activeCardDetailsBtn}
                    >
                      <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.providerActiveServiceTitle}>
                  {actItem.serviceId?.name || actItem.serviceCategoryId?.name || 'Healthcare Visit'}
                </Text>

                {isPrimaryTracked && ['ACCEPTED', 'IN_PROGRESS'].includes(actItem.status) && (
                  <LiveTrackingMap
                    userRole="PROVIDER"
                    bookingId={actItem._id}
                    bookingStatus={actItem.status}
                    providerLocation={liveTracking.myLocation}
                    customerLocation={liveTracking.otherLocation}
                    destinationAddress={actItem.serviceAddress || actItem.address}
                    distanceFormatted={liveTracking.distanceFormatted}
                    distanceMeters={liveTracking.distanceMeters}
                    connectionStatus={liveTracking.connectionStatus}
                    lastUpdatedAt={liveTracking.lastUpdatedAt}
                    isStale={liveTracking.isStale}
                    contactName={
                      liveTracking.contact?.name ||
                      actItem.customerContact?.name ||
                      actItem.customer?.fullName ||
                      actItem.customerDetails?.name ||
                      'Patient'
                    }
                    contactPhone={
                      liveTracking.contact?.phone ||
                      actItem.customerContact?.phone ||
                      actItem.customer?.phone ||
                      actItem.customerDetails?.phone
                    }
                    contactCarePulseId={
                      liveTracking.contact?.carePulseId ||
                      actItem.customerContact?.carePulseId ||
                      actItem.customerCarePulseId
                    }
                    locationPermissionDenied={liveTracking.permissionDenied}
                    onRequestPermission={liveTracking.requestPermission}
                  />
                )}

                <View style={styles.providerActivePatientRow}>
                  <Ionicons name="person" size={15} color={Colors.primary} />
                  <Text style={styles.providerActivePatientText}>
                    Patient: {actItem.customer?.fullName || actItem.customerDetails?.name || 'Patient'}
                    {(actItem.customer?.phone || actItem.customerDetails?.phone)
                      ? ` (${actItem.customer?.phone || actItem.customerDetails?.phone})`
                      : ''}
                  </Text>
                </View>

                <View style={styles.providerActiveAddressBox}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                    <Ionicons name="location-sharp" size={18} color={Colors.primary} style={{ marginTop: 2, marginRight: 6 }} />
                    <View style={{ flex: 1 }}>
                      {(() => {
                        const addr = actItem.serviceAddress || actItem.address;
                        const { houseBuilding, streetArea, landmark, cityStatePin } = getFullAddressLines(addr);
                        return (
                          <>
                            {houseBuilding ? <Text style={styles.addressLineText}>{houseBuilding}</Text> : null}
                            {streetArea ? <Text style={styles.addressLineText}>{streetArea}</Text> : null}
                            {landmark ? <Text style={styles.addressSubText}>{landmark}</Text> : null}
                            <Text style={styles.addressBoldText}>{cityStatePin}</Text>
                          </>
                        );
                      })()}
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.googleMapsBtn}
                    onPress={() => openGoogleMaps(actItem.serviceAddress || actItem.address)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="navigate" size={15} color="#ffffff" />
                    <Text style={styles.googleMapsBtnText}>📍 View on Google Maps</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.providerActiveMetaRow}>
                  <View style={styles.metaCol}>
                    <Ionicons name="calendar-outline" size={14} color={Colors.textMuted} />
                    <Text style={styles.metaColText}>
                      {actItem.bookingDate ? new Date(actItem.bookingDate).toDateString() : 'Today'}
                      {actItem.timeSlot?.startTime ? ` • ${actItem.timeSlot.startTime}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.providerActiveAmountText}>
                    ₹{actItem.pricing?.totalAmount || actItem.totalAmount || 450}
                  </Text>
                </View>

                {actItem.status === 'ACCEPTED' && (
                  <TouchableOpacity
                    style={styles.cardStartDutyBtn}
                    onPress={() => {
                      setSelectedBookingId(actItem._id);
                      setOtpCode('');
                      setOtpModalVisible(true);
                    }}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="play-circle" size={18} color="#ffffff" />
                    <Text style={styles.cardStartDutyBtnText}>Start Service (Enter Patient OTP)</Text>
                  </TouchableOpacity>
                )}

                {actItem.status === 'IN_PROGRESS' && (
                  <View style={{ marginTop: 8 }}>
                    <SlideToComplete
                      onComplete={async () => {
                        setActionLoading(true);
                        try {
                          const res = await api.patch(`/bookings/${actItem._id}/complete`);
                          if (res.data?.success) {
                            Alert.alert('Service Completed', 'Session completed! Post-service payment is now due from the patient.');
                            await loadProviderData();
                          } else {
                            Alert.alert('Error', res.data?.message || 'Could not complete service');
                          }
                        } catch (err: any) {
                          Alert.alert('Error', err.response?.data?.message || 'Failed to complete service');
                        } finally {
                          setActionLoading(false);
                        }
                      }}
                      loading={actionLoading}
                      label="Slide or Tap to Complete"
                      completedLabel="Service Completed ✓"
                    />
                  </View>
                )}

                {actItem.status === 'PAYMENT_PENDING' && (
                  <View style={styles.cardPaymentPendingNote}>
                    <Ionicons name="time-outline" size={16} color="#ea580c" />
                    <Text style={styles.cardPaymentPendingText}>
                      Service session complete. Awaiting patient payment of ₹{actItem.pricing?.totalAmount || actItem.totalAmount || 450}.
                    </Text>
                  </View>
                )}
              </View>
            );
          })
        )}

        {/* 4. PAYMENT DUE CARD (PROMINENT RED/ORANGE — TAPS TO COMPLETE HISTORY) */}
        <View style={{ paddingHorizontal: 16, marginTop: 6, marginBottom: 14 }}>
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => setActiveKpiSheet('due_payment')}
            style={{
              backgroundColor: '#fef2f2',
              borderWidth: 1.5,
              borderColor: platformDue > 0 ? '#fca5a5' : '#fed7aa',
              borderRadius: 16,
              padding: 14,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: platformDue > 0 ? '#dc2626' : '#ea580c', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="card-outline" size={20} color="#ffffff" />
                </View>
                <View>
                  <Text style={{ fontSize: 10, fontWeight: '900', color: '#b91c1c', letterSpacing: 0.4 }}>
                    PAYMENT DUE (PLATFORM CHARGES)
                  </Text>
                  <Text style={{ fontSize: 22, fontWeight: '900', color: platformDue > 0 ? '#dc2626' : '#0f172a' }}>
                    ₹{Math.round(platformDue).toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={19} color="#dc2626" />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#fecaca' }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#b91c1c' }}>Pending: ₹{Math.round(platformDue)}</Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#0369a1' }}>Submitted: ₹{Math.round(submittedPlatformFee)}</Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803d' }}>Verified: ₹{Math.round(verifiedPlatformFee)}</Text>
            </View>
            <Text style={{ fontSize: 11, fontWeight: '700', color: '#c2410c', marginTop: 4 }}>
              Due Date: {dueDateLabel}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 5. INCOMING BOOKING REQUESTS */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeaderTitle}>Incoming Booking Requests</Text>
          {newRequests.length > 0 && (
            <View style={styles.requestCountBadge}>
              <Text style={styles.requestCountBadgeText}>{newRequests.length} Pending</Text>
            </View>
          )}
        </View>

        {/* Partner Policies Reminder Bar */}
        <TouchableOpacity
          onPress={() => navigation.navigate('ProviderPolicies')}
          activeOpacity={0.8}
          style={{
            backgroundColor: '#f8fafc',
            borderWidth: 1,
            borderColor: '#cbd5e1',
            borderRadius: 10,
            padding: 10,
            marginBottom: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#0369a1' }}>Partner Policy Reminder</Text>
            <Text style={{ fontSize: 11, color: '#475569', marginTop: 1 }}>
              Accept only bookings you can fulfill on time, verify Start OTP at patient address, and follow Vitlojas safety rules.
            </Text>
          </View>
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#0284c7' }}>View →</Text>
        </TouchableOpacity>

        {loading ? (
          <ActivityIndicator color={Colors.primary} style={{ marginTop: 16, marginBottom: 16 }} />
        ) : newRequests.length === 0 ? (
          <View style={styles.emptyRequestsCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons
                name={isAvailable ? 'radio-outline' : 'moon-outline'}
                size={30}
                color={isAvailable ? '#ea580c' : Colors.textLight}
              />
            </View>
            <Text style={styles.emptyRequestsTitle}>No pending incoming requests</Text>
            <Text style={styles.emptyRequestsSubtitle}>
              {isAvailable
                ? "You're online. New nearby patient requests will appear here instantly."
                : "Ready to Work is OFF. Turn ON above to start receiving new patient visits."}
            </Text>
          </View>
        ) : (
          <View style={styles.requestsListContainer}>
            {newRequests.map((item) => {
              const patientName =
                (typeof item.customerId === 'object' && item.customerId?.fullName) ||
                item.customerDetails?.name ||
                item.customerName ||
                'Patient';
              const patientGender =
                item.customerDetails?.gender || (item as any).patientGender || null;
              const serviceTitle =
                (typeof item.serviceId === 'object' && item.serviceId?.name) ||
                (typeof item.serviceCategoryId === 'object' && item.serviceCategoryId?.name) ||
                item.serviceCategory ||
                'Home Healthcare Visit';
              const addressLine =
                item.serviceAddress?.addressLine1 ||
                item.address?.addressLine1 ||
                'Indore';
              const city = item.serviceAddress?.city || item.address?.city || '';
              const fullAddress = city ? `${addressLine}, ${city}` : addressLine;
              const distanceDisplay = (item as any).distanceKm
                ? `📍 ${(item as any).distanceKm} km • ${fullAddress}`
                : `📍 ${fullAddress}`;
              const estEarning =
                (item.pricing as any)?.providerAmount ||
                (item.pricing as any)?.providerEarning ||
                Math.round((item.pricing?.totalAmount ?? item.totalAmount ?? 450) * 0.9);
              const dateDisplay = `${item.bookingDate ? new Date(item.bookingDate).toDateString() : 'Today'} • ${item.timeSlot?.startTime || 'Day'}`;

              const isAcceptingThis = acceptingId === item._id;
              const isRejectingThis = rejectingId === item._id;

              return (
                <View key={item._id} style={styles.requestCard}>
                  <View style={styles.requestCardHeader}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.requestServiceTitle} numberOfLines={1}>
                        {serviceTitle}
                      </Text>
                      <Text style={styles.requestPatientText} numberOfLines={1}>
                        Patient: {patientName}{patientGender ? ` (${patientGender})` : ''}
                      </Text>
                    </View>
                    <View style={styles.requestAmountPill}>
                      <Text style={styles.requestAmountText}>₹{estEarning}</Text>
                    </View>
                  </View>

                  <View style={styles.requestInfoRow}>
                    <Ionicons name="location-sharp" size={14} color={Colors.primary} />
                    <Text style={styles.requestInfoText} numberOfLines={1}>
                      {distanceDisplay}
                    </Text>
                  </View>

                  <View style={styles.requestInfoRow}>
                    <Ionicons name="calendar-sharp" size={14} color="#ea580c" />
                    <Text style={styles.requestInfoText} numberOfLines={1}>
                      {dateDisplay}
                    </Text>
                  </View>

                  <View style={styles.requestActionRow}>
                    <TouchableOpacity
                      style={styles.cardRejectBtn}
                      onPress={() => handleRejectRequest(item, false)}
                      disabled={isAcceptingThis || isRejectingThis}
                      activeOpacity={0.7}
                    >
                      {isRejectingThis ? (
                        <ActivityIndicator size="small" color={Colors.textMuted} />
                      ) : (
                        <Text style={styles.cardRejectBtnText}>Reject</Text>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.cardAcceptBtn}
                      onPress={() => handleAcceptRequest(item, false)}
                      disabled={isAcceptingThis || isRejectingThis}
                      activeOpacity={0.8}
                    >
                      {isAcceptingThis ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <ActivityIndicator size="small" color="#ffffff" />
                          <Text style={styles.cardAcceptBtnText}>Accepting...</Text>
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Ionicons name="checkmark-circle" size={16} color="#ffffff" />
                          <Text style={styles.cardAcceptBtnText}>Accept</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* 5. RECENT COMPLETED BOOKINGS */}
        {completedBookings.length > 0 && (
          <View style={{ marginTop: 18 }}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeaderTitle}>Recent Completed Bookings</Text>
              <TouchableOpacity onPress={() => navigation.navigate('ProviderBookings')}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.primary }}>View All →</Text>
              </TouchableOpacity>
            </View>
            {completedBookings.slice(0, 5).map((b: any) => (
              <TouchableOpacity
                key={b._id}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 8,
                  borderWidth: 1,
                  borderColor: '#e2e8f0',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
                activeOpacity={0.75}
                onPress={() => navigation.navigate('ProviderBookingDetails', { bookingId: b._id })}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#0f172a' }} numberOfLines={1}>
                    {b.serviceId?.name || 'Healthcare Visit'}
                  </Text>
                  <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }} numberOfLines={1}>
                    Patient: {b.customerDetails?.name || 'Patient'} • #{b.bookingNumber}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 14, fontWeight: '900', color: '#15803d' }}>
                    ₹{b.pricing?.providerEarning || b.pricing?.totalAmount || 0}
                  </Text>
                  <Text style={{ fontSize: 10, fontWeight: '700', color: '#16a34a', marginTop: 2 }}>
                    {b.status}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={{ height: 30 }} />
      </ScrollView>

      {/* 5. INSTANT POPUP MODAL FOR NEW BOOKING REQUESTS */}
      <Modal
        visible={!!activePopupRequest && isAvailable}
        transparent
        animationType="fade"
        onRequestClose={() => setActivePopupRequest(null)}
      >
        <View style={styles.popupOverlay}>
          <View style={styles.popupCard}>
            {/* Header with Cut / Close (X) button */}
            <View style={styles.popupHeaderRow}>
              <View style={styles.popupBellCircle}>
                <Ionicons name="notifications" size={22} color="#ffffff" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.popupBadge}>NEW ASSIGNMENT</Text>
                <Text style={styles.popupTitle}>New Booking Request</Text>
              </View>

              {/* CUT / CLOSE BUTTON - Safely dismiss without rejecting */}
              <TouchableOpacity
                style={styles.popupCloseBtn}
                onPress={() => {
                  setActivePopupRequest(null);
                }}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            {/* Request Content Box */}
            <View style={styles.popupContentBox}>
              <Text style={styles.popupServiceText} numberOfLines={2}>
                {activeServiceTitle}
              </Text>
              <Text style={styles.popupPatientName}>
                Patient: {activePatientName} {activePatientPhone ? `(${activePatientPhone})` : ''}
              </Text>

              {/* Patient Notes/Symptoms if provided */}
              {(activePopupRequest?.notes || (activePopupRequest as any)?.patientNotes) ? (
                <View style={styles.popupNotesBox}>
                  <Ionicons name="document-text" size={13} color="#0284c7" />
                  <Text style={styles.popupNotesText} numberOfLines={2}>
                    {activePopupRequest?.notes || (activePopupRequest as any)?.patientNotes}
                  </Text>
                </View>
              ) : null}

              {/* Full Structured Address Section */}
              <View style={styles.popupAddressBox}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                  <Ionicons name="location-sharp" size={16} color={Colors.primary} style={{ marginTop: 2, marginRight: 6 }} />
                  <View style={{ flex: 1 }}>
                    {(() => {
                      const addr = activePopupRequest?.serviceAddress || (activePopupRequest as any)?.address;
                      const { houseBuilding, streetArea, landmark, cityStatePin, fullAddress } = getFullAddressLines(addr);
                      const displayLine = houseBuilding || streetArea || fullAddress || 'Indore';
                      const subLine = houseBuilding && streetArea ? streetArea : '';
                      return (
                        <>
                          <Text style={styles.popupAddressLine}>{displayLine}</Text>
                          {subLine ? <Text style={styles.popupAddressLine}>{subLine}</Text> : null}
                          {landmark ? <Text style={styles.popupAddressSub}>{landmark}</Text> : null}
                          <Text style={styles.popupAddressBold}>{cityStatePin}</Text>
                        </>
                      );
                    })()}
                  </View>
                </View>

                {/* View on Google Maps Button with REAL latitude & longitude */}
                <TouchableOpacity
                  style={styles.popupGoogleMapsBtn}
                  onPress={() => openGoogleMaps(activePopupRequest?.serviceAddress || (activePopupRequest as any)?.address)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="navigate" size={13} color="#ffffff" />
                  <Text style={styles.popupGoogleMapsBtnText}>📍 View on Google Maps</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.popupMetaRow}>
                <Ionicons name="time" size={14} color={Colors.primary} />
                <Text style={styles.popupMetaText} numberOfLines={1}>
                  {activeDateTimeText}
                </Text>
              </View>

              <View style={styles.popupPriceRow}>
                <Text style={styles.popupPriceLabel}>Booking Amount:</Text>
                <Text style={styles.popupPriceValue}>₹{activeAmount}</Text>
              </View>
            </View>

            {/* View Full Details Action (Allows seeing all details without rejecting) */}
            <TouchableOpacity
              style={styles.popupViewDetailsBtn}
              onPress={() => {
                const bId = activePopupRequest?._id;
                setActivePopupRequest(null);
                if (bId) {
                  navigation.navigate('ProviderBookingDetails', { bookingId: bId });
                }
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="eye-outline" size={16} color={Colors.primary} />
              <Text style={styles.popupViewDetailsBtnText}>View Full Details & Location</Text>
              <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
            </TouchableOpacity>

            {/* Action Buttons */}
            <View style={styles.popupBtnRow}>
              <TouchableOpacity
                style={styles.popupRejectBtn}
                onPress={() => handleRejectRequest(activePopupRequest, true)}
                disabled={
                  acceptingId === activePopupRequest?._id ||
                  rejectingId === activePopupRequest?._id
                }
                activeOpacity={0.7}
              >
                {rejectingId === activePopupRequest?._id ? (
                  <ActivityIndicator color={Colors.textMuted} size="small" />
                ) : (
                  <Text style={styles.popupRejectText}>Reject</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.popupAcceptBtn}
                onPress={() => handleAcceptRequest(activePopupRequest, true)}
                disabled={
                  acceptingId === activePopupRequest?._id ||
                  rejectingId === activePopupRequest?._id
                }
                activeOpacity={0.8}
              >
                {acceptingId === activePopupRequest?._id ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <ActivityIndicator color="#ffffff" size="small" />
                    <Text style={styles.popupAcceptText}>Accepting...</Text>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                    <Text style={styles.popupAcceptText}>Accept</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 6. Pay Platform Due Modal */}
      <Modal visible={payDueModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.dueBadgeIcon}>
                <Ionicons name="wallet-outline" size={24} color={Colors.danger} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Clear Platform Due</Text>
                <Text style={styles.modalSubtitle}>Pay platform commission share for cash visits</Text>
              </View>
              <TouchableOpacity onPress={() => setPayDueModalVisible(false)}>
                <Ionicons name="close-circle" size={24} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.dueAmountBox}>
              <Text style={styles.dueAmountLabel}>Total Platform Fee Due</Text>
              <Text style={styles.dueAmountValue}>₹{platformDue}</Text>
            </View>

            <View style={styles.upiInfoCard}>
              <Text style={styles.upiInfoTitle}>Payment Instructions:</Text>
              <Text style={styles.upiInfoDesc}>
                Transfer ₹{platformDue} via UPI to <Text style={{ fontWeight: '800', color: Colors.primary }}>vitlojas.pay@upi</Text>
              </Text>
            </View>

            <Text style={styles.inputLabel}>UPI / Bank Ref No. (Optional)</Text>
            <TextInput
              style={styles.textInput}
              placeholder={`UPI-CASH-${Date.now().toString().slice(-6)}`}
              placeholderTextColor={Colors.textLight}
              value={customTxnRef}
              onChangeText={setCustomTxnRef}
            />

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setPayDueModalVisible(false)}
                disabled={actionLoading}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: Colors.danger }]}
                onPress={handleConfirmPayDue}
                disabled={actionLoading || platformDue <= 0}
              >
                {actionLoading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.btnTextWhite}>Confirm & Pay ₹{platformDue}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 7. Start Visit OTP Modal */}
      <Modal visible={otpModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Enter Start OTP</Text>
            <Text style={styles.modalDesc}>
              Ask the patient for the 4-digit start OTP shown on their Vitlojas app to commence treatment.
            </Text>

            <TextInput
              style={styles.otpInput}
              placeholder="1234"
              placeholderTextColor={Colors.textLight}
              value={otpCode}
              onChangeText={setOtpCode}
              keyboardType="numeric"
              maxLength={4}
              autoFocus
            />

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setOtpModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleVerifyOtpAndStart}
                disabled={actionLoading}
              >
                {actionLoading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.btnTextWhite}>Verify & Start</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 8. KPI DETAIL SHEET MODAL (Today's Bookings, Today's Earnings, Pending Bookings, Due Payment) */}
      <ProviderKpiSheetModal
        visibleType={activeKpiSheet}
        onClose={() => setActiveKpiSheet(null)}
        todayBookingsList={todayBookingsList}
        todayEarningsTotal={todayNet}
        todayPlatformCommission={todayPlatformCommission}
        pendingRequests={newRequests}
        cashPayables={cashPayables}
        totalDueAmount={platformDue}
        acceptingId={acceptingId}
        rejectingId={rejectingId}
        onAcceptRequest={(item) => handleAcceptRequest(item, false)}
        onRejectRequest={(item) => handleRejectRequest(item, false)}
        onOpenPayDue={() => setPayDueModalVisible(true)}
        onOpenEarnings={() => navigation.navigate('ProviderEarnings')}
        onOpenBookings={() => navigation.navigate('ProviderBookings')}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },

  // Ready to Work Availability Card
  availabilityCard: {
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  availabilityMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  availabilityTextContainer: {
    flex: 1,
    paddingRight: 8,
  },
  availabilityCardTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  availabilityStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  availabilityStatusDot: {
    fontSize: 13,
  },
  availabilityStatusHeadline: {
    fontSize: 16,
    fontWeight: '800',
  },
  availabilityStatusSubtitle: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  availabilityToggleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  toggleStateLabel: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 3,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  feedbackBannerOn: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  feedbackBannerOff: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  feedbackBannerText: {
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },

  // THREE VERY SMALL & COMPACT SUMMARY BOXES (~70-80px Height)
  miniSummaryRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 12,
    gap: 8,
  },
  miniSummaryBox: {
    flex: 1,
    height: 74,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  miniSummaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  miniSummaryEmoji: {
    fontSize: 13,
  },
  miniSummaryTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  miniSummaryValue: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.textMain,
  },

  // Section Header: New Booking Requests
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginBottom: 10,
    marginTop: 4,
  },
  sectionHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  requestCountBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  requestCountBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },

  // Empty State
  emptyRequestsCard: {
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    marginTop: 4,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyRequestsTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 4,
  },
  emptyRequestsSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 12,
  },

  // New Request Cards List
  requestsListContainer: {
    marginHorizontal: 16,
    gap: 12,
  },
  requestCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  requestCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  requestServiceTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 2,
  },
  requestPatientText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  requestAmountPill: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  requestAmountText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#065f46',
  },
  requestInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  requestInfoText: {
    fontSize: 12,
    color: Colors.textMuted,
    flex: 1,
  },
  requestActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  cardRejectBtn: {
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardRejectBtnText: {
    color: Colors.textMuted,
    fontWeight: '700',
    fontSize: 13,
  },
  cardAcceptBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardAcceptBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },

  // Instant Popup Modal Styles
  popupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  popupCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  popupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  popupBellCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.8,
  },
  popupTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: Colors.textMain,
  },
  popupContentBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  popupServiceText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 4,
  },
  popupPatientName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
    marginBottom: 10,
  },
  popupMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  popupMetaText: {
    fontSize: 12,
    color: Colors.textMuted,
    flex: 1,
  },
  popupPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  popupPriceLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  popupPriceValue: {
    fontSize: 20,
    fontWeight: '900',
    color: '#059669',
  },
  popupBtnRow: {
    flexDirection: 'row',
    gap: 12,
  },
  popupRejectBtn: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupRejectText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  popupAcceptBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupAcceptText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },

  // Verification & Pending States
  pendingContainer: {
    padding: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pendingCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 24,
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  pendingIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  pendingStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  pendingStatusPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
  },
  pendingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
    textAlign: 'center',
  },
  pendingSubtitleHindi: {
    fontSize: 12,
    color: '#b45309',
    fontWeight: '700',
    marginTop: 2,
    marginBottom: 10,
  },
  pendingDesc: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  pendingSelfieRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    width: '100%',
    marginBottom: 16,
  },
  pendingSelfieThumb: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  pendingSelfieTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
  },
  pendingSelfieDesc: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  checkStatusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    width: '100%',
  },
  btnTextWhite: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },

  // Modals generic
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 22,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
  },
  modalSubtitle: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  modalDesc: {
    fontSize: 13,
    color: Colors.textMuted,
    marginBottom: 16,
  },
  dueBadgeIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dueAmountBox: {
    backgroundColor: '#fff1f2',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecdd3',
    alignItems: 'center',
    marginBottom: 14,
  },
  dueAmountLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#9f1239',
  },
  dueAmountValue: {
    fontSize: 26,
    fontWeight: '900',
    color: '#9f1239',
    marginTop: 2,
  },
  upiInfoCard: {
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  upiInfoTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
    marginBottom: 4,
  },
  upiInfoDesc: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 16,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.textMain,
    marginBottom: 16,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  modalConfirmBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  otpInput: {
    backgroundColor: Colors.borderLight,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    height: 50,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 6,
    color: Colors.textMain,
    marginBottom: 18,
  },

  // Active Ongoing Booking Card (Provider Home)
  providerActiveCard: {
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    borderRadius: 18,
    padding: 16,
    borderWidth: 2,
    borderColor: '#38bdf8',
    elevation: 4,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  providerActiveHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  activePillLive: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activePillLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22c55e',
    marginRight: 6,
  },
  activePillLiveText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  activeStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  activeStatusBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  activeCardDetailsBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerActiveServiceTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 6,
  },
  providerActivePatientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  providerActivePatientText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  providerActiveAddressBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  addressLineText: {
    fontSize: 13,
    color: Colors.textMain,
    fontWeight: '600',
    lineHeight: 18,
  },
  addressSubText: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
    marginTop: 2,
  },
  addressBoldText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
    marginTop: 2,
  },
  googleMapsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginTop: 8,
    gap: 6,
  },
  googleMapsBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  providerActiveMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  metaCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaColText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  providerActiveAmountText: {
    fontSize: 17,
    fontWeight: '900',
    color: Colors.primary,
  },
  cardStartDutyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 12,
    gap: 6,
  },
  cardStartDutyBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  cardPaymentPendingNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    gap: 8,
  },
  cardPaymentPendingText: {
    fontSize: 12,
    color: '#9a3412',
    fontWeight: '700',
    flex: 1,
    lineHeight: 16,
  },

  // Popup Address Box Styles
  popupAddressBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  popupAddressLine: {
    fontSize: 13,
    color: Colors.textMain,
    fontWeight: '600',
    lineHeight: 17,
  },
  popupAddressSub: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
    marginTop: 1,
  },
  popupAddressBold: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
    marginTop: 1,
  },
  popupGoogleMapsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: 6,
    gap: 5,
  },
  popupGoogleMapsBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  popupCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  popupNotesBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 8,
  },
  popupNotesText: {
    fontSize: 12,
    color: '#0369a1',
    fontWeight: '600',
    flex: 1,
  },
  popupViewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eff6ff',
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
    gap: 6,
  },
  popupViewDetailsBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
  headerAvailabilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  headerAvailabilityDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  headerAvailabilityText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  dashboardVerPendingBanner: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  dashboardVerPendingTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400e',
  },
  dashboardVerPendingSub: {
    fontSize: 12,
    color: '#b45309',
    marginTop: 2,
    lineHeight: 16,
  },
  dashboardVerActionBtn: {
    backgroundColor: '#d97706',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  dashboardVerActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  dashboardVerRejectedBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  dashboardVerRejectedTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#991b1b',
  },
  dashboardVerRejectedSub: {
    fontSize: 12,
    color: '#b91c1c',
    marginTop: 2,
    lineHeight: 16,
  },
});
