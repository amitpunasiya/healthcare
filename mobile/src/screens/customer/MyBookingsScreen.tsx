import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Image,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { Booking, BookingStatus } from '../../types';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, EmptyState, OfflineBanner, SkeletonCard } from '../../components/ui';

export const MyBookingsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const [filterTab, setFilterTab] = useState<'ALL' | 'COMPLETED' | 'CANCELLED' | 'REJECTED'>('ALL');

  const fetchBookings = async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings');
      if (res.data.success && Array.isArray(res.data.bookings)) {
        setBookings(res.data.bookings);
      }
    } catch (err: any) {
      console.warn('Failed to load bookings:', err);
      const msg =
        err.response?.data?.message ||
        (err.message?.includes('Network Error')
          ? 'Cannot connect to server. Check Wi-Fi or update Server URL in Profile.'
          : 'Could not load bookings.');
      setErrorMsg(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchBookings();
    }, [])
  );

  const filteredBookings = bookings.filter((b) => {
    if (filterTab === 'ALL') return true;
    if (filterTab === 'COMPLETED') return ['COMPLETED', 'PAID'].includes(b.status);
    if (filterTab === 'CANCELLED') return b.status === 'CANCELLED';
    if (filterTab === 'REJECTED') return ['REJECTED', 'NO_PROVIDER_FOUND'].includes(b.status);
    return true;
  });

  const getStatusMeta = (
    status: BookingStatus
  ): { variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral'; label: string } => {
    switch (status) {
      case 'COMPLETED':
      case 'PAID':
        return { variant: 'success', label: 'COMPLETED' };
      case 'PAYMENT_PENDING':
        return { variant: 'warning', label: 'PAYMENT DUE' };
      case 'IN_PROGRESS':
        return { variant: 'info', label: 'IN PROGRESS' };
      case 'ACCEPTED':
        return { variant: 'warning', label: 'STAFF ASSIGNED' };
      case 'REQUESTED':
      case 'SEARCHING':
      case 'PENDING':
        return { variant: 'info', label: 'REQUESTED' };
      case 'CANCELLED':
        return { variant: 'danger', label: 'CANCELLED BY PATIENT' };
      case 'REJECTED':
      case 'NO_PROVIDER_FOUND':
        return { variant: 'danger', label: 'REJECTED' };
      default:
        return { variant: 'neutral', label: status };
    }
  };

  const renderBookingCard = ({ item }: { item: Booking }) => {
    const statusCfg = getStatusMeta(item.status);
    const serviceTitle =
      typeof item.serviceId === 'object' && item.serviceId?.name
        ? item.serviceId.name
        : typeof item.serviceCategoryId === 'object' && item.serviceCategoryId?.name
        ? item.serviceCategoryId.name
        : item.serviceCategory || 'Home Healthcare Service';

    const addressText =
      item.serviceAddress?.addressLine1 ||
      item.address?.addressLine1 ||
      (item.serviceAddress?.city
        ? `${item.serviceAddress.city}, ${item.serviceAddress.pincode || ''}`
        : 'Home Visit');

    const displayPrice =
      item.pricing?.totalAmount ||
      item.finalPayableAmount ||
      item.totalAmount ||
      0;

    const otpCode = item.serviceOtp || item.startOtp;
    const providerPhoto =
      !failedAvatars[item._id]
        ? item.providerPhotoSnapshot ||
          (typeof item.providerId === 'object' ? (item.providerId as any).photo : null)
        : null;

    return (
      <TouchableOpacity
        style={[
          styles.card,
          ['REQUESTED', 'SEARCHING'].includes(item.status) && styles.activeSearchingCard,
          ['REJECTED', 'NO_PROVIDER_FOUND'].includes(item.status) && styles.rejectedHistoryCard,
        ]}
        onPress={() => {
          if (['REQUESTED', 'SEARCHING'].includes(item.status)) {
            navigation.navigate('FindingProvider', {
              bookingId: item._id,
              initialNearbyCount: item.nearbyProviderCount || 8,
              serviceName: serviceTitle,
              addressText,
              totalAmount: displayPrice,
            });
          } else {
            navigation.navigate('BookingDetail', { bookingId: item._id });
          }
        }}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Open booking ${item.bookingNumber || ''} for ${serviceTitle}`}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.bookingNumber}>
            #{item.bookingNumber || item._id.slice(-6).toUpperCase()}
          </Text>
          <Badge label={statusCfg.label} variant={statusCfg.variant} />
        </View>

        <Text style={styles.cardTitle}>{serviceTitle}</Text>

        {item.providerId ? (
          <View style={styles.providerSnippetRow}>
            <View style={styles.providerSnippetAvatar}>
              {providerPhoto ? (
                <Image
                  source={{ uri: providerPhoto }}
                  style={styles.providerSnippetImg}
                  onError={() =>
                    setFailedAvatars((prev) => ({ ...prev, [item._id]: true }))
                  }
                />
              ) : (
                <Ionicons name="person" size={13} color={Palette.primary} />
              )}
            </View>
            <Text style={styles.providerSnippetName} numberOfLines={1}>
              {typeof item.providerId === 'object'
                ? (item.providerId as any).fullName || 'Specialist'
                : 'Assigned Specialist'}
            </Text>
          </View>
        ) : null}

        <View style={styles.metaRow}>
          <Ionicons name="calendar-outline" size={14} color={Palette.textMuted} />
          <Text style={styles.metaText}>
            {new Date(item.bookingDate).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
            {item.timeSlot?.startTime
              ? ` • ${item.timeSlot.startTime} - ${item.timeSlot.endTime || ''}`
              : ''}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={14} color={Palette.textMuted} />
          <Text style={styles.metaText} numberOfLines={1}>
            {addressText}
          </Text>
        </View>

        {['REJECTED', 'NO_PROVIDER_FOUND'].includes(item.status) && (
          <View style={styles.rejectionNoticeBanner}>
            <Ionicons name="close-circle-outline" size={14} color={Palette.dangerText} />
            <Text style={styles.rejectionNoticeText}>
              {item.rejectionReason ||
                'Provider declined this request. Choose another available provider.'}
            </Text>
          </View>
        )}

        {['REQUESTED', 'SEARCHING'].includes(item.status) && (
          <View style={styles.searchingBanner}>
            <View style={styles.pulseDot} />
            <Text style={styles.searchingBannerText}>
              Finding nearby provider... ({item.nearbyProviderCount || 8} verified providers nearby)
            </Text>
          </View>
        )}

        {otpCode && ['ACCEPTED', 'IN_PROGRESS'].includes(item.status) && (
          <View style={styles.otpBanner}>
            <Ionicons name="key" size={14} color={Palette.warningText} />
            <Text style={styles.otpLabel}>Service Start OTP:</Text>
            <Text style={styles.otpCode}>{otpCode}</Text>
            <Text style={styles.otpHint}>(Share upon arrival)</Text>
          </View>
        )}

        {['COMPLETED', 'PAID'].includes(item.status) && (
          <View style={styles.reviewPromptBanner}>
            <Ionicons name="star" size={14} color={Palette.warningText} />
            <Text style={styles.reviewPromptText}>
              {item.hasReview ? 'Specialist Rated' : 'Rate & Review Specialist'}
            </Text>
            <Ionicons name="chevron-forward" size={14} color={Palette.warningText} />
          </View>
        )}

        {item.status === 'CANCELLED' && (
          <View style={styles.cancelledBanner}>
            <Text style={styles.cancelledTitle}>
              Cancelled by Patient
              {item.cancelledAt
                ? ` • ${new Date(item.cancelledAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : ''}
            </Text>
            {item.cancellationReason ? (
              <Text style={styles.cancelledReason}>Reason: "{item.cancellationReason}"</Text>
            ) : null}
          </View>
        )}

        <View style={styles.cardFooter}>
          <Text style={styles.priceLabel}>
            Amount: <Text style={styles.priceValue}>₹{displayPrice}</Text>
          </Text>
          <View style={styles.footerActions}>
            {['COMPLETED', 'PAID', 'CANCELLED'].includes(item.status) && (
              <TouchableOpacity
                style={styles.rebookCardBtn}
                onPress={(e) => {
                  e.stopPropagation();
                  const srv = typeof item.serviceId === 'object' ? item.serviceId : undefined;
                  const cat =
                    typeof item.serviceCategoryId === 'object' ? item.serviceCategoryId : undefined;
                  const prov = typeof item.providerId === 'object' ? item.providerId : undefined;
                  const provId = prov?._id || item.providerId;
                  navigation.navigate('BookService', {
                    service: srv,
                    category: cat,
                    preferredProvider: prov,
                    providerId: provId,
                    preselectedProviderId: provId,
                    prefilledAddress: item.serviceAddress || item.address,
                    rebookedFromBookingId: item._id,
                    bookingFor: item.bookingFor,
                    patientType: item.patientType,
                    preferredProviderGender: item.preferredProviderGender,
                  });
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Book this service again"
              >
                <Ionicons name="repeat" size={14} color={Palette.primary} />
                <Text style={styles.rebookCardBtnText}>Book Again</Text>
              </TouchableOpacity>
            )}

            {['REJECTED', 'NO_PROVIDER_FOUND'].includes(item.status) && (
              <TouchableOpacity
                style={styles.tryAnotherCardBtn}
                onPress={(e) => {
                  e.stopPropagation();
                  const srv = typeof item.serviceId === 'object' ? item.serviceId : undefined;
                  const cat =
                    typeof item.serviceCategoryId === 'object' ? item.serviceCategoryId : undefined;
                  const provId =
                    typeof item.providerId === 'object'
                      ? (item.providerId as any)?._id
                      : item.providerId;
                  navigation.navigate('BookService', {
                    service: srv,
                    category: cat,
                    prefilledAddress: item.serviceAddress || item.address,
                    excludeProviderIds: provId ? [provId.toString()] : [],
                    rebookedFromBookingId: item._id,
                    autoSearchAvailable: true,
                    bookingFor: item.bookingFor,
                    patientType: item.patientType,
                    preferredProviderGender: item.preferredProviderGender,
                  });
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Try another specialist"
              >
                <Ionicons name="search" size={14} color={Palette.successText} />
                <Text style={styles.tryAnotherCardBtnText}>Try Another</Text>
              </TouchableOpacity>
            )}

            <View style={styles.viewDetailsBtn}>
              <Text style={styles.viewDetailsText}>Details</Text>
              <Ionicons name="chevron-forward" size={14} color={Palette.primary} />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <OfflineBanner visible={Boolean(errorMsg)} onRetry={fetchBookings} />

      <View
        style={[
          styles.headerBar,
          { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) },
        ]}
      >
        <Text style={styles.headerTitle}>My Healthcare Bookings</Text>
        <TouchableOpacity
          style={styles.refreshIconBtn}
          onPress={() => {
            setRefreshing(true);
            fetchBookings();
          }}
          accessibilityRole="button"
          accessibilityLabel="Refresh bookings"
        >
          <Ionicons name="refresh" size={20} color={Palette.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.tabsRow}>
        {(['ALL', 'COMPLETED', 'CANCELLED', 'REJECTED'] as const).map((tab) => {
          const isActive = filterTab === tab;
          const label = tab === 'ALL' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase();
          return (
            <TouchableOpacity
              key={tab}
              style={[styles.tabBtn, isActive && styles.tabBtnActive]}
              onPress={() => setFilterTab(tab)}
              activeOpacity={0.75}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
            >
              <Text style={[styles.tabBtnText, isActive && styles.tabBtnTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading && !refreshing ? (
        <View style={{ padding: Spacing[4], gap: Spacing[3] }}>
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : errorMsg && bookings.length === 0 ? (
        <View style={{ padding: Spacing[4] }}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Could not load bookings"
            description={errorMsg}
            actionLabel="Try again"
            onAction={fetchBookings}
          />
        </View>
      ) : (
        <FlatList
          data={[...filteredBookings].sort((a, b) => {
            const aIsActive = ['REQUESTED', 'SEARCHING'].includes(a.status);
            const bIsActive = ['REQUESTED', 'SEARCHING'].includes(b.status);
            if (aIsActive && !bIsActive) return -1;
            if (!aIsActive && bIsActive) return 1;
            return 0;
          })}
          keyExtractor={(item) => item._id}
          renderItem={renderBookingCard}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchBookings();
              }}
              colors={[Palette.primary]}
            />
          }
          ListEmptyComponent={
            <View style={{ paddingTop: Spacing[4] }}>
              <EmptyState
                icon="calendar-outline"
                title="No Bookings Found"
                description="You have not scheduled any home healthcare visits yet."
                actionLabel="Explore Services"
                onAction={() => navigation.navigate('HomeTab')}
              />
              <View style={{ marginTop: Spacing[3], alignItems: 'center' }}>
                <Button title="Refresh" variant="secondary" size="md" onPress={fetchBookings} />
              </View>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  refreshIconBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[2],
    backgroundColor: Palette.surface,
    gap: Spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  tabBtn: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: Palette.primary,
  },
  tabBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textSecondary,
  },
  tabBtnTextActive: {
    color: Palette.textInverse,
  },
  listContent: {
    padding: Spacing[4],
    gap: Spacing[3],
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  activeSearchingCard: {
    borderColor: Palette.infoBorder,
    borderWidth: 1.5,
    backgroundColor: Palette.infoBg,
  },
  rejectedHistoryCard: {
    borderColor: Palette.dangerBorder,
    borderWidth: 1.5,
    backgroundColor: Palette.dangerBg,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing[2],
    gap: Spacing[2],
  },
  bookingNumber: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
  },
  cardTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[2],
  },
  providerSnippetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    marginBottom: Spacing[2],
    backgroundColor: Palette.surfaceSubtle,
    paddingVertical: Spacing[1],
    paddingHorizontal: Spacing[2],
    borderRadius: Radius.sm,
    alignSelf: 'flex-start',
  },
  providerSnippetAvatar: {
    width: 24,
    height: 24,
    borderRadius: Radius.full,
    backgroundColor: Palette.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerSnippetImg: {
    width: '100%',
    height: '100%',
  },
  providerSnippetName: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.text,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    marginTop: Spacing[1],
  },
  metaText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    flex: 1,
  },
  rejectionNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    marginTop: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.dangerBorder,
  },
  rejectionNoticeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.dangerText,
    flex: 1,
  },
  searchingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.surface,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    marginTop: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.infoBorder,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.info,
  },
  searchingBannerText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.infoText,
    flex: 1,
  },
  otpBanner: {
    backgroundColor: Palette.warningBg,
    borderWidth: 1,
    borderColor: Palette.warningBorder,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    marginTop: Spacing[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    flexWrap: 'wrap',
  },
  otpLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.warningText,
  },
  otpCode: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.text,
    letterSpacing: 3,
  },
  otpHint: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
  },
  reviewPromptBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.warningBg,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    marginTop: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.warningBorder,
  },
  reviewPromptText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.warningText,
    flex: 1,
  },
  cancelledBanner: {
    backgroundColor: Palette.dangerBg,
    borderWidth: 1,
    borderColor: Palette.dangerBorder,
    borderRadius: Radius.sm,
    padding: Spacing[2],
    marginTop: Spacing[3],
  },
  cancelledTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.dangerText,
  },
  cancelledReason: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing[2],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    marginTop: Spacing[3],
    paddingTop: Spacing[3],
  },
  priceLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
  },
  priceValue: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.text,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  rebookCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.infoBg,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
  },
  rebookCardBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  tryAnotherCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.successBg,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.successBorder,
  },
  tryAnotherCardBtnText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.successText,
  },
  viewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[2],
  },
  viewDetailsText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.primary,
  },
});
