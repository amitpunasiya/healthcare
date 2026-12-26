import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  FlatList,
  TouchableOpacity,
  Image,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api from '../../api/client';
import { PreviousProvider } from '../../types';
import { formatProviderName, formatCategoryName } from '../../utils/nameUtils';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { ProviderProfileModal } from './ProviderProfileModal';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, EmptyState, SkeletonCard } from '../ui';

interface PreviousProvidersModalProps {
  visible: boolean;
  onClose: () => void;
  categoryId?: string;
  category?: string;
  serviceId?: string;
  categoryName?: string;
  excludeProviderIds?: string[];
  latitude?: number;
  longitude?: number;
  city?: string;
  onSelectProvider: (provider: PreviousProvider) => void;
}

export const PreviousProvidersModal: React.FC<PreviousProvidersModalProps> = ({
  visible,
  onClose,
  categoryId,
  category,
  serviceId,
  categoryName,
  excludeProviderIds = [],
  latitude,
  longitude,
  city,
  onSelectProvider,
}) => {
  const insets = useSafeAreaInsets();
  const [providers, setProviders] = useState<PreviousProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detailModalProvider, setDetailModalProvider] = useState<PreviousProvider | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const fetchPreviousProviders = useCallback(async () => {
    if (!visible) return;
    setErrorMsg(null);
    try {
      const params: any = {};
      if (categoryId) params.categoryId = categoryId;
      if (category) params.category = category;
      if (serviceId) params.serviceId = serviceId;
      if (latitude) params.latitude = latitude;
      if (longitude) params.longitude = longitude;
      if (city) params.city = city;
      if (excludeProviderIds && excludeProviderIds.length > 0) {
        params.excludeProviderIds = excludeProviderIds.join(',');
      }

      const res = await api.get('/bookings/previously-booked-providers', { params });
      if (res.data.success && Array.isArray(res.data.providers)) {
        setProviders(res.data.providers);
      } else {
        setProviders([]);
      }
    } catch (err: any) {
      console.warn('Failed to fetch previously booked providers:', err.message);
      setErrorMsg('Could not load previous providers.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [visible, categoryId, category, serviceId, latitude, longitude, city, excludeProviderIds]);

  useEffect(() => {
    if (visible) {
      setLoading(true);
      fetchPreviousProviders();
    }
  }, [visible, fetchPreviousProviders]);

  const formatLastBooked = (dateStr?: string) => {
    if (!dateStr) return 'Previously booked';
    try {
      const bookingDate = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - bookingDate.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays <= 0) return 'Booked today';
      if (diffDays === 1) return 'Booked yesterday';
      if (diffDays < 30) return `Last booked: ${diffDays} days ago`;
      if (diffDays < 60) return 'Last booked: 1 month ago';
      return `Last booked: ${bookingDate.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}`;
    } catch {
      return `Last booked: ${dateStr}`;
    }
  };

  const renderProviderCard = ({ item }: { item: PreviousProvider }) => {
    const isExcluded = excludeProviderIds.includes(item.providerId);
    if (isExcluded) return null;

    const photoUri = !failedImages[item.providerId] ? getProviderPhotoUrl(item.photo) : null;
    const hasRating = typeof item.rating === 'number' && item.rating > 0;

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.avatarBox}>
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                style={styles.avatarImg}
                onError={() => setFailedImages((prev) => ({ ...prev, [item.providerId]: true }))}
              />
            ) : (
              <Ionicons name="person" size={26} color={Palette.primary} />
            )}
          </View>

          <View style={{ flex: 1, marginLeft: Spacing[3] }}>
            <View style={styles.nameRow}>
              <Text style={styles.providerName} numberOfLines={1}>
                {formatProviderName(item.fullName)}
              </Text>
              {item.isVerified && <Badge label="Verified" variant="success" />}
            </View>

            <Text style={styles.qualificationText} numberOfLines={1}>
              {item.qualification || 'Certified Healthcare Specialist'}
            </Text>

            <View style={styles.ratingRow}>
              {hasRating ? (
                <>
                  <Ionicons name="star" size={14} color={Palette.warningText} />
                  <Text style={styles.ratingText}>
                    {Number(item.rating).toFixed(1)}{' '}
                    <Text style={styles.reviewCountText}>({item.reviewCount || 0} reviews)</Text>
                  </Text>
                  <Text style={styles.dotSeparator}>•</Text>
                </>
              ) : null}
              <Text style={styles.lastBookedText}>{formatLastBooked(item.lastBookingDate)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.categoryPill}>
            <Ionicons name="medkit-outline" size={12} color={Palette.primary} />
            <Text style={styles.categoryPillText}>
              {formatCategoryName(item.category?.name || categoryName, 'Specialist')}
            </Text>
          </View>

          {item.distanceKm !== undefined && (
            <View
              style={[
                styles.distancePill,
                item.isNearby === false && styles.distancePillWarning,
              ]}
            >
              <Ionicons
                name="location-outline"
                size={12}
                color={item.isNearby === false ? Palette.warningText : Palette.successText}
              />
              <Text
                style={[
                  styles.distancePillText,
                  item.isNearby === false && { color: Palette.warningText },
                ]}
              >
                {item.distanceKm} km away {item.isNearby === false ? '(Outside 5 km)' : ''}
              </Text>
            </View>
          )}

          <View
            style={[
              styles.availabilityPill,
              item.isAvailable ? styles.availableBg : styles.offlineBg,
            ]}
          >
            <View
              style={[
                styles.availDot,
                { backgroundColor: item.isAvailable ? Palette.success : Palette.textSubtle },
              ]}
            />
            <Text
              style={[
                styles.availText,
                { color: item.isAvailable ? Palette.successText : Palette.textMuted },
              ]}
            >
              {item.isAvailable ? 'Available Now' : 'Offline'}
            </Text>
          </View>
        </View>

        <View style={styles.cardFooter}>
          <View style={{ flex: 1 }}>
            <Button
              title="View Profile"
              variant="secondary"
              size="md"
              leftIcon={<Ionicons name="eye-outline" size={16} color={Palette.text} />}
              onPress={() => setDetailModalProvider(item)}
              fullWidth
            />
          </View>

          <View style={{ flex: 1.2 }}>
            <Button
              title={item.isAvailable ? 'Book Again' : 'Offline'}
              variant="primary"
              size="md"
              disabled={!item.isAvailable}
              leftIcon={<Ionicons name="repeat" size={16} color={Palette.textInverse} />}
              onPress={() => {
                onClose();
                onSelectProvider(item);
              }}
              fullWidth
            />
          </View>
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View
          style={[
            styles.modalSheet,
            { paddingBottom: Math.max(insets.bottom + Spacing[3], Spacing[6]) },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Previously Booked Specialists</Text>
              <Text style={styles.subtitle}>
                {categoryName ? `${categoryName} • ` : ''}Most recent bookings first
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close previous providers modal"
            >
              <Ionicons name="close" size={22} color={Palette.text} />
            </TouchableOpacity>
          </View>

          {excludeProviderIds.length > 0 && (
            <View style={styles.excludedNotice}>
              <Ionicons name="information-circle" size={16} color={Palette.info} />
              <Text style={styles.excludedNoticeText}>
                {excludeProviderIds.length} provider{excludeProviderIds.length > 1 ? 's' : ''} who declined your current request {excludeProviderIds.length > 1 ? 'are' : 'is'} excluded.
              </Text>
            </View>
          )}

          {loading && !refreshing ? (
            <View style={{ padding: Spacing[4], gap: Spacing[3] }}>
              <SkeletonCard />
              <SkeletonCard />
            </View>
          ) : errorMsg ? (
            <View style={{ padding: Spacing[4] }}>
              <EmptyState
                icon="alert-circle-outline"
                title="Could not load specialists"
                description={errorMsg}
                actionLabel="Try again"
                onAction={fetchPreviousProviders}
              />
            </View>
          ) : providers.length === 0 ? (
            <View style={{ padding: Spacing[4] }}>
              <EmptyState
                icon="people-outline"
                title="No Previous Specialists"
                description="You have not booked any specialists in this category yet."
              />
            </View>
          ) : (
            <FlatList
              data={providers}
              keyExtractor={(item) => item.providerId}
              renderItem={renderProviderCard}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    setRefreshing(true);
                    fetchPreviousProviders();
                  }}
                  colors={[Palette.primary]}
                />
              }
            />
          )}
        </View>
      </View>

      <ProviderProfileModal
        visible={!!detailModalProvider}
        provider={detailModalProvider}
        onClose={() => setDetailModalProvider(null)}
        onSelectProvider={(p) => {
          setDetailModalProvider(null);
          onClose();
          onSelectProvider(p);
        }}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    maxHeight: '85%',
    minHeight: '55%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing[4],
    paddingTop: Spacing[4],
    paddingBottom: Spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  title: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  subtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  excludedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.infoBg,
    borderBottomWidth: 1,
    borderBottomColor: Palette.infoBorder,
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[2],
    gap: Spacing[2],
  },
  excludedNoticeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.infoText,
    fontWeight: '600',
    flex: 1,
  },
  listContent: {
    padding: Spacing[4],
    gap: Spacing[3],
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing[4],
  },
  cardTop: {
    flexDirection: 'row',
  },
  avatarBox: {
    width: 52,
    height: 52,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 52,
    height: 52,
    borderRadius: Radius.full,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  providerName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    flex: 1,
  },
  qualificationText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing[1],
    gap: Spacing[1],
  },
  ratingText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '800',
    color: Palette.text,
  },
  reviewCountText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '500',
  },
  dotSeparator: {
    color: Palette.textSubtle,
    fontSize: FontSize.xs,
  },
  lastBookedText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.primary,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing[2],
    marginTop: Spacing[3],
    paddingTop: Spacing[2],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.infoBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
    gap: Spacing[1],
  },
  categoryPillText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.successBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
    gap: Spacing[1],
  },
  distancePillWarning: {
    backgroundColor: Palette.warningBg,
  },
  distancePillText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.successText,
  },
  availabilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing[2],
    paddingVertical: Spacing[1],
    borderRadius: Radius.xs,
    gap: Spacing[1],
  },
  availableBg: {
    backgroundColor: Palette.successBg,
  },
  offlineBg: {
    backgroundColor: Palette.surfaceSubtle,
  },
  availDot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
  },
  availText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  cardFooter: {
    marginTop: Spacing[3],
    flexDirection: 'row',
    gap: Spacing[2],
    alignItems: 'center',
  },
});
