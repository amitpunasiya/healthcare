import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import api from '../../api/client';
import { PreviousProvider } from '../../types';
import { formatProviderName, formatCategoryName } from '../../utils/nameUtils';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { ProviderProfileModal } from './ProviderProfileModal';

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
  const [providers, setProviders] = useState<PreviousProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detailModalProvider, setDetailModalProvider] = useState<PreviousProvider | null>(null);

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
  }, [visible, categoryId, serviceId, latitude, longitude, city, excludeProviderIds]);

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
      return `Last booked: ${bookingDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    } catch {
      return `Last booked: ${dateStr}`;
    }
  };

  const renderProviderCard = ({ item }: { item: PreviousProvider }) => {
    const isExcluded = excludeProviderIds.includes(item.providerId);
    if (isExcluded) return null;

    const photoUri = getProviderPhotoUrl(item.photo);

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.avatarBox}>
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.avatarImg} />
            ) : (
              <Ionicons name="person" size={28} color={Colors.primary} />
            )}
          </View>

          <View style={{ flex: 1, marginLeft: 12 }}>
            <View style={styles.nameRow}>
              <Text style={styles.providerName} numberOfLines={1}>
                {formatProviderName(item.fullName)}
              </Text>
              {item.isVerified && (
                <View style={styles.verifiedBadge}>
                  <Ionicons name="checkmark-circle" size={13} color="#059669" />
                  <Text style={styles.verifiedText}>Verified</Text>
                </View>
              )}
            </View>

            <Text style={styles.qualificationText} numberOfLines={1}>
              {item.qualification || 'Certified Healthcare Specialist'}
            </Text>

            <View style={styles.ratingRow}>
              <Ionicons name="star" size={14} color="#f59e0b" />
              <Text style={styles.ratingText}>
                {(item.rating || 5.0).toFixed(1)}{' '}
                <Text style={styles.reviewCountText}>({item.reviewCount || 0} reviews)</Text>
              </Text>
              <Text style={styles.dotSeparator}>•</Text>
              <Text style={styles.lastBookedText}>{formatLastBooked(item.lastBookingDate)}</Text>
            </View>
          </View>
        </View>

        {/* Middle Meta: Category & Distance */}
        <View style={styles.metaRow}>
          <View style={styles.categoryPill}>
            <Ionicons name="medkit-outline" size={12} color={Colors.primary} />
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
                color={item.isNearby === false ? '#ea580c' : '#059669'}
              />
              <Text
                style={[
                  styles.distancePillText,
                  item.isNearby === false && { color: '#ea580c' },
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
                { backgroundColor: item.isAvailable ? '#16a34a' : '#94a3b8' },
              ]}
            />
            <Text
              style={[
                styles.availText,
                { color: item.isAvailable ? '#16a34a' : '#64748b' },
              ]}
            >
              {item.isAvailable ? 'Available Now' : 'Offline'}
            </Text>
          </View>
        </View>

        {/* Action Buttons: View Profile and Book Again */}
        <View style={styles.cardFooter}>
          <TouchableOpacity
            style={styles.viewProfileBtn}
            onPress={() => setDetailModalProvider(item)}
            activeOpacity={0.8}
          >
            <Ionicons name="eye-outline" size={15} color={Colors.primary} />
            <Text style={styles.viewProfileBtnText}>View Profile</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.bookAgainBtn,
              !item.isAvailable && styles.bookAgainBtnDisabled,
            ]}
            onPress={() => {
              onClose();
              onSelectProvider(item);
            }}
            disabled={!item.isAvailable}
            activeOpacity={0.85}
          >
            <Ionicons name="repeat" size={16} color="#ffffff" />
            <Text style={styles.bookAgainBtnText}>
              {item.isAvailable ? 'Book Again' : 'Offline'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalSheet}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Previously Booked Professionals</Text>
              <Text style={styles.subtitle}>
                {categoryName ? `${categoryName} • ` : ''}Most recent bookings first
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={22} color={Colors.textMain} />
            </TouchableOpacity>
          </View>

          {excludeProviderIds.length > 0 && (
            <View style={styles.excludedNotice}>
              <Ionicons name="information-circle" size={16} color="#0284c7" />
              <Text style={styles.excludedNoticeText}>
                {excludeProviderIds.length} provider{excludeProviderIds.length > 1 ? 's' : ''} who declined your current request {excludeProviderIds.length > 1 ? 'are' : 'is'} excluded.
              </Text>
            </View>
          )}

          {/* Body List */}
          {loading && !refreshing ? (
            <View style={styles.centerLoading}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.loadingText}>Loading your previous specialists...</Text>
            </View>
          ) : errorMsg ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="alert-circle-outline" size={48} color={Colors.danger} />
              <Text style={styles.emptyTitle}>Could Not Load Providers</Text>
              <Text style={styles.emptySubtitle}>{errorMsg}</Text>
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={fetchPreviousProviders}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : providers.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={54} color={Colors.textLight} />
              <Text style={styles.emptyTitle}>No Previous Providers</Text>
              <Text style={styles.emptySubtitle}>
                You haven't booked any specialists in this category yet. You can find available verified providers within 5 KM.
              </Text>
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
                  colors={[Colors.primary]}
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
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    minHeight: '55%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  excludedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f9ff',
    borderBottomWidth: 1,
    borderBottomColor: '#bae6fd',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  excludedNoticeText: {
    fontSize: 12,
    color: '#0369a1',
    fontWeight: '600',
    flex: 1,
  },
  centerLoading: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: Colors.textMuted,
  },
  listContent: {
    padding: 16,
    gap: 14,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTop: {
    flexDirection: 'row',
  },
  avatarBox: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  providerName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    flex: 1,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
  },
  verifiedText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
  },
  qualificationText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textMain,
  },
  reviewCountText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  dotSeparator: {
    color: Colors.textLight,
    fontSize: 12,
  },
  lastBookedText: {
    fontSize: 11,
    color: Colors.primary,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  categoryPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  distancePillWarning: {
    backgroundColor: '#fff7ed',
  },
  distancePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  availabilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 5,
  },
  availableBg: {
    backgroundColor: '#f0fdf4',
  },
  offlineBg: {
    backgroundColor: '#f8fafc',
  },
  availDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  availText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardFooter: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  viewProfileBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    backgroundColor: '#eff6ff',
    gap: 6,
  },
  viewProfileBtnText: {
    color: Colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  bookAgainBtn: {
    flex: 1.2,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  bookAgainBtnDisabled: {
    backgroundColor: '#94a3b8',
  },
  bookAgainBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  emptyContainer: {
    padding: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 14,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  retryBtn: {
    marginTop: 14,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Colors.primary,
  },
  retryBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
});
