import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Linking,
  Platform,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { getSocket, connectSocket } from '../../api/socket';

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

  const statusBarOffset = Platform.select({
    ios: Math.max(insets.top, 44),
    android: Math.max(insets.top, StatusBar.currentHeight || 24),
    default: insets.top || 16,
  });

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications');
      if (res.data?.success) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err) {
      console.warn('[NotificationsScreen] Fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();

    // Socket real-time listener for incoming notification pushes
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

    if (!notif.actionUrl) return;

    const url = notif.actionUrl.trim();

    if (url.startsWith('http://') || url.startsWith('https://')) {
      Linking.openURL(url).catch(() => {});
      return;
    }

    // Role-aware internal destination mapping
    const isProvider = user?.role === 'PROVIDER';

    if (url.includes('/book') || url === 'book') {
      if (isProvider) {
        navigation.navigate('ProviderPendingBookings');
      } else {
        navigation.navigate('BookTab');
      }
    } else if (url.includes('/bookings') || url.includes('/appointments')) {
      if (isProvider) {
        navigation.navigate('ProviderBookings');
      } else {
        navigation.navigate('MyBookingsTab');
      }
    } else if (url.includes('/profile')) {
      if (isProvider) {
        navigation.navigate('ProviderProfile');
      } else {
        navigation.navigate('ProfileTab');
      }
    } else if (url.includes('/dashboard') || url === '/') {
      if (isProvider) {
        navigation.navigate('ProviderHome');
      } else {
        navigation.navigate('HomeTab');
      }
    } else if (url.includes('/support') || url.includes('/help')) {
      navigation.navigate('HelpCenter');
    } else {
      // Safe fallback: navigate back or to main screen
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
      style={[
        styles.card,
        !item.read ? styles.cardUnread : styles.cardRead,
      ]}
      activeOpacity={0.8}
      onPress={() => {
        if (!item.read) handleMarkAsRead(item._id);
      }}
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

      <Text style={[styles.message, !item.read && styles.messageUnread]}>
        {item.message}
      </Text>

      {item.actionLabel && item.actionUrl && (
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleActionPress(item)}
            activeOpacity={0.7}
          >
            <Text style={styles.actionBtnText}>{item.actionLabel}</Text>
            <Ionicons name="arrow-forward" size={14} color="#ffffff" />
          </TouchableOpacity>
        </View>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: statusBarOffset + 8 }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={24} color={Colors.textMain} />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>Notifications</Text>
            {unreadCount > 0 ? (
              <Text style={styles.headerSubtitle}>{unreadCount} unread update{unreadCount > 1 ? 's' : ''}</Text>
            ) : (
              <Text style={styles.headerSubtitle}>Stay up to date</Text>
            )}
          </View>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            style={styles.markAllBtn}
            onPress={handleMarkAllAsRead}
            activeOpacity={0.7}
          >
            <Ionicons name="checkmark-done" size={16} color={Colors.primary} />
            <Text style={styles.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Main Content */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading notifications...</Text>
        </View>
      ) : notifications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="notifications-outline" size={38} color={Colors.textLight} />
          </View>
          <Text style={styles.emptyTitle}>No Notifications Yet</Text>
          <Text style={styles.emptyDesc}>
            You will receive updates on booking statuses, health announcements, and specialist alerts right here.
          </Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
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
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textMain,
  },
  headerSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '500',
    marginTop: 1,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#e0f2fe',
    borderRadius: 8,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  card: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  cardUnread: {
    backgroundColor: '#f0f9ff',
    borderColor: '#bae6fd',
  },
  cardRead: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 6,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textMain,
    flex: 1,
  },
  titleUnread: {
    fontWeight: '800',
    color: '#0f172a',
  },
  timeText: {
    fontSize: 11,
    color: Colors.textLight,
    fontWeight: '500',
  },
  message: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textMuted,
  },
  messageUnread: {
    color: '#334155',
    fontWeight: '500',
  },
  actionRow: {
    marginTop: 10,
    flexDirection: 'row',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  actionBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: Colors.textMuted,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 6,
  },
  emptyDesc: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
});
