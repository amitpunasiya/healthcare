import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Image,
  Dimensions,
  Animated,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { FontFamily, FontSize, Palette, Radius, Shadow, Spacing, TouchTarget } from '../../theme/tokens';
import { ConfirmDialog } from '../ui';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { getProviderPhotoUrl } from '../../utils/photoUtils';

const { width } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(width * 0.8, 320);

interface ProviderHamburgerDrawerProps {
  visible: boolean;
  onClose: () => void;
  navigation: any;
  currentRoute?: string;
  pendingCount?: number;
}

export const ProviderHamburgerDrawer: React.FC<ProviderHamburgerDrawerProps> = ({
  visible,
  onClose,
  navigation,
  currentRoute,
  pendingCount: initialPendingCount,
}) => {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const [profileData, setProfileData] = useState<any>(null);
  const [pendingCount, setPendingCount] = useState<number>(initialPendingCount ?? 0);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [slideAnim] = useState(new Animated.Value(DRAWER_WIDTH));
  const [fadeAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      setAvatarFailed(false);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();

      loadProfileAndBadge();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: DRAWER_WIDTH,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  const loadProfileAndBadge = async () => {
    try {
      const [profileRes, pendingRes] = await Promise.all([
        api.get('/provider/me').catch(() => null),
        api.get('/provider/pending-count').catch(() => null),
      ]);

      if (profileRes?.data?.success) {
        setProfileData(profileRes.data);
      }
      if (pendingRes?.data?.success && pendingRes.data.count !== undefined) {
        setPendingCount(pendingRes.data.count);
      }
    } catch {
      // silent fallback
    }
  };

  const handleNavigate = (screenName: string) => {
    onClose();
    setTimeout(() => {
      navigation.navigate(screenName);
    }, 150);
  };

  const verificationStatus =
    profileData?.user?.verificationStatus || user?.verificationStatus || 'PENDING_VERIFICATION';
  const isVerified = verificationStatus === 'VERIFIED';
  const providerName =
    profileData?.profile?.fullName || user?.fullName || 'Vitlojas Specialist';
  const categoryName =
    profileData?.profile?.category?.name ||
    profileData?.profile?.qualification ||
    'Healthcare Provider';
  const phoneOrEmail = profileData?.user?.phone || user?.phone || user?.email || '';

  const menuItems = [
    {
      id: 'menu',
      title: 'Profile & Account Menu',
      icon: 'grid-outline',
      activeIcon: 'grid',
      screen: 'ProviderProfileMenu',
    },
    {
      id: 'profile',
      title: 'My Profile & Details',
      icon: 'person-outline',
      activeIcon: 'person',
      screen: 'ProviderProfile',
    },
    {
      id: 'ratings',
      title: 'My Ratings & Reviews',
      icon: 'star-outline',
      activeIcon: 'star',
      screen: 'MyRatings',
    },
    {
      id: 'bookings',
      title: 'My Bookings',
      icon: 'calendar-outline',
      activeIcon: 'calendar',
      screen: 'ProviderBookings',
    },
    {
      id: 'earnings',
      title: 'Earnings',
      icon: 'wallet-outline',
      activeIcon: 'wallet',
      screen: 'ProviderEarnings',
    },
    {
      id: 'pending',
      title: 'Pending Bookings',
      icon: 'time-outline',
      activeIcon: 'time',
      screen: 'ProviderPendingBookings',
      badge: pendingCount,
    },
    {
      id: 'settings',
      title: 'Settings',
      icon: 'settings-outline',
      activeIcon: 'settings',
      screen: 'ProviderSettings',
    },
    {
      id: 'notifications',
      title: 'Notifications',
      icon: 'notifications-outline',
      activeIcon: 'notifications',
      screen: 'Notifications',
    },
    {
      id: 'help',
      title: 'Help & Support',
      icon: 'help-buoy-outline',
      activeIcon: 'help-buoy',
      screen: 'HelpCenter',
    },
    {
      id: 'share',
      title: 'Share & Invite',
      icon: 'share-social-outline',
      activeIcon: 'share-social',
      screen: 'ShareInvite',
    },
  ];

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="none"
        onRequestClose={onClose}
        statusBarTranslucent
      >
        <View style={styles.overlayContainer}>
          <TouchableWithoutFeedback onPress={onClose}>
            <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]} />
          </TouchableWithoutFeedback>

          <Animated.View
            style={[
              styles.drawer,
              {
                paddingTop: Math.max(insets.top, Spacing[6]) + Spacing[2],
                paddingBottom: Math.max(insets.bottom, Spacing[4]),
                transform: [{ translateX: slideAnim }],
              },
            ]}
          >
            <View style={styles.header}>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close menu"
              >
                <Ionicons name="close" size={22} color={Palette.textMuted} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.profileRow}
                onPress={() => handleNavigate('ProviderProfile')}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="View Provider Profile"
              >
                <View style={styles.avatarContainer}>
                  {getProviderPhotoUrl(profileData?.profile?.photo) && !avatarFailed ? (
                    <Image
                      source={{ uri: getProviderPhotoUrl(profileData.profile.photo)! }}
                      style={styles.avatarImage}
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <View style={styles.avatarFallback}>
                      <Text style={styles.avatarText}>{providerName.charAt(0).toUpperCase()}</Text>
                    </View>
                  )}
                  {isVerified ? (
                    <View style={styles.verifiedCheckBadge}>
                      <Ionicons name="checkmark-circle" size={16} color={Palette.success} />
                    </View>
                  ) : null}
                </View>

                <View style={styles.profileDetails}>
                  <Text style={styles.providerName} numberOfLines={1}>
                    {providerName}
                  </Text>
                  <Text style={styles.categoryBadge} numberOfLines={1}>
                    {categoryName}
                  </Text>

                  <View style={[styles.statusPill, isVerified ? styles.statusPillVerified : styles.statusPillPending]}>
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: isVerified ? Palette.success : Palette.warning },
                      ]}
                    />
                    <Text
                      style={[
                        styles.statusText,
                        { color: isVerified ? Palette.successText : Palette.warningText },
                      ]}
                    >
                      {isVerified ? 'Verified Provider' : 'Under Review'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>

              {phoneOrEmail ? (
                <View style={styles.contactRow}>
                  <Ionicons name="call-outline" size={14} color={Palette.textMuted} />
                  <Text style={styles.contactText} numberOfLines={1}>
                    {phoneOrEmail}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.divider} />

            <ScrollView style={styles.menuContainer} showsVerticalScrollIndicator={false}>
              {menuItems.map((item) => {
                const isSelected = currentRoute === item.screen;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.menuItem, isSelected && styles.menuItemActive]}
                    onPress={() => handleNavigate(item.screen)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                  >
                    <View style={styles.menuItemLeft}>
                      <View style={[styles.iconBox, isSelected && { backgroundColor: Palette.primary }]}>
                        <Ionicons
                          name={(isSelected ? item.activeIcon : item.icon) as any}
                          size={20}
                          color={isSelected ? Palette.textInverse : Palette.primary}
                        />
                      </View>
                      <Text style={[styles.menuItemText, isSelected && styles.menuItemTextActive]}>
                        {item.title}
                      </Text>
                    </View>

                    {item.badge !== undefined ? (
                      <View style={[styles.badgePill, item.badge > 0 ? styles.badgePillActive : styles.badgePillZero]}>
                        {item.badge > 0 ? <View style={styles.badgePulseDot} /> : null}
                        <Text style={[styles.badgeText, item.badge > 0 ? styles.badgeTextActive : styles.badgeTextZero]}>
                          {item.badge}
                        </Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.logoutBtn}
                onPress={() => setConfirmLogoutOpen(true)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Sign Out"
              >
                <Ionicons name="log-out-outline" size={20} color={Palette.danger} />
                <Text style={styles.logoutText}>Sign Out</Text>
              </TouchableOpacity>

              <View style={styles.brandFooter}>
                <Text style={styles.versionText}>Vitlojas Provider</Text>
              </View>
            </View>
          </Animated.View>
        </View>
      </Modal>

      <ConfirmDialog
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={async () => {
          setConfirmLogoutOpen(false);
          onClose();
          await logout();
        }}
        title="Sign out?"
        message="Are you sure you want to log out of Vitlojas Provider?"
        confirmLabel="Sign Out"
        confirmVariant="danger"
      />
    </>
  );
};

const styles = StyleSheet.create({
  overlayContainer: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  drawer: {
    width: DRAWER_WIDTH,
    height: '100%',
    backgroundColor: Palette.surface,
    ...Shadow.md,
    justifyContent: 'space-between',
  },
  header: {
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[4],
  },
  closeBtn: {
    alignSelf: 'flex-end',
    width: TouchTarget.minWidth,
    height: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing[2],
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
  },
  avatarContainer: {
    position: 'relative',
  },
  avatarImage: {
    width: 56,
    height: 56,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: Palette.primary,
  },
  avatarFallback: {
    width: 56,
    height: 56,
    borderRadius: Radius.full,
    backgroundColor: Palette.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Palette.primary,
  },
  avatarText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Palette.primary,
  },
  verifiedCheckBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: Palette.surface,
    borderRadius: Radius.full,
  },
  profileDetails: {
    flex: 1,
    minWidth: 0,
  },
  providerName: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: 2,
  },
  categoryBadge: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textMuted,
    marginBottom: Spacing[1],
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    paddingHorizontal: Spacing[2],
    paddingVertical: 3,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
  },
  statusPillVerified: {
    backgroundColor: Palette.successBg,
  },
  statusPillPending: {
    backgroundColor: Palette.warningBg,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    marginTop: Spacing[3],
  },
  contactText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '500',
    color: Palette.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: Palette.border,
    marginVertical: Spacing[1],
  },
  menuContainer: {
    flex: 1,
    paddingHorizontal: Spacing[3],
    paddingTop: Spacing[2],
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TouchTarget.minHeight,
    paddingVertical: Spacing[2],
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.md,
    marginBottom: Spacing[1],
  },
  menuItemActive: {
    backgroundColor: Palette.primaryLight,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    flex: 1,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    backgroundColor: Palette.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Palette.text,
  },
  menuItemTextActive: {
    color: Palette.primaryHover,
    fontWeight: '700',
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing[2],
    paddingVertical: 3,
    borderRadius: Radius.full,
    gap: Spacing[1],
  },
  badgePillActive: {
    backgroundColor: Palette.dangerBg,
  },
  badgePillZero: {
    backgroundColor: Palette.surfaceSubtle,
  },
  badgePulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Palette.danger,
  },
  badgeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  badgeTextActive: {
    color: Palette.dangerText,
  },
  badgeTextZero: {
    color: Palette.textMuted,
  },
  footer: {
    paddingHorizontal: Spacing[4],
    paddingTop: Spacing[3],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    minHeight: TouchTarget.minHeight,
    paddingVertical: Spacing[2],
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    backgroundColor: Palette.dangerBg,
    justifyContent: 'center',
    marginBottom: Spacing[3],
  },
  logoutText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.dangerText,
  },
  brandFooter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  versionText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
    fontWeight: '600',
  },
});
