import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  Image,
  Linking,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api, {
  getApiBaseUrl,
  isNetworkOrTimeoutError,
  withServerAutoResolveRetry,
} from '../../api/client';
import { ServiceCategory, Service } from '../../types';
import { Ionicons } from '@expo/vector-icons';
import { formatDuration } from '../../utils/formatters';
import { PreviousProvidersModal } from '../../components/common/PreviousProvidersModal';
import { VitlojasLogo } from '../../components/common/VitlojasLogo';
import { formatCategoryName, formatProviderName } from '../../utils/nameUtils';
import { sortServicesWithLabPriceOrder } from '../../utils/serviceSorting';

export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [activeBooking, setActiveBooking] = useState<any | null>(null);
  const [rejectedBooking, setRejectedBooking] = useState<any | null>(null);
  const [previousModalVisible, setPreviousModalVisible] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const loadingCatalogRef = useRef(false);
  const needsCatalogReloadRef = useRef(true);

  const fetchUnreadNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      if (res.data?.success && res.data.unreadCount !== undefined) {
        setUnreadNotifCount(res.data.unreadCount);
      }
    } catch (e) {
      // silent fallback
    }
  };

  const fetchActiveBooking = async () => {
    try {
      const res = await api.get('/bookings/active');
      if (res.data.success && res.data.hasActive && res.data.booking) {
        setActiveBooking(res.data.booking);
        setRejectedBooking(null);
      } else {
        setActiveBooking(null);
        if (res.data.rejectedBooking) {
          setRejectedBooking(res.data.rejectedBooking);
        } else {
          setRejectedBooking(null);
        }
      }
    } catch (e) {
      setActiveBooking(null);
    }
  };

  const fetchCatalogOnce = async () => {
    const [catRes, srvRes] = await Promise.all([
      api.get('/services/categories'),
      api.get('/services'),
    ]);
    let loadedCatsCount = 0;
    let loadedServicesCount = 0;

    if (catRes.data.success) {
      const rawCats: ServiceCategory[] = catRes.data.categories || [];
      const seen = new Set<string>();
      const dedupedCats = rawCats
        .map((c) => ({ ...c, name: formatCategoryName(c.name) }))
        .filter((c) => {
          const key = c.name.toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      loadedCatsCount = dedupedCats.length;
      setCategories(dedupedCats);
    }
    if (srvRes.data.success) {
      const list = sortServicesWithLabPriceOrder<Service>(srvRes.data.services || []);
      loadedServicesCount = list.length;
      setServices(list);
    }
    needsCatalogReloadRef.current = loadedCatsCount === 0 || loadedServicesCount === 0;
    setCatalogError(null);
  };

  const loadData = async () => {
    if (loadingCatalogRef.current) return;
    loadingCatalogRef.current = true;
    try {
      await withServerAutoResolveRetry(fetchCatalogOnce);
      await fetchActiveBooking();
    } catch (e: any) {
      console.warn('Failed to load services on mobile:', e);
      needsCatalogReloadRef.current = true;
      const targetUrl = getApiBaseUrl();
      setCatalogError(
        isNetworkOrTimeoutError(e)
          ? `Cannot connect to Vitlojas backend (${targetUrl}). Ensure the backend/API Gateway is running on port 5000 and your phone is on the same Wi-Fi.`
          : e?.response?.data?.message || `Failed to load services from ${targetUrl}.`
      );
    } finally {
      loadingCatalogRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchActiveBooking();
      fetchUnreadNotifications();
      if (needsCatalogReloadRef.current) {
        loadData();
      }
      const interval = setInterval(() => {
        fetchActiveBooking();
        fetchUnreadNotifications();
        if (needsCatalogReloadRef.current) {
          loadData();
        }
      }, 5000);
      return () => clearInterval(interval);
    }, [])
  );

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
    fetchUnreadNotifications();
  };

  const getCategoryIcon = (slug?: string): any => {
    switch (slug) {
      case 'nursing-care':
        return 'medkit';
      case 'elder-care':
      case 'elderly-care':
        return 'heart';
      case 'physiotherapy':
        return 'fitness';
      case 'occupational-therapy':
        return 'accessibility';
      case 'lab-test':
      case 'lab-tests':
        return 'flask';
      case 'doctor-visit':
        return 'person';
      default:
        return 'pulse';
    }
  };

  // Belt-and-suspenders role guard: Customer Homepage must NEVER render for non-Customer roles
  if (user && String(user.role || '').toUpperCase().trim() !== 'CUSTOMER') {
    return null;
  }

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.topBar}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <View style={{ marginBottom: 6 }}>
            <VitlojasLogo size="sm" variant="full" theme="light" subtitle="Your Health, Our Care." />
          </View>
          <Text style={styles.welcomeText}>Hello, {user?.fullName || 'Patient'} 👋</Text>
          <Text style={styles.headerLocation}>
            <Ionicons name="location-sharp" size={14} color={Colors.primary} /> Verified Doorstep Healthcare • Indore
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TouchableOpacity
            style={styles.profileAvatar}
            onPress={() => navigation.navigate('Cart')}
            accessibilityLabel="Diagnostic Cart"
          >
            <Ionicons name="cart-outline" size={20} color={Colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.profileAvatar}
            onPress={() => navigation.navigate('MyLabReports')}
            accessibilityLabel="My Lab Reports"
          >
            <Ionicons name="document-text-outline" size={20} color={Colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.profileAvatar}
            onPress={() => navigation.navigate('Notifications')}
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={20} color={Colors.primary} />
            {unreadNotifCount > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.profileAvatar}
            onPress={() => navigation.navigate('CustomerProfileMenu')}
            accessibilityLabel="Customer Profile Menu"
          >
            <Ionicons name="person" size={20} color={Colors.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollBody}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Quick Search Bar */}
        <TouchableOpacity
          style={styles.homeSearchBar}
          onPress={() => navigation.navigate('BookService', { openPicker: true })}
          activeOpacity={0.85}
        >
          <Ionicons name="search" size={18} color={Colors.primary} />
          <Text style={styles.homeSearchPlaceholder}>
            Search all medical services, tests, therapies...
          </Text>
          <View style={styles.searchBadge}>
            <Text style={styles.searchBadgeText}>Search</Text>
          </View>
        </TouchableOpacity>

        {/* ACTIVE BOOKING CARD (PERSISTENT ON CUSTOMER HOME UNTIL PAID) */}
        {activeBooking && (
          <TouchableOpacity
            style={styles.customerActiveCard}
            onPress={() => {
              if (['REQUESTED', 'SEARCHING', 'PENDING'].includes(activeBooking.status)) {
                navigation.navigate('FindingProvider', {
                  bookingId: activeBooking._id,
                  initialNearbyCount: activeBooking.nearbyProviderCount || 8,
                  serviceName: activeBooking.serviceId?.name,
                  categoryName: activeBooking.serviceCategoryId?.name,
                  addressText: activeBooking.serviceAddress?.addressLine1,
                  city: activeBooking.serviceAddress?.city,
                  totalAmount: activeBooking.pricing?.totalAmount,
                });
              } else {
                navigation.navigate('MyBookingsTab', {
                  screen: 'BookingDetail',
                  params: { bookingId: activeBooking._id },
                });
              }
            }}
            activeOpacity={0.92}
          >
            {/* Header: Active Badge & Status Badge */}
            <View style={styles.customerActiveHeader}>
              <View style={styles.activePillLive}>
                <View style={styles.activePillLiveDot} />
                <Text style={styles.activePillLiveText}>ACTIVE BOOKING</Text>
              </View>
              <View
                style={[
                  styles.customerStatusPill,
                  ['REQUESTED', 'SEARCHING', 'PENDING'].includes(activeBooking.status) && { backgroundColor: '#fef3c7' },
                  activeBooking.status === 'ACCEPTED' && { backgroundColor: '#dcfce7' },
                  activeBooking.status === 'IN_PROGRESS' && { backgroundColor: '#e0f2fe' },
                  ['PAYMENT_PENDING', 'COMPLETED'].includes(activeBooking.status) && { backgroundColor: '#ffedd5' },
                ]}
              >
                <Text
                  style={[
                    styles.customerStatusPillText,
                    ['REQUESTED', 'SEARCHING', 'PENDING'].includes(activeBooking.status) && { color: '#b45309' },
                    activeBooking.status === 'ACCEPTED' && { color: '#16a34a' },
                    activeBooking.status === 'IN_PROGRESS' && { color: '#0284c7' },
                    ['PAYMENT_PENDING', 'COMPLETED'].includes(activeBooking.status) && { color: '#ea580c' },
                  ]}
                >
                  {['REQUESTED', 'SEARCHING', 'PENDING'].includes(activeBooking.status)
                    ? 'Waiting for Provider'
                    : activeBooking.status === 'ACCEPTED'
                    ? 'Provider Accepted'
                    : activeBooking.status === 'IN_PROGRESS'
                    ? 'Service in Progress'
                    : 'Service Completed • Payment Due'}
                </Text>
              </View>
            </View>

            {/* Service Title & Amount */}
            <View style={styles.customerActiveServiceRow}>
              <Text style={styles.customerActiveServiceTitle}>
                {activeBooking.serviceId?.name || activeBooking.serviceCategoryId?.name || 'Home Healthcare Visit'}
              </Text>
              <Text style={styles.customerActivePrice}>
                ₹{activeBooking.pricing?.totalAmount || 450}
              </Text>
            </View>

            {/* Provider Section (if assigned or searching) */}
            {(activeBooking.providerContact || activeBooking.assignedProvider) ? (
              <View style={styles.customerActiveProviderBox}>
                <View style={styles.providerAvatarSmall}>
                  {(activeBooking.providerPhotoSnapshot || activeBooking.providerContact?.photo || activeBooking.assignedProvider?.photo) ? (
                    <Image
                      source={{ uri: activeBooking.providerPhotoSnapshot || activeBooking.providerContact?.photo || activeBooking.assignedProvider?.photo }}
                      style={styles.providerAvatarImg}
                    />
                  ) : (
                    <Ionicons name="person" size={20} color={Colors.primary} />
                  )}
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={styles.customerActiveProviderName} numberOfLines={1}>
                      {activeBooking.providerContact?.name || activeBooking.assignedProvider?.fullName || 'Verified Specialist'}
                    </Text>
                    {activeBooking.liveTracking?.distanceFormatted ? (
                      <View style={{ backgroundColor: '#ecfdf5', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#059669' }}>
                          📍 {activeBooking.liveTracking.distanceFormatted}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.customerActiveProviderSub}>
                    ID: {activeBooking.providerContact?.carePulseId || activeBooking.providerCarePulseId || 'CP-PRV'} • Verified Specialist ✓
                  </Text>
                </View>

                {/* Call Provider Button */}
                {['ACCEPTED', 'IN_PROGRESS'].includes(activeBooking.status) &&
                (activeBooking.providerContact?.phone || activeBooking.assignedProvider?.phone) ? (
                  <TouchableOpacity
                    style={{
                      backgroundColor: '#16a34a',
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 8,
                      marginLeft: 8,
                      gap: 4,
                    }}
                    onPress={() => {
                      const ph = activeBooking.providerContact?.phone || activeBooking.assignedProvider?.phone;
                      Linking.openURL(`tel:${ph}`);
                    }}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="call" size={14} color="#ffffff" />
                    <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>Call</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <View style={styles.customerSearchingSubBox}>
                <Ionicons name="radio" size={16} color="#d97706" />
                <Text style={styles.customerSearchingText}>
                  Finding nearby specialist... ({activeBooking.nearbyProviderCount || 8} nearby)
                </Text>
              </View>
            )}

            {/* Start OTP Callout (If Accepted) */}
            {activeBooking.status === 'ACCEPTED' && activeBooking.serviceOtp ? (
              <View style={styles.customerOtpCallout}>
                <Ionicons name="key" size={16} color="#15803d" />
                <Text style={styles.customerOtpText}>
                  Service Start OTP:{' '}
                  <Text style={styles.customerOtpDigits}>{activeBooking.serviceOtp}</Text>
                </Text>
              </View>
            ) : null}

            {/* Address & Time Row */}
            <View style={styles.customerActiveAddressRow}>
              <Ionicons name="location-outline" size={14} color={Colors.textMuted} />
              <Text style={styles.customerActiveAddressText} numberOfLines={1}>
                {[
                  activeBooking.serviceAddress?.houseNumber,
                  activeBooking.serviceAddress?.street,
                  activeBooking.serviceAddress?.area,
                  activeBooking.serviceAddress?.city,
                ].filter(Boolean).join(', ') || activeBooking.serviceAddress?.addressLine1 || 'Indore'}
              </Text>
            </View>

            <View style={styles.customerActiveTimeRow}>
              <Ionicons name="time-outline" size={14} color={Colors.textMuted} />
              <Text style={styles.customerActiveTimeText}>
                {activeBooking.bookingDate ? new Date(activeBooking.bookingDate).toDateString() : 'Today'}
                {activeBooking.timeSlot?.startTime ? ` • ${activeBooking.timeSlot.startTime}` : ''}
              </Text>
            </View>

            {/* Bottom Actions: Pay Now button if PAYMENT_PENDING, or Tap hint */}
            {['PAYMENT_PENDING', 'COMPLETED'].includes(activeBooking.status) ? (
              <TouchableOpacity
                style={styles.customerPayNowBtn}
                onPress={() => {
                  navigation.navigate('MyBookingsTab', {
                    screen: 'BookingDetail',
                    params: { bookingId: activeBooking._id, openPayment: true },
                  });
                }}
                activeOpacity={0.88}
              >
                <Ionicons name="card" size={16} color="#ffffff" />
                <Text style={styles.customerPayNowBtnText}>
                  Pay Now • ₹{activeBooking.pricing?.totalAmount || 450}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.customerActiveTapRow}>
                <Text style={styles.customerActiveTapText}>
                  {['REQUESTED', 'SEARCHING', 'PENDING'].includes(activeBooking.status)
                    ? 'Tap to view live search radar ›'
                    : 'Tap to view appointment details ›'}
                </Text>
                <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
              </View>
            )}
          </TouchableOpacity>
        )}

        {/* REJECTED BOOKING NOTIFICATION CARD (SHOWN ON CUSTOMER HOME WHEN REQUEST WAS REJECTED) */}
        {!activeBooking && rejectedBooking && (
          <View style={styles.homeRejectedCard}>
            <View style={styles.homeRejectedTopRow}>
              <View style={styles.homeRejectedBadge}>
                <Ionicons name="close-circle" size={14} color="#dc2626" />
                <Text style={styles.homeRejectedBadgeText}>REQUEST REJECTED</Text>
              </View>
              <TouchableOpacity
                onPress={() => setRejectedBooking(null)}
                style={styles.homeRejectedDismissBtn}
              >
                <Ionicons name="close" size={16} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.homeRejectedContentRow}>
              <View style={styles.homeRejectedAvatarBox}>
                <Ionicons name="person-remove" size={24} color="#dc2626" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.homeRejectedProviderName}>
                  {rejectedBooking.providerId?.fullName || rejectedBooking.assignedProvider?.fullName || 'Specialist'}
                </Text>
                <Text style={styles.homeRejectedCategoryText}>
                  {rejectedBooking.serviceCategoryId?.name || 'Healthcare Service'} • {rejectedBooking.serviceId?.name || 'Visit'}
                </Text>
                <Text style={styles.homeRejectedDesc}>
                  {rejectedBooking.rejectionReason
                    ? `Reason: "${rejectedBooking.rejectionReason}"`
                    : 'Provider declined your booking request.'}
                </Text>
              </View>
            </View>

            <View style={styles.homeRejectedActionsRow}>
              <TouchableOpacity
                style={styles.homeFindAvailableBtn}
                onPress={() => {
                  const provId = rejectedBooking.providerId?._id || rejectedBooking.providerId;
                  navigation.navigate('BookService', {
                    service: rejectedBooking.serviceId,
                    category: rejectedBooking.serviceCategoryId,
                    categoryId: (rejectedBooking.serviceCategoryId as any)?._id || rejectedBooking.serviceCategoryId,
                    serviceId: (rejectedBooking.serviceId as any)?._id || rejectedBooking.serviceId,
                    excludeProviderIds: provId ? [provId.toString()] : [],
                    rebookedFromBookingId: rejectedBooking._id,
                    autoSearchAvailable: true,
                    bookingFor: rejectedBooking.bookingFor,
                    patientType: rejectedBooking.patientType,
                    preferredProviderGender: rejectedBooking.preferredProviderGender,
                  });
                }}
                activeOpacity={0.85}
              >
                <Ionicons name="locate" size={14} color="#ffffff" />
                <Text style={styles.homeFindAvailableBtnText}>Find Available Provider</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.homePreviousBookedBtn}
                onPress={() => setPreviousModalVisible(true)}
                activeOpacity={0.85}
              >
                <Ionicons name="repeat" size={14} color={Colors.primary} />
                <Text style={styles.homePreviousBookedBtnText}>Previously Booked</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Hero Banner with Official Vitlojas Brand Identity */}
        <View style={styles.heroCard}>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>⚡ VERIFIED DOORSTEP HEALTHCARE</Text>
          </View>
          <Text style={styles.brandHeroTitle}>VITLOJAS</Text>
          <Text style={styles.brandHeroTagline}>Your Health, Our Care.</Text>
          <Text style={styles.heroSubtitle}>
            Certified physiotherapists, occupational therapists, elder care attendants, & pathology labs visiting your home in Indore.
          </Text>

          <TouchableOpacity
            style={styles.heroBtn}
            onPress={() => {
              navigation.navigate('BookService', { openPicker: true });
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.heroBtnText}>Book Home Visit</Text>
            <Ionicons name="arrow-forward" size={16} color={Colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Categories Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Healthcare Categories</Text>
        </View>

        {loading ? (
          <ActivityIndicator color={Colors.primary} style={{ marginVertical: 20 }} />
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScroll}
          >
            {categories.map((cat) => (
              <TouchableOpacity
                key={cat._id}
                style={styles.categoryPill}
                onPress={() => {
                  const match = services.find((s) => {
                    const catId = typeof s.categoryId === 'object' ? s.categoryId._id : s.categoryId;
                    return catId === cat._id;
                  });
                  navigation.navigate('BookService', { service: match, category: cat });
                }}
              >
                <View style={styles.catIconCircle}>
                  <Ionicons name={getCategoryIcon(cat.slug)} size={20} color={Colors.primary} />
                </View>
                <Text style={styles.catName} numberOfLines={1}>
                  {formatCategoryName(cat.name)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Popular Services Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Available Medical Services</Text>
        </View>

        {!loading && catalogError && services.length === 0 ? (
          <View style={styles.catalogErrorCard}>
            <Ionicons name="cloud-offline-outline" size={28} color={Colors.danger} />
            <Text style={styles.catalogErrorTitle}>Services Unavailable</Text>
            <Text style={styles.catalogErrorText}>{catalogError}</Text>
            <TouchableOpacity style={styles.catalogRetryBtn} onPress={onRefresh} activeOpacity={0.85}>
              <Ionicons name="refresh" size={16} color="#ffffff" />
              <Text style={styles.catalogRetryBtnText}>Retry Connection</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.servicesGrid}>
          {services.map((srv) => (
            <TouchableOpacity
              key={srv._id}
              style={styles.serviceCard}
              onPress={() => navigation.navigate('BookService', { service: srv })}
              activeOpacity={0.8}
            >
              <View style={styles.serviceHeader}>
                <View style={styles.serviceIconBadge}>
                  <Ionicons name="medkit-outline" size={20} color={Colors.primary} />
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.priceTag}>₹{srv.basePrice}</Text>
                  {srv.originalPrice && srv.originalPrice > srv.basePrice ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <Text style={styles.originalPriceTag}>₹{srv.originalPrice}</Text>
                      <Text style={styles.discountTagText}>{srv.discountPercent || 20}% OFF</Text>
                    </View>
                  ) : null}
                  {/* Visit Charges Label for Blood Tests */}
                  {(srv.testCategory === 'Blood Test' || (typeof srv.categoryId === 'object' && ((srv.categoryId as any)?.slug?.includes('lab') || (srv.categoryId as any)?.name?.toLowerCase()?.includes('lab')))) ? (
                    <View style={{ marginTop: 3 }}>
                      {srv.visitChargeType === 'PAID' && (srv.visitChargeAmount || 0) > 0 ? (
                        <View style={styles.visitChargePaidBadge}>
                          <Text style={styles.visitChargePaidText}>Visit: ₹{srv.visitChargeAmount}</Text>
                        </View>
                      ) : (
                        <View style={styles.visitChargeFreeBadge}>
                          <Text style={styles.visitChargeFreeText}>✓ Visit Charges FREE</Text>
                        </View>
                      )}
                    </View>
                  ) : null}
                </View>
              </View>

              <Text style={styles.serviceName}>{srv.name}</Text>
              <Text style={styles.serviceDesc} numberOfLines={2}>
                {srv.description}
              </Text>

              <View style={styles.serviceFooter}>
                <Text style={styles.durationText}>
                  <Ionicons name="time-outline" size={12} color={Colors.textMuted} /> {formatDuration(srv.durationMinutes || 60)}
                </Text>
                <Text style={styles.bookNowText}>Book Visit →</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* CHOOSE FROM PREVIOUSLY BOOKED PROFESSIONALS MODAL */}
      <PreviousProvidersModal
        visible={previousModalVisible}
        onClose={() => setPreviousModalVisible(false)}
        categoryId={
          (rejectedBooking?.serviceCategoryId as any)?._id ||
          rejectedBooking?.serviceCategoryId
        }
        serviceId={
          (rejectedBooking?.serviceId as any)?._id ||
          rejectedBooking?.serviceId
        }
        categoryName={formatCategoryName(rejectedBooking?.serviceCategoryId?.name)}
        excludeProviderIds={
          rejectedBooking?.providerId?._id
            ? [rejectedBooking.providerId._id.toString()]
            : rejectedBooking?.providerId
            ? [rejectedBooking.providerId.toString()]
            : []
        }
        city={rejectedBooking?.serviceAddress?.city}
        onSelectProvider={(prov) => {
          navigation.navigate('BookService', {
            service: rejectedBooking?.serviceId,
            preferredProvider: prov,
            providerId: prov.providerId,
            preselectedProviderId: prov.providerId,
            excludeProviderIds: rejectedBooking?.providerId?._id
              ? [rejectedBooking.providerId._id.toString()]
              : rejectedBooking?.providerId
              ? [rejectedBooking.providerId.toString()]
              : [],
            rebookedFromBookingId: rejectedBooking?._id,
            bookingFor: rejectedBooking?.bookingFor,
            patientType: rejectedBooking?.patientType,
            preferredProviderGender: rejectedBooking?.preferredProviderGender,
          });
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 16,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  welcomeText: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  headerLocation: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
    fontWeight: '500',
  },
  profileAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: Colors.danger,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: Colors.surface,
  },
  notifBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
  },
  scrollBody: {
    padding: 18,
    paddingBottom: 40,
  },
  homeSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  homeSearchPlaceholder: {
    flex: 1,
    fontSize: 13,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  searchBadge: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  searchBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  heroCard: {
    backgroundColor: Colors.primary,
    borderRadius: 20,
    padding: 20,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
    marginBottom: 24,
  },
  heroBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginBottom: 12,
  },
  heroBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#ffffff',
    lineHeight: 28,
  },
  brandHeroTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  brandHeroTagline: {
    fontSize: 14,
    fontWeight: '800',
    color: '#38bdf8',
    letterSpacing: 0.2,
    marginTop: 2,
    marginBottom: 6,
  },
  heroSubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 6,
    marginBottom: 16,
    lineHeight: 18,
  },
  heroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignSelf: 'flex-start',
    gap: 8,
  },
  heroBtnText: {
    color: Colors.primary,
    fontWeight: '800',
    fontSize: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
  },
  categoryScroll: {
    paddingBottom: 16,
    gap: 12,
  },
  categoryPill: {
    backgroundColor: Colors.surface,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    alignItems: 'center',
    width: 100,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  catIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  catName: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMain,
    textAlign: 'center',
  },
  servicesGrid: {
    gap: 12,
  },
  serviceCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  serviceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  serviceIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceTag: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.secondary,
  },
  originalPriceTag: {
    fontSize: 12,
    color: Colors.textMuted,
    textDecorationLine: 'line-through',
  },
  discountTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  visitChargeFreeBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  visitChargeFreeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
  },
  visitChargePaidBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  visitChargePaidText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334155',
  },
  serviceName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textMain,
    marginBottom: 4,
  },
  serviceDesc: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 16,
    marginBottom: 10,
  },
  serviceFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: 10,
  },
  durationText: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  bookNowText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  // Customer Active Booking Card (Persistent until PAID)
  customerActiveCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 16,
    borderWidth: 2,
    borderColor: '#38bdf8',
    marginBottom: 20,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  customerActiveHeader: {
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
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  customerStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  customerStatusPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  customerActiveServiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  customerActiveServiceTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    flex: 1,
    paddingRight: 8,
  },
  customerActivePrice: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.primary,
  },
  customerActiveProviderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  providerAvatarSmall: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  providerAvatarImg: {
    width: '100%',
    height: '100%',
  },
  customerActiveProviderName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
  },
  customerActiveProviderSub: {
    fontSize: 11,
    color: '#16a34a',
    fontWeight: '600',
    marginTop: 2,
  },
  customerSearchingSubBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    gap: 8,
  },
  customerSearchingText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#b45309',
  },
  customerOtpCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1.5,
    borderColor: '#a7f3d0',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 10,
    gap: 8,
  },
  customerOtpText: {
    fontSize: 13,
    color: '#065f46',
    fontWeight: '700',
  },
  customerOtpDigits: {
    fontSize: 16,
    fontWeight: '900',
    color: '#047857',
    letterSpacing: 2,
  },
  customerActiveAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  customerActiveAddressText: {
    fontSize: 12,
    color: Colors.textMuted,
    flex: 1,
    fontWeight: '500',
  },
  customerActiveTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  customerActiveTimeText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  customerPayNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ea580c',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
    marginTop: 4,
  },
  customerPayNowBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  customerActiveTapRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 10,
  },
  customerActiveTapText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  homeRejectedCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#fecaca',
    padding: 16,
    marginBottom: 20,
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  homeRejectedTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  homeRejectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fee2e2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  homeRejectedBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#dc2626',
  },
  homeRejectedDismissBtn: {
    padding: 4,
  },
  homeRejectedContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  homeRejectedAvatarBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeRejectedProviderName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  homeRejectedCategoryText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
  homeRejectedDesc: {
    fontSize: 12,
    color: '#dc2626',
    marginTop: 2,
    fontWeight: '600',
  },
  homeRejectedActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  homeFindAvailableBtn: {
    flex: 1,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  homeFindAvailableBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  homePreviousBookedBtn: {
    flex: 1,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  homePreviousBookedBtnText: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  catalogErrorCard: {
    marginHorizontal: 20,
    marginBottom: 18,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    alignItems: 'center',
    gap: 8,
  },
  catalogErrorTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#991b1b',
  },
  catalogErrorText: {
    fontSize: 12,
    color: '#7f1d1d',
    textAlign: 'center',
    lineHeight: 18,
  },
  catalogRetryBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  catalogRetryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});
