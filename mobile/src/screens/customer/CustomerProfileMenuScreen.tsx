import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Linking,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { getProviderPhotoUrl } from '../../utils/photoUtils';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, ConfirmDialog, Modal } from '../../components/ui';

interface MenuRow {
  id: string;
  label: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
  badge?: string;
  badgeVariant?: 'info' | 'warning' | 'success' | 'danger' | 'neutral';
  onPress: () => void;
}

export const CustomerProfileMenuScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { user, logout, refreshUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [totalReviews, setTotalReviews] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [newReportsCount, setNewReportsCount] = useState(0);
  const [pendingPolicyCount, setPendingPolicyCount] = useState(0);
  const [avatarError, setAvatarError] = useState(false);
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const [revRes, notifRes, polRes, repRes] = await Promise.all([
        api.get('/reviews/my-reviews').catch(() => null),
        api.get('/notifications').catch(() => null),
        api.get('/policies/my').catch(() => null),
        api.get('/reports/my-reports').catch(() => null),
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
      if (repRes?.data?.success && Array.isArray(repRes.data.reports)) {
        const unread = repRes.data.reports.filter(
          (r: any) => !r?.viewedAt && r?.isViewed !== true
        ).length;
        setNewReportsCount(unread);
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

  const fullName = user?.profile?.fullName || user?.fullName || 'Vitlojas Customer';
  const phoneDisplay = user?.phone ? `+91 ${user.phone}` : user?.email || 'Verified Patient';
  const photoUri = !avatarError ? getProviderPhotoUrl(user?.profile?.photo || user?.photo) : null;

  const menuRows: MenuRow[] = [
    {
      id: 'my-profile',
      label: 'My Profile',
      subtitle: 'Personal details, Indore address & emergency contact',
      icon: 'person-outline',
      iconColor: Palette.info,
      iconBg: Palette.infoBg,
      onPress: () => navigation.navigate('CustomerProfileEdit'),
    },
    {
      id: 'my-ratings',
      label: 'My Ratings & Reviews',
      subtitle: 'Reviews you shared for healthcare visits',
      icon: 'star-outline',
      iconColor: Palette.warningText,
      iconBg: Palette.warningBg,
      badge: totalReviews > 0 ? `${totalReviews}` : undefined,
      badgeVariant: 'warning',
      onPress: () => navigation.navigate('MyRatings'),
    },
    {
      id: 'help-support',
      label: 'Help & Support',
      subtitle: 'Vitlojas Assistant, chat history, FAQs & helpline',
      icon: 'help-circle-outline',
      iconColor: Palette.infoText,
      iconBg: Palette.infoBg,
      badge: 'Support',
      badgeVariant: 'info',
      onPress: () => navigation.navigate('HelpCenter'),
    },
    {
      id: 'payments',
      label: 'Payment & Transactions',
      subtitle: 'Invoices, UPI/card receipts & payment history',
      icon: 'card-outline',
      iconColor: Palette.successText,
      iconBg: Palette.successBg,
      onPress: () => navigation.navigate('CustomerPayments'),
    },
    {
      id: 'my-bookings',
      label: 'My Bookings',
      subtitle: 'Active appointments & booking history',
      icon: 'calendar-outline',
      iconColor: Palette.primary,
      iconBg: Palette.primaryLight,
      onPress: () => navigation.navigate('MyBookingsTab'),
    },
    {
      id: 'lab-reports',
      label: 'Lab Reports',
      subtitle: 'View, download & share digital pathology reports',
      icon: 'document-text-outline',
      iconColor: Palette.primary,
      iconBg: Palette.primaryLight,
      badge: newReportsCount > 0 ? `${newReportsCount} New` : undefined,
      badgeVariant: 'info',
      onPress: () => navigation.navigate('MyLabReports'),
    },
    {
      id: 'safety',
      label: 'Safety',
      subtitle: 'Start OTP security, verified specialists & 112 SOS',
      icon: 'shield-checkmark-outline',
      iconColor: Palette.successText,
      iconBg: Palette.successBg,
      onPress: () => setSafetyModalOpen(true),
    },
    {
      id: 'refer-earn',
      label: 'Refer & Earn',
      subtitle: 'Invite family & friends to Vitlojas home healthcare',
      icon: 'gift-outline',
      iconColor: Palette.primary,
      iconBg: Palette.primaryLight,
      onPress: () => navigation.navigate('ShareInvite'),
    },
    {
      id: 'notifications',
      label: 'Notifications',
      subtitle: 'Booking updates, specialist arrival & lab report alerts',
      icon: 'notifications-outline',
      iconColor: Palette.infoText,
      iconBg: Palette.infoBg,
      badge: unreadNotifs > 0 ? `${unreadNotifs} New` : undefined,
      badgeVariant: 'info',
      onPress: () => navigation.navigate('Notifications'),
    },
    {
      id: 'complaints',
      label: 'Complaints',
      subtitle: 'Track support tickets or report a service issue',
      icon: 'warning-outline',
      iconColor: Palette.warningText,
      iconBg: Palette.warningBg,
      onPress: () => navigation.navigate('MySupportRequests'),
    },
    {
      id: 'policies',
      label: 'Policies',
      subtitle: 'Cancellation, Refund, Safety & Patient Responsibilities',
      icon: 'shield-checkmark-outline',
      iconColor: Palette.info,
      iconBg: Palette.infoBg,
      badge: pendingPolicyCount > 0 ? 'Updated' : undefined,
      badgeVariant: 'warning',
      onPress: () => navigation.navigate('CustomerPolicies'),
    },
    {
      id: 'settings',
      label: 'Settings',
      subtitle: 'Account info, doorstep address & server settings',
      icon: 'settings-outline',
      iconColor: Palette.textSecondary,
      iconBg: Palette.surfaceSubtle,
      onPress: () => navigation.navigate('CustomerProfileEdit'),
    },
  ];

  return (
    <View style={styles.container}>
      <View style={[styles.topHeader, { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) }]}>
        <Text style={styles.screenTitle}>Account & Menu</Text>
        <View style={styles.brandPill}>
          <Text style={styles.brandPillText}>VITLOJAS</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Palette.primary]} />
        }
      >
        <TouchableOpacity
          style={styles.profileHeaderCard}
          onPress={() => navigation.navigate('CustomerProfileEdit')}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Edit customer profile"
        >
          <View style={styles.avatarCircle}>
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                style={styles.avatarImage}
                onError={() => setAvatarError(true)}
              />
            ) : (
              <Text style={styles.avatarInitial}>{fullName.charAt(0).toUpperCase()}</Text>
            )}
          </View>
          <View style={{ flex: 1, marginLeft: Spacing[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[1] }}>
              <Text style={styles.profileName} numberOfLines={1}>
                {fullName}
              </Text>
              <Ionicons name="checkmark-circle" size={16} color={Palette.success} />
            </View>
            <Text style={styles.profilePhone}>{phoneDisplay}</Text>
            <Text style={styles.profileSub}>
              {user?.carePulseId ? `ID: ${user.carePulseId}` : 'Tap to edit customer profile'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={Palette.textSubtle} />
        </TouchableOpacity>

        <View style={styles.menuListContainer}>
          {menuRows.map((row) => (
            <TouchableOpacity
              key={row.id}
              style={styles.menuRow}
              onPress={row.onPress}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={row.label}
            >
              <View style={[styles.iconBox, { backgroundColor: row.iconBg }]}>
                <Ionicons name={row.icon} size={20} color={row.iconColor} />
              </View>
              <View style={{ flex: 1, marginLeft: Spacing[3] }}>
                <Text style={styles.rowLabel}>{row.label}</Text>
                {row.subtitle ? (
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {row.subtitle}
                  </Text>
                ) : null}
              </View>
              {row.badge ? (
                <Badge label={row.badge} variant={row.badgeVariant || 'info'} />
              ) : null}
              <Ionicons
                name="chevron-forward"
                size={18}
                color={Palette.textSubtle}
                style={{ marginLeft: Spacing[2] }}
              />
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={[styles.menuRow, { borderBottomWidth: 0 }]}
            onPress={() => setLogoutConfirmOpen(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Logout"
          >
            <View style={[styles.iconBox, { backgroundColor: Palette.dangerBg }]}>
              <Ionicons name="log-out-outline" size={20} color={Palette.dangerText} />
            </View>
            <View style={{ flex: 1, marginLeft: Spacing[3] }}>
              <Text style={[styles.rowLabel, { color: Palette.dangerText }]}>Logout</Text>
              <Text style={styles.rowSub}>Sign out of your Vitlojas account</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Palette.dangerBorder} />
          </TouchableOpacity>
        </View>

        <View style={styles.footerBrand}>
          <Text style={styles.footerTitle}>VITLOJAS</Text>
          <Text style={styles.footerSub}>Patient Portal</Text>
        </View>
      </ScrollView>

      <Modal
        open={safetyModalOpen}
        onClose={() => setSafetyModalOpen(false)}
        title="Vitlojas Patient Safety"
        description="Home visit verification and emergency help"
        footer={
          <View style={{ gap: Spacing[2] }}>
            <Button
              title="Call 112 Emergency SOS"
              variant="danger"
              leftIcon={<Ionicons name="call" size={16} color={Palette.textInverse} />}
              onPress={() => {
                setSafetyModalOpen(false);
                Linking.openURL('tel:112');
              }}
              fullWidth
            />
            <Button
              title="Report an Issue"
              variant="secondary"
              onPress={() => {
                setSafetyModalOpen(false);
                navigation.navigate('ReportIssue', { reportType: 'PROVIDER_COMPLAINT' });
              }}
              fullWidth
            />
            <Button title="Close" variant="ghost" onPress={() => setSafetyModalOpen(false)} fullWidth />
          </View>
        }
      >
        <View style={{ gap: Spacing[3] }}>
          <View style={styles.safetyItem}>
            <Ionicons name="shield-checkmark-outline" size={18} color={Palette.successText} />
            <Text style={styles.safetyText}>
              Every specialist completes government-ID and qualification verification.
            </Text>
          </View>
          <View style={styles.safetyItem}>
            <Ionicons name="key-outline" size={18} color={Palette.primary} />
            <Text style={styles.safetyText}>
              Share your 4-digit Start OTP only when the specialist arrives at your doorstep.
            </Text>
          </View>
          <View style={styles.safetyItem}>
            <Ionicons name="call-outline" size={18} color={Palette.dangerText} />
            <Text style={styles.safetyText}>
              For medical or personal emergencies, call 112 immediately or reach Vitlojas Support.
            </Text>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={async () => {
          setLogoutConfirmOpen(false);
          await logout();
        }}
        title="Logout"
        message="Are you sure you want to sign out of your Vitlojas account?"
        confirmLabel="Logout"
        cancelLabel="Cancel"
        confirmVariant="danger"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.surface,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  screenTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.text,
  },
  brandPill: {
    backgroundColor: Palette.brandObsidian,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[1],
    borderRadius: Radius.full,
  },
  brandPillText: {
    fontFamily: FontFamily,
    color: Palette.brandNeon,
    fontSize: FontSize.xs,
    fontWeight: '800',
    letterSpacing: 1,
  },
  scrollContent: {},
  profileHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[4],
    backgroundColor: Palette.surface,
    borderBottomWidth: 8,
    borderBottomColor: Palette.bg,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    borderWidth: 2,
    borderColor: Palette.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 60,
    height: 60,
  },
  avatarInitial: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '800',
    color: Palette.primary,
  },
  profileName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  profilePhone: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.textSecondary,
    marginTop: 2,
  },
  profileSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  menuListContainer: {
    backgroundColor: Palette.surface,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
    backgroundColor: Palette.surface,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  rowSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  footerBrand: {
    alignItems: 'center',
    marginTop: Spacing[6],
    paddingBottom: Spacing[3],
  },
  footerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: Palette.text,
  },
  footerSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  safetyItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing[2],
  },
  safetyText: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    lineHeight: 20,
  },
});
