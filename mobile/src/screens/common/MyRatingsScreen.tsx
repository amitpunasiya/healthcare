import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api from '../../api/client';

export const MyRatingsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const isProvider = String(user?.role || '').toUpperCase() === 'PROVIDER';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [averageRating, setAverageRating] = useState<number>(isProvider ? 5.0 : 0);
  const [totalReviews, setTotalReviews] = useState<number>(0);
  const [reviews, setReviews] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/reviews/my-reviews');
      if (res.data?.success) {
        setAverageRating(res.data.averageRating ?? (isProvider ? 5.0 : 0));
        setTotalReviews(res.data.totalReviews ?? 0);
        setReviews(res.data.reviews || []);
      }
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isProvider]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <View>
          <Text style={styles.title}>My Ratings & Reviews</Text>
          <Text style={styles.sub}>
            {isProvider ? 'Patient ratings received for your visits' : 'Reviews you shared for specialists'}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[Colors.primary]} />}
      >
        <View style={styles.heroCard}>
          <View>
            <Text style={styles.heroLabel}>
              {isProvider ? 'SPECIALIST SCORE' : 'REVIEWS SUBMITTED'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <Text style={styles.heroScore}>
                {totalReviews > 0 || isProvider ? Number(averageRating).toFixed(1) : '—'}
              </Text>
              <Ionicons name="star" size={24} color="#f59e0b" />
            </View>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.heroCount}>{totalReviews}</Text>
            <Text style={styles.heroCountLabel}>Verified Reviews</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color={Colors.primary} style={{ marginTop: 32 }} />
        ) : reviews.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="chatbubble-ellipses-outline" size={38} color="#cbd5e1" />
            <Text style={styles.emptyTitle}>No reviews yet</Text>
            <Text style={styles.emptyDesc}>
              {isProvider
                ? 'Complete patient home visits to receive verified ratings and feedback.'
                : 'You can submit a rating after your healthcare visit is completed.'}
            </Text>
          </View>
        ) : (
          reviews.map((r) => (
            <View key={r._id} style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <Text style={styles.reviewerName}>
                  {isProvider ? r.customerName || 'Verified Patient' : r.bookingId?.bookingNumber || 'Completed Visit'}
                </Text>
                <View style={styles.starBadge}>
                  <Ionicons name="star" size={12} color="#f59e0b" />
                  <Text style={styles.starBadgeText}>{r.rating}.0</Text>
                </View>
              </View>
              {r.comment ? <Text style={styles.comment}>“{r.comment}”</Text> : null}
              <Text style={styles.dateText}>
                {new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  sub: { fontSize: 12, color: '#64748b', marginTop: 1 },
  scrollContent: { padding: 16, paddingBottom: 40 },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  heroLabel: { fontSize: 11, fontWeight: '800', color: '#64748b' },
  heroScore: { fontSize: 30, fontWeight: '900', color: '#0f172a' },
  heroCount: { fontSize: 22, fontWeight: '900', color: Colors.primary },
  heroCountLabel: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a', marginTop: 10 },
  emptyDesc: { fontSize: 13, color: '#64748b', textAlign: 'center', marginTop: 4, lineHeight: 18 },
  reviewCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 10,
  },
  reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  reviewerName: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  starBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  starBadgeText: { fontSize: 12, fontWeight: '800', color: '#b45309' },
  comment: { fontSize: 13, color: '#334155', lineHeight: 19, marginBottom: 6 },
  dateText: { fontSize: 11, color: '#94a3b8' },
});
