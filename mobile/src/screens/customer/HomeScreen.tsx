import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Image,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { FontFamily, FontSize, Palette, Radius, Shadow, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, Card, EmptyState, SkeletonCard } from '../../components/ui';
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
import { formatCategoryName } from '../../utils/nameUtils';
import { sortServicesWithLabPriceOrder } from '../../utils/serviceSorting';

export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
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
  const [avatarFailed, setAvatarFailed] = useState(false);
  const loadingCatalogRef = useRef(false);
  const needsCatalogReloadRef = useRef(true);

  const fetchUnreadNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      if (res.data?.success && res.data.unreadCount !== undefined) {
        setUnreadNotifCount(res.data.unreadCount);
      }
    } catch {
      // silent fallback
    }
  };

  const fetchActiveBooking = async () => {
    try {
      const res = await api.get('/bookings/active');
      if (res.data.success && res.data.hasActive && res.data.booking) {
        setActiveBooking(res.data.booking);
        setAvatarFailed(false);
        setRejectedBooking(null);
      } else {
        setActiveBooking(null);
        setRejectedBooking(res.data.rejectedBooking || null);
      }
    } catch {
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
          ? `Cannot connect to Vitlojas backend (${targetUrl}). Check Wi-Fi connection and backend port 5000.`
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
        return 'medkit-outline';
      case 'elder-care':
      case 'elderly-care':
        return 'heart-outline';
      case 'physiotherapy':
        return 'fitness-outline';
      case 'occupational-therapy':
        return 'accessibility-outline';
      case 'lab-test':
      case 'lab-tests':
        return 'flask-outline';
      case 'doctor-visit':
        return 'person-outline';
      default:
        return 'pulse-outline';
    }
  };

  if (user && String(user.role || '').toUpperCase().trim() !== 'CUSTOMER') {
    return null;
  }

  const providerPhoto =
    activeBooking?.providerPhotoSnapshot ||
    activeBooking?.providerContact?.photo ||
    activeBooking?.assignedProvider?.photo;

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top + Spacing[2], Spacing[8]) }]}>
        <View style={{ flex: 1, paddingRight: Spacing[2] }}>
          <View style={{ marginBottom: Spacing[1] }}>
            <VitlojasLogo size="sm" variant="full" theme="light" subtitle="Home Healthcare" />
          </View>
          <Text style={styles.welcomeText}>Hello, {user?.fullName || 'Patient'}</Text>
          <View style={styles.locationRow}>
            <Ionicons name="location-outline" size={14} color={Palette.primary} />
            <Text style={styles.headerLocation}>Indore &middot; Doorstep Healthcare</Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => navigation.navigate('Cart')}
            accessibilityRole="button"
            accessibilityLabel="Diagnostic Cart"
          >
            <Ionicons name="cart-outline" size={20} color={Palette.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => navigation.navigate('MyLabReports')}
            accessibilityRole="button"
            accessibilityLabel="My Lab Reports"
          >
            <Ionicons name="document-text-outline" size={20} color={Palette.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => navigation.navigate('Notifications')}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={20} color={Palette.primary} />
            {unreadNotifCount > 0 ? (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>{unreadNotifCount > 9 ? '9+' : unreadNotifCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => navigation.navigate('CustomerProfileMenu')}
            accessibilityRole="button"
            accessibilityLabel="Customer Profile Menu"
          >
            <Ionicons name="person-outline" size={20} color={Palette.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollBody,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <TouchableOpacity
          style={styles.homeSearchBar}
          onPress={() => navigation.navigate('BookService', { openPicker: true })}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Search medical services, tests, and therapies"
        >
          <Ionicons name="search-outline" size={18} color={Palette.primary} />
          <Text style={styles.homeSearchPlaceholder} numberOfLines={1}>
            Search therapies, tests, elder care...
          </Text>
          <Badge label="Search" variant="info" />
        </TouchableOpacity>

        {activeBooking ? (
          <Card
            variant="default"
            padding="md"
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
          >
            <View style={styles.customerActiveHeader}>
              <Badge label="ACTIVE BOOKING" variant="success" />
              <Badge
                label={
                  ['REQUESTED', 'SEARCHING', 'PENDING'].includes(activeBooking.status)
                    ? 'Waiting for Provider'
                    : activeBooking.status === 'ACCEPTED'
                    ? 'Provider Accepted'
                    : activeBooking.status === 'IN_PROGRESS'
                    ? 'In Progress'
                    : 'Payment Due'
                }
                variant={
                  ['REQUESTED', 'SEARCHING', 'PENDING'].includes(activeBooking.status)
                    ? 'warning'
                    : activeBooking.status === 'ACCEPTED'
                    ? 'success'
                    : activeBooking.status === 'IN_PROGRESS'
                    ? 'info'
                    : 'warning'
                }
              />
            </View>

            <View style={styles.customerActiveServiceRow}>
              <Text style={styles.customerActiveServiceTitle}>
                {activeBooking.serviceId?.name || activeBooking.serviceCategoryId?.name || 'Home Healthcare Visit'}
              </Text>
              <Text style={styles.customerActivePrice}>₹{activeBooking.pricing?.totalAmount || 450}</Text>
            </View>

            {activeBooking.providerContact || activeBooking.assignedProvider ? (
              <View style={styles.customerActiveProviderBox}>
                <View style={styles.providerAvatarSmall}>
                  {providerPhoto && !avatarFailed ? (
                    <Image
                      source={{ uri: providerPhoto }}
                      style={styles.providerAvatarImg}
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <Ionicons name="person-outline" size={20} color={Palette.primary} />
                  )}
                </View>
                <View style={{ flex: 1, marginLeft: Spacing[2] }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing[1] }}>
                    <Text style={styles.customerActiveProviderName} numberOfLines={1}>
                      {activeBooking.providerContact?.name || activeBooking.assignedProvider?.fullName || 'Verified Specialist'}
                    </Text>
                    {activeBooking.liveTracking?.distanceFormatted ? (
                      <Badge label={activeBooking.liveTracking.distanceFormatted} variant="success" />
                    ) : null}
                  </View>
                  <Text style={styles.customerActiveProviderSub}>
                    ID: {activeBooking.providerContact?.carePulseId || activeBooking.providerCarePulseId || 'CP-PRV'} &middot; Verified Specialist
                  </Text>
                </View>

                {['ACCEPTED', 'IN_PROGRESS'].includes(activeBooking.status) &&
                (activeBooking.providerContact?.phone || activeBooking.assignedProvider?.phone) ? (
                  <Button
                    title="Call"
                    size="sm"
                    variant="primary"
                    leftIcon={<Ionicons name="call-outline" size={14} color={Palette.textInverse} />}
                    onPress={() => {
                      const ph = activeBooking.providerContact?.phone || activeBooking.assignedProvider?.phone;
                      Linking.openURL(`tel:${ph}`);
                    }}
                  />
                ) : null}
              </View>
            ) : (
              <View style={styles.customerSearchingSubBox}>
                <Ionicons name="radio-outline" size={16} color={Palette.warning} />
                <Text style={styles.customerSearchingText}>
                  Finding nearby specialist... ({activeBooking.nearbyProviderCount || 8} nearby)
                </Text>
              </View>
            )}

            {activeBooking.status === 'ACCEPTED' && activeBooking.serviceOtp ? (
              <View style={styles.customerOtpCallout}>
                <Ionicons name="key-outline" size={16} color={Palette.successText} />
                <Text style={styles.customerOtpText}>
                  Start OTP: <Text style={styles.customerOtpDigits}>{activeBooking.serviceOtp}</Text>
                </Text>
              </View>
            ) : null}

            <View style={styles.metaLineRow}>
              <Ionicons name="location-outline" size={14} color={Palette.textMuted} />
              <Text style={styles.metaLineText} numberOfLines={1}>
                {[
                  activeBooking.serviceAddress?.houseNumber,
                  activeBooking.serviceAddress?.street,
                  activeBooking.serviceAddress?.area,
                  activeBooking.serviceAddress?.city,
                ]
                  .filter(Boolean)
                  .join(', ') ||
                  activeBooking.serviceAddress?.addressLine1 ||
                  'Indore'}
              </Text>
            </View>

            <View style={styles.metaLineRow}>
              <Ionicons name="time-outline" size={14} color={Palette.textMuted} />
              <Text style={styles.metaLineText}>
                {activeBooking.bookingDate ? new Date(activeBooking.bookingDate).toDateString() : 'Today'}
                {activeBooking.timeSlot?.startTime ? ` · ${activeBooking.timeSlot.startTime}` : ''}
              </Text>
            </View>

            {['PAYMENT_PENDING', 'COMPLETED'].includes(activeBooking.status) ? (
              <Button
                title={`Pay Now · ₹${activeBooking.pricing?.totalAmount || 450}`}
                variant="primary"
                fullWidth
                leftIcon={<Ionicons name="card-outline" size={16} color={Palette.textInverse} />}
                onPress={() => {
                  navigation.navigate('MyBookingsTab', {
                    screen: 'BookingDetail',
                    params: { bookingId: activeBooking._id, openPayment: true },
                  });
                }}
                style={{ marginTop: Spacing[3] }}
              />
            ) : (
              <View style={styles.customerActiveTapRow}>
                <Text style={styles.customerActiveTapText}>
                  {['REQUESTED', 'SEARCHING', 'PENDING'].includes(activeBooking.status)
                    ? 'View live provider search'
                    : 'View appointment details'}
                </Text>
                <Ionicons name="chevron-forward" size={14} color={Palette.primary} />
              </View>
            )}
          </Card>
        ) : null}

        {!activeBooking && rejectedBooking ? (
          <Card padding="md" style={styles.homeRejectedCard}>
            <View style={styles.homeRejectedTopRow}>
              <Badge label="REQUEST REJECTED" variant="danger" />
              <TouchableOpacity
                onPress={() => setRejectedBooking(null)}
                style={styles.closeIconBtn}
                accessibilityRole="button"
                accessibilityLabel="Dismiss rejected notice"
              >
                <Ionicons name="close" size={18} color={Palette.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.homeRejectedContentRow}>
              <View style={styles.homeRejectedAvatarBox}>
                <Ionicons name="person-remove-outline" size={22} color={Palette.dangerText} />
              </View>
              <View style={{ flex: 1, marginLeft: Spacing[3] }}>
                <Text style={styles.homeRejectedProviderName}>
                  {rejectedBooking.providerId?.fullName || rejectedBooking.assignedProvider?.fullName || 'Specialist'}
                </Text>
                <Text style={styles.homeRejectedCategoryText}>
                  {rejectedBooking.serviceCategoryId?.name || 'Healthcare Service'} &middot;{' '}
                  {rejectedBooking.serviceId?.name || 'Visit'}
                </Text>
                <Text style={styles.homeRejectedDesc}>
                  {rejectedBooking.rejectionReason
                    ? `Reason: "${rejectedBooking.rejectionReason}"`
                    : 'Provider declined your booking request.'}
                </Text>
              </View>
            </View>

            <View style={styles.homeRejectedActionsRow}>
              <Button
                title="Find Available"
                variant="primary"
                size="sm"
                leftIcon={<Ionicons name="locate-outline" size={14} color={Palette.textInverse} />}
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
                style={{ flex: 1 }}
              />
              <Button
                title="Previous Specialists"
                variant="secondary"
                size="sm"
                leftIcon={<Ionicons name="repeat-outline" size={14} color={Palette.text} />}
                onPress={() => setPreviousModalVisible(true)}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        ) : null}

        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>Doorstep Home Healthcare in Indore</Text>
          <Text style={styles.heroSubtitle}>
            Certified physiotherapists, occupational therapists, elder care attendants, and NABL pathology labs visiting your home.
          </Text>

          <Button
            title="Book Visit"
            variant="secondary"
            size="md"
            rightIcon={<Ionicons name="arrow-forward" size={16} color={Palette.text} />}
            onPress={() => navigation.navigate('BookService', { openPicker: true })}
            style={{ alignSelf: 'flex-start', marginTop: Spacing[3] }}
          />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Healthcare Categories</Text>
        </View>

        {loading ? (
          <View style={{ gap: Spacing[3], marginBottom: Spacing[4] }}>
            <SkeletonCard lines={2} />
            <SkeletonCard lines={3} />
          </View>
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
                accessibilityRole="button"
                onPress={() => {
                  const match = services.find((s) => {
                    const catId = typeof s.categoryId === 'object' ? s.categoryId._id : s.categoryId;
                    return catId === cat._id;
                  });
                  navigation.navigate('BookService', { service: match, category: cat });
                }}
              >
                <View style={styles.catIconCircle}>
                  <Ionicons name={getCategoryIcon(cat.slug)} size={20} color={Palette.primary} />
                </View>
                <Text style={styles.catName} numberOfLines={1}>
                  {formatCategoryName(cat.name)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Available Medical Services</Text>
        </View>

        {!loading && catalogError && services.length === 0 ? (
          <EmptyState
            variant="error"
            title="Services Unavailable"
            description={catalogError}
            actionLabel="Retry Connection"
            onAction={onRefresh}
          />
        ) : null}

        <View style={styles.servicesGrid}>
          {services.map((srv) => {
            const isBloodTest =
              srv.testCategory === 'Blood Test' ||
              (typeof srv.categoryId === 'object' &&
                ((srv.categoryId as any)?.slug?.includes('lab') ||
                  (srv.categoryId as any)?.name?.toLowerCase()?.includes('lab')));

            return (
              <Card
                key={srv._id}
                padding="md"
                onPress={() => navigation.navigate('BookService', { service: srv })}
              >
                <View style={styles.serviceHeader}>
                  <View style={styles.serviceIconBadge}>
                    <Ionicons name="medkit-outline" size={20} color={Palette.primary} />
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: Spacing[1] }}>
                    <Text style={styles.priceTag}>₹{srv.basePrice}</Text>
                    {srv.originalPrice && srv.originalPrice > srv.basePrice ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1] }}>
                        <Text style={styles.originalPriceTag}>₹{srv.originalPrice}</Text>
                        <Text style={styles.discountTagText}>{srv.discountPercent || 20}% OFF</Text>
                      </View>
                    ) : null}
                    {isBloodTest ? (
                      srv.visitChargeType === 'PAID' && (srv.visitChargeAmount || 0) > 0 ? (
                        <Badge label={`Visit: ₹${srv.visitChargeAmount}`} variant="info" />
                      ) : (
                        <Badge label="Visit charges free" variant="success" />
                      )
                    ) : null}
                  </View>
                </View>

                <Text style={styles.serviceName}>{srv.name}</Text>
                <Text style={styles.serviceDesc} numberOfLines={2}>
                  {srv.description}
                </Text>

                <View style={styles.serviceFooter}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1] }}>
                    <Ionicons name="time-outline" size={14} color={Palette.textMuted} />
                    <Text style={styles.durationText}>{formatDuration(srv.durationMinutes || 60)}</Text>
                  </View>
                  <Text style={styles.bookNowText}>Book Visit &rarr;</Text>
                </View>
              </Card>
            );
          })}
        </View>
      </ScrollView>

      <PreviousProvidersModal
        visible={previousModalVisible}
        onClose={() => setPreviousModalVisible(false)}
        categoryId={(rejectedBooking?.serviceCategoryId as any)?._id || rejectedBooking?.serviceCategoryId}
        serviceId={(rejectedBooking?.serviceId as any)?._id || rejectedBooking?.serviceId}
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
    backgroundColor: Palette.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  welcomeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    marginTop: 2,
  },
  headerLocation: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '500',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  headerBtn: {
    width: TouchTarget.minWidth,
    height: TouchTarget.minHeight,
    borderRadius: Radius.md,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: Radius.full,
    backgroundColor: Palette.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: Palette.surface,
  },
  notifBadgeText: {
    fontFamily: FontFamily,
    fontSize: 10,
    fontWeight: '700',
    color: Palette.textInverse,
  },
  scrollBody: {
    padding: Spacing[4],
    gap: Spacing[4],
  },
  homeSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    ...Shadow.xs,
  },
  homeSearchPlaceholder: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.textMuted,
  },
  customerActiveCard: {
    borderColor: Palette.primaryBorder,
  },
  customerActiveHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing[2],
    marginBottom: Spacing[2],
  },
  customerActiveServiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  customerActiveServiceTitle: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  customerActivePrice: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.primary,
  },
  customerActiveProviderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    marginBottom: Spacing[3],
    gap: Spacing[2],
  },
  providerAvatarSmall: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  providerAvatarImg: {
    width: '100%',
    height: '100%',
  },
  customerActiveProviderName: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  customerActiveProviderSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  customerSearchingSubBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.warningBg,
    padding: Spacing[2],
    borderRadius: Radius.sm,
    marginBottom: Spacing[3],
  },
  customerSearchingText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.warningText,
  },
  customerOtpCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    padding: Spacing[2],
    borderRadius: Radius.sm,
    marginBottom: Spacing[3],
  },
  customerOtpText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.successText,
    fontWeight: '600',
  },
  customerOtpDigits: {
    fontWeight: '700',
    fontSize: FontSize.base,
  },
  metaLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    marginBottom: Spacing[1],
  },
  metaLineText: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  customerActiveTapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing[2],
    marginTop: Spacing[2],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
  },
  customerActiveTapText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  homeRejectedCard: {
    borderColor: Palette.dangerBorder,
    backgroundColor: Palette.surface,
  },
  homeRejectedTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing[3],
  },
  closeIconBtn: {
    width: TouchTarget.minWidth,
    height: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeRejectedContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing[3],
  },
  homeRejectedAvatarBox: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Palette.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeRejectedProviderName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  homeRejectedCategoryText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  homeRejectedDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.dangerText,
    marginTop: Spacing[1],
  },
  homeRejectedActionsRow: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
  heroCard: {
    backgroundColor: Palette.brandDark,
    borderRadius: Radius.lg,
    padding: Spacing[4],
    ...Shadow.md,
  },
  heroTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Palette.textInverse,
    marginBottom: Spacing[2],
  },
  heroSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.border,
    lineHeight: 20,
  },
  sectionHeader: {
    marginTop: Spacing[2],
  },
  sectionTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  categoryScroll: {
    gap: Spacing[2],
    paddingVertical: Spacing[1],
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    backgroundColor: Palette.surface,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Palette.border,
    ...Shadow.xs,
  },
  catIconCircle: {
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catName: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
  },
  servicesGrid: {
    gap: Spacing[3],
  },
  serviceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing[2],
  },
  serviceIconBadge: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceTag: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  originalPriceTag: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
    textDecorationLine: 'line-through',
  },
  discountTagText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.successText,
  },
  serviceName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[1],
  },
  serviceDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    lineHeight: 20,
    marginBottom: Spacing[3],
  },
  serviceFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing[2],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
  },
  durationText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '500',
  },
  bookNowText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
  },
});
