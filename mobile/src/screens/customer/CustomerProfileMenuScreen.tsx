import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Linking,
  Platform,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api from '../../api/client';

interface MenuRow {
  id: string;
  label: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
  badge?: string;
  badgeColor?: string;
  badgeBg?: string;
  onPress: () => void;
}

export const CustomerProfileMenuScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout, refreshUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [totalReviews, setTotalReviews] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [pendingPolicyCount, setPendingPolicyCount] = useState(0);

  const loadMeta = useCallback(async () => {
    try {
      const [revRes, notifRes, polRes] = await Promise.all([
        api.get('/reviews/my-reviews').catch(() => null),
        api.get('/notifications').catch(() => null),
        api.get('/policies/my').catch(() => null),
      ]);
      if (revRes?.data?.success) {
        setTotalReviews(revRes.data.totalReviews || 0);
      }
      if (notifRes?.data?.success && typeof notifRes.data.unreadCount === 'number') {
        setUnreadNotifs(notifRes.data.unreadCount);
      }
      if (polRes?.data?.success && polRes.data.summary?.pendingReacceptanceCount > 0) {
        setPendingPolicyCount(polRes.data.summary.pendingReacceptanceCount);
      }
    } catch (_) {}
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadMeta();
    }, [loadMeta])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadMeta(), refreshUser ? refreshUser() : Promise.resolve()]);
    setRefreshing(false);
  };

  const handleSafetyPress = () => {
    Alert.alert(
      'Vitlojas Patient Safety',
      '• Every specialist is government-ID & degree verified.\n• Share your 4-digit Start OTP only when the specialist arrives.\n• 24/7 Emergency SOS: Dial 112 or call Vitlojas Support.',
      [
        { text: 'Call 112 SOS', style: 'destructive', onPress: () => Linking.openURL('tel:112') },
        { text: 'Report Issue', onPress: () => navigation.navigate('ReportIssue', { reportType: 'PROVIDER_COMPLAINT' }) },
        { text: 'Close', style: 'cancel' },
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  const fullName = user?.profile?.fullName || user?.fullName || 'Vitlojas Customer';
  const phoneDisplay = user?.phone ? `+91 ${user.phone}` : user?.email || 'Verified Patient';
  const photoUri = user?.profile?.photo || user?.photo;

  // Strictly Customer-only menu items (omitting non-existent Rewards option)
  const menuRows: MenuRow[] = [
    {
      id: 'my-profile',
      label: 'My Profile',
      subtitle: 'Personal details, Indore address & emergency contact',
      icon: 'person-outline',
      iconColor: '#0284c7',
      iconBg: '#e0f2fe',
      onPress: () => navigation.navigate('CustomerProfileEdit'),
    },
    {
      id: 'my-ratings',
      label: 'My Ratings & Reviews',
      subtitle: 'Reviews you shared for healthcare visits',
      icon: 'star-outline',
      iconColor: '#d97706',
      iconBg: '#fef3c7',
      badge: totalReviews > 0 ? `${totalReviews}` : undefined,
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      onPress: () => navigation.navigate('MyRatings'),
    },
    {
      id: 'help-support',
      label: 'Help & Support',
      subtitle: 'Vitlojas AI Chatbot, chat history, FAQs & helpline',
      icon: 'help-circle-outline',
      iconColor: '#2563eb',
      iconBg: '#dbeafe',
      badge: 'AI Chat',
      badgeColor: '#1d4ed8',
      badgeBg: '#dbeafe',
      onPress: () => navigation.navigate('HelpCenter'),
    },
    {
      id: 'payments',
      label: 'Payment & Transactions',
      subtitle: 'Invoices, UPI/card receipts & payment history',
      icon: 'card-outline',
      iconColor: '#059669',
      iconBg: '#d1fae5',
      onPress: () => navigation.navigate('CustomerPayments'),
    },
    {
      id: 'my-bookings',
      label: 'My Bookings',
      subtitle: 'Active appointments & booking history',
      icon: 'calendar-outline',
      iconColor: '#0d9488',
      iconBg: '#ccfbf1',
      onPress: () => navigation.navigate('MyBookingsTab'),
    },
    {
      id: 'safety',
      label: 'Safety',
      subtitle: 'Start OTP security, verified specialists & 112 SOS',
      icon: 'shield-checkmark-outline',
      iconColor: '#16a34a',
      iconBg: '#dcfce7',
      onPress: handleSafetyPress,
    },
    {
      id: 'refer-earn',
      label: 'Refer & Earn',
      subtitle: 'Invite family & friends to Vitlojas home healthcare',
      icon: 'gift-outline',
      iconColor: '#9333ea',
      iconBg: '#f3e8ff',
      onPress: () => navigation.navigate('ShareInvite'),
    },
    {
      id: 'notifications',
      label: 'Notifications',
      subtitle: 'Booking updates, specialist arrival & lab report alerts',
      icon: 'notifications-outline',
      iconColor: '#7c3aed',
      iconBg: '#ede9fe',
      badge: unreadNotifs > 0 ? `${unreadNotifs} New` : undefined,
      badgeColor: '#6d28d9',
      badgeBg: '#ede9fe',
      onPress: () => navigation.navigate('Notifications'),
    },
    {
      id: 'complaints',
      label: 'Complaints',
      subtitle: 'Track support tickets or report a service issue',
      icon: 'warning-outline',
      iconColor: '#ea580c',
      iconBg: '#ffedd5',
      onPress: () => navigation.navigate('MySupportRequests'),
    },
    {
      id: 'policies',
      label: 'Policies',
      subtitle: 'Cancellation, Refund, Safety & Patient Responsibilities',
      icon: 'shield-checkmark-outline',
      iconColor: '#0284c7',
      iconBg: '#e0f2fe',
      badge: pendingPolicyCount > 0 ? 'Updated' : undefined,
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      onPress: () => navigation.navigate('CustomerPolicies'),
    },
    {
      id: 'settings',
      label: 'Settings',
      subtitle: 'Account info, doorstep address & server settings',
      icon: 'settings-outline',
      iconColor: '#475569',
      iconBg: '#f1f5f9',
      onPress: () => navigation.navigate('CustomerProfileEdit'),
    },
  ];

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topHeader}>
        <Text style={styles.screenTitle}>Menu</Text>
        <View style={styles.brandPill}>
          <Text style={styles.brandPillText}>VITLOJAS</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
      >
        {/* Large Clickable Profile Header */}
        <TouchableOpacity
          style={styles.profileHeaderCard}
          onPress={() => navigation.navigate('CustomerProfileEdit')}
          activeOpacity={0.75}
        >
          <View style={styles.avatarCircle}>
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarInitial}>{fullName.charAt(0).toUpperCase()}</Text>
            )}
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.profileName} numberOfLines={1}>{fullName}</Text>
              <Ionicons name="checkmark-circle" size={16} color="#16a34a" />
            </View>
            <Text style={styles.profilePhone}>{phoneDisplay}</Text>
            <Text style={styles.profileSub}>
              {user?.carePulseId ? `ID: ${user.carePulseId}` : 'Tap to edit customer profile'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
        </TouchableOpacity>

        {/* Full-Width Rapido-Style Menu List */}
        <View style={styles.menuListContainer}>
          {menuRows.map((row) => (
            <TouchableOpacity
              key={row.id}
              style={styles.menuRow}
              onPress={row.onPress}
              activeOpacity={0.7}
            >
              <View style={[styles.iconBox, { backgroundColor: row.iconBg }]}>
                <Ionicons name={row.icon} size={20} color={row.iconColor} />
              </View>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={styles.rowLabel}>{row.label}</Text>
                {row.subtitle ? (
                  <Text style={styles.rowSub} numberOfLines={1}>{row.subtitle}</Text>
                ) : null}
              </View>
              {row.badge ? (
                <View style={[styles.badgePill, { backgroundColor: row.badgeBg || '#e0f2fe' }]}>
                  <Text style={[styles.badgeText, { color: row.badgeColor || '#0284c7' }]}>{row.badge}</Text>
                </View>
              ) : null}
              <Ionicons name="chevron-forward" size={18} color="#94a3b8" style={{ marginLeft: 6 }} />
            </TouchableOpacity>
          ))}

          {/* Logout Row */}
          <TouchableOpacity
            style={[styles.menuRow, { borderBottomWidth: 0 }]}
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <View style={[styles.iconBox, { backgroundColor: '#fef2f2' }]}>
              <Ionicons name="log-out-outline" size={20} color="#dc2626" />
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={[styles.rowLabel, { color: '#dc2626' }]}>Logout</Text>
              <Text style={styles.rowSub}>Sign out of your Vitlojas account</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#fca5a5" />
          </TouchableOpacity>
        </View>

        {/* Vitlojas Brand Footer */}
        <View style={styles.footerBrand}>
          <Text style={styles.footerTitle}>VITLOJAS</Text>
          <Text style={styles.footerTagline}>Your Health, Our Care.</Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  brandPill: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  brandPillText: {
    color: '#eff76e',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  profileHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 18,
    backgroundColor: '#ffffff',
    borderBottomWidth: 8,
    borderBottomColor: '#f8fafc',
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#e0f2fe',
    borderWidth: 2,
    borderColor: '#bae6fd',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 60,
    height: 60,
  },
  avatarInitial: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0284c7',
  },
  profileName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  profilePhone: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    marginTop: 2,
  },
  profileSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  menuListContainer: {
    backgroundColor: '#ffffff',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 62,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    backgroundColor: '#ffffff',
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  rowSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  footerBrand: {
    alignItems: 'center',
    marginTop: 24,
    paddingBottom: 12,
  },
  footerTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: '#0f172a',
  },
  footerTagline: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
    marginTop: 2,
  },
});
