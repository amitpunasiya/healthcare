import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { getSocket, connectSocket } from '../../api/socket';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { EmptyState, OfflineBanner, SkeletonCard } from '../../components/ui';
import { resolveNotificationDeepLink } from '../../utils/labReportHelpers';

export interface MobileNotificationItem {
  _id: string;
  userId: string;
  title: string;
  message: string;
  type?: string;
  data?: any;
  actionLabel?: string;
  actionUrl?: string;
  read: boolean;
  createdAt: string;
}

export const NotificationsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<MobileNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/notifications');
      if (res.data?.success) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err: any) {
      console.warn('[NotificationsScreen] Fetch error:', err);
      setErrorMsg(
        err?.response?.data?.message || 'Unable to load notifications. Check your connection.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();

    let activeSocket = getSocket();
    if (!activeSocket) {
      connectSocket().then((s) => {
        s.on('notification:new', handleIncomingNotification);
      });
    } else {
      activeSocket.on('notification:new', handleIncomingNotification);
    }

    return () => {
      const s = getSocket();
      if (s) {
        s.off('notification:new', handleIncomingNotification);
      }
    };
  }, [fetchNotifications]);

  const handleIncomingNotification = (notif: MobileNotificationItem) => {
    setNotifications((prev) => [notif, ...prev.filter((n) => n._id !== notif._id)]);
    setUnreadCount((prev) => prev + 1);
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchNotifications();
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.warn('[NotificationsScreen] Mark read failed:', err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.warn('[NotificationsScreen] Mark all read failed:', err);
    }
  };

  const handleActionPress = (notif: MobileNotificationItem) => {
    if (!notif.read) {
      handleMarkAsRead(notif._id);
    }

    const rawUrl = String(notif.actionUrl || '').trim();
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      Linking.openURL(rawUrl).catch(() => {});
      return;
    }

    const isProvider = String(user?.role || '').toUpperCase() === 'PROVIDER';
    const isCustomer = String(user?.role || '').toUpperCase() === 'CUSTOMER';

    const deepLink = resolveNotificationDeepLink(
      {
        ...(notif.data || {}),
        type: notif.type,
        actionUrl: rawUrl,
      },
      user?.role
    );

    if (deepLink.screen === 'MyLabReports') {
      navigation.navigate('MyLabReports', deepLink.params);
      return;
    }

    if (deepLink.screen === 'ProviderBookingDetails') {
      navigation.navigate('ProviderBookingDetails', deepLink.params);
      return;
    }

    if (deepLink.screen === 'BookingDetail') {
      if (isCustomer) {
        navigation.navigate('CustomerTabs', {
          screen: 'MyBookingsTab',
          params: { screen: 'BookingDetail', params: deepLink.params },
        });
      } else {
        navigation.navigate('BookingDetail', deepLink.params);
      }
      return;
    }

    if (!rawUrl) return;

    if (rawUrl.includes('/book') || rawUrl === 'book') {
      if (isProvider) {
        navigation.navigate('ProviderPendingBookings');
      } else if (isCustomer) {
        navigation.navigate('CustomerTabs', { screen: 'BookTab' });
      } else {
        navigation.navigate('BookService');
      }
    } else if (rawUrl.includes('/bookings') || rawUrl.includes('/appointments')) {
      if (isProvider) {
        navigation.navigate('ProviderBookings');
      } else if (isCustomer) {
        navigation.navigate('CustomerTabs', { screen: 'MyBookingsTab' });
      } else {
        navigation.goBack();
      }
    } else if (rawUrl.includes('/profile')) {
      if (isProvider) {
        navigation.navigate('ProviderProfile');
      } else if (isCustomer) {
        navigation.navigate('CustomerTabs', { screen: 'ProfileTab' });
      } else {
        navigation.goBack();
      }
    } else if (rawUrl.includes('/dashboard') || rawUrl === '/') {
      if (isProvider) {
        navigation.navigate('ProviderHome');
      } else if (isCustomer) {
        navigation.navigate('CustomerTabs', { screen: 'HomeTab' });
      } else {
        navigation.goBack();
      }
    } else if (rawUrl.includes('/support') || rawUrl.includes('/help')) {
      navigation.navigate('HelpCenter');
    } else {
      navigation.goBack();
    }
  };

  const formatRelativeTime = (isoString: string) => {
    try {
      const diffMs = Date.now() - new Date(isoString).getTime();
      const diffSecs = Math.floor(diffMs / 1000);
      if (diffSecs < 60) return 'Just now';
      const diffMins = Math.floor(diffSecs / 60);
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays}d ago`;
      return new Date(isoString).toLocaleDateString();
    } catch {
      return '';
    }
  };

  const renderItem = ({ item }: { item: MobileNotificationItem }) => (
    <TouchableOpacity
      style={[styles.card, !item.read ? styles.cardUnread : styles.cardRead]}
      activeOpacity={0.8}
      onPress={() => {
        if (item.actionUrl || item.data?.reportId || item.data?.bookingId) {
          handleActionPress(item);
        } else if (!item.read) {
          handleMarkAsRead(item._id);
        }
      }}
      accessibilityRole="button"
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleRow}>
          {!item.read && <View style={styles.unreadDot} />}
          <Text style={[styles.title, !item.read && styles.titleUnread]} numberOfLines={2}>
            {item.title}
          </Text>
        </View>
        <Text style={styles.timeText}>{formatRelativeTime(item.createdAt)}</Text>
      </View>

      <Text style={[styles.message, !item.read && styles.messageUnread]}>{item.message}</Text>

      {item.actionLabel && item.actionUrl && (
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleActionPress(item)}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <Text style={styles.actionBtnText}>{item.actionLabel}</Text>
            <Ionicons name="arrow-forward" size={14} color={Palette.textInverse} />
          </TouchableOpacity>
        </View>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <OfflineBanner visible={Boolean(errorMsg)} onRetry={fetchNotifications} />
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) },
        ]}
      >
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={20} color={Palette.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>Notifications</Text>
            {unreadCount > 0 ? (
              <Text style={styles.headerSubtitle}>
                {unreadCount} unread update{unreadCount > 1 ? 's' : ''}
              </Text>
            ) : (
              <Text style={styles.headerSubtitle}>All caught up</Text>
            )}
          </View>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            style={styles.markAllBtn}
            onPress={handleMarkAllAsRead}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Mark all notifications as read"
          >
            <Ionicons name="checkmark-done" size={16} color={Palette.primary} />
            <Text style={styles.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={{ padding: Spacing[4], gap: Spacing[3] }}>
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : errorMsg && notifications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Could not load notifications"
            description={errorMsg}
            actionLabel="Try again"
            onAction={fetchNotifications}
          />
        </View>
      ) : notifications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <EmptyState
            icon="notifications-outline"
            title="No Notifications Yet"
            description="Booking updates, health announcements, and specialist alerts appear here."
          />
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Palette.primary]}
              tintColor={Palette.primary}
            />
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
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
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Palette.text,
  },
  headerSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    backgroundColor: Palette.infoBg,
    borderRadius: Radius.sm,
  },
  markAllText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  listContent: {
    padding: Spacing[4],
    gap: Spacing[3],
  },
  card: {
    padding: Spacing[4],
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  cardUnread: {
    backgroundColor: Palette.infoBg,
    borderColor: Palette.infoBorder,
  },
  cardRead: {
    backgroundColor: Palette.surface,
    borderColor: Palette.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing[2],
    marginBottom: Spacing[1],
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: Spacing[2],
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
  },
  title: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '600',
    color: Palette.text,
    flex: 1,
  },
  titleUnread: {
    fontWeight: '700',
  },
  timeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
    fontWeight: '500',
  },
  message: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    lineHeight: 20,
    color: Palette.textMuted,
  },
  messageUnread: {
    color: Palette.textSecondary,
  },
  actionRow: {
    marginTop: Spacing[3],
    flexDirection: 'row',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.primary,
    paddingHorizontal: Spacing[4],
    borderRadius: Radius.sm,
  },
  actionBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing[6],
  },
});
