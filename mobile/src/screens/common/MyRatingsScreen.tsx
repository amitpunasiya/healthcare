import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { EmptyState, OfflineBanner, SkeletonCard } from '../../components/ui';

export const MyRatingsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isProvider = String(user?.role || '').toUpperCase() === 'PROVIDER';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [averageRating, setAverageRating] = useState<number>(0);
  const [totalReviews, setTotalReviews] = useState<number>(0);
  const [reviews, setReviews] = useState<any[]>([]);

  const load = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/reviews/my-reviews');
      if (res.data?.success) {
        setAverageRating(res.data.averageRating ?? 0);
        setTotalReviews(res.data.totalReviews ?? 0);
        setReviews(res.data.reviews || []);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message || 'Unable to load ratings right now. Check your connection.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return (
    <View style={styles.container}>
      <OfflineBanner visible={Boolean(errorMsg)} onRetry={load} />
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) },
        ]}
      >
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>My Ratings & Reviews</Text>
          <Text style={styles.sub}>
            {isProvider
              ? 'Patient ratings received for your visits'
              : 'Reviews you shared for specialists'}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            colors={[Palette.primary]}
          />
        }
      >
        <View style={styles.heroCard}>
          <View>
            <Text style={styles.heroLabel}>
              {isProvider ? 'SPECIALIST SCORE' : 'AVERAGE RATING GIVEN'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2], marginTop: Spacing[1] }}>
              <Text style={styles.heroScore}>
                {totalReviews > 0 ? Number(averageRating).toFixed(1) : '—'}
              </Text>
              <Ionicons name="star" size={22} color={Palette.warning} />
            </View>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.heroCount}>{totalReviews}</Text>
            <Text style={styles.heroCountLabel}>Verified Reviews</Text>
          </View>
        </View>

        {loading ? (
          <View style={{ gap: Spacing[3] }}>
            <SkeletonCard />
            <SkeletonCard />
          </View>
        ) : errorMsg && reviews.length === 0 ? (
          <EmptyState
            icon="cloud-offline-outline"
            title="Could not load reviews"
            description={errorMsg}
            actionLabel="Try again"
            onAction={load}
          />
        ) : reviews.length === 0 ? (
          <EmptyState
            icon="chatbubble-ellipses-outline"
            title="No reviews yet"
            description={
              isProvider
                ? 'Complete patient home visits to receive verified ratings and feedback.'
                : 'Submit a rating after your healthcare visit is completed.'
            }
          />
        ) : (
          reviews.map((r) => (
            <View key={r._id} style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <Text style={styles.reviewerName}>
                  {isProvider
                    ? r.customerName || 'Verified Patient'
                    : r.bookingId?.bookingNumber || 'Completed Visit'}
                </Text>
                <View style={styles.starBadge}>
                  <Ionicons name="star" size={12} color={Palette.warningText} />
                  <Text style={styles.starBadgeText}>{r.rating}.0</Text>
                </View>
              </View>
              {r.comment ? <Text style={styles.comment}>“{r.comment}”</Text> : null}
              <Text style={styles.dateText}>
                {new Date(r.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  backBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  sub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  scrollContent: { padding: Spacing[4] },
  heroCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing[4],
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing[4],
  },
  heroLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
  },
  heroScore: {
    fontFamily: FontFamily,
    fontSize: FontSize['2xl'],
    fontWeight: '800',
    color: Palette.text,
  },
  heroCount: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.primary,
  },
  heroCountLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontWeight: '600',
  },
  reviewCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing[4],
    marginBottom: Spacing[3],
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing[2],
  },
  reviewerName: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  starBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    backgroundColor: Palette.warningBg,
    paddingHorizontal: Spacing[2],
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  starBadgeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.warningText,
  },
  comment: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    lineHeight: 20,
    marginBottom: Spacing[2],
  },
  dateText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
  },
});
