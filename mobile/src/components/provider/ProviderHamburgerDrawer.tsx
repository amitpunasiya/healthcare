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
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';

const { width, height } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(width * 0.78, 320);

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
  const { user, logout } = useAuth();
  const [profileData, setProfileData] = useState<any>(null);
  const [pendingCount, setPendingCount] = useState<number>(initialPendingCount ?? 0);
  const [slideAnim] = useState(new Animated.Value(DRAWER_WIDTH));
  const [fadeAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();

      loadProfileAndBadge();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: DRAWER_WIDTH,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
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
    } catch (e) {
      // silent fallback
    }
  };

  const handleNavigate = (screenName: string) => {
    onClose();
    setTimeout(() => {
      navigation.navigate(screenName);
    }, 150);
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out of Vitlojas Provider?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          onClose();
          await logout();
        },
      },
    ]);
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
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlayContainer}>
        {/* Semi-transparent Backdrop */}
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]} />
        </TouchableWithoutFeedback>

        {/* Sliding Right-Side Drawer */}
        <Animated.View
          style={[
            styles.drawer,
            {
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          {/* Header Profile Section */}
          <View style={styles.header}>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={24} color={Colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.profileRow}
              onPress={() => handleNavigate('ProviderProfile')}
              activeOpacity={0.7}
              accessibilityLabel="View Provider Profile"
            >
              <View style={styles.avatarContainer}>
                {profileData?.profile?.photo ? (
                  <Image
                    source={{ uri: profileData.profile.photo }}
                    style={styles.avatarImage}
                  />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Text style={styles.avatarText}>
                      {providerName.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
                {isVerified && (
                  <View style={styles.verifiedCheckBadge}>
                    <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
                  </View>
                )}
              </View>

              <View style={styles.profileDetails}>
                <Text style={styles.providerName} numberOfLines={1}>
                  {providerName}
                </Text>
                <Text style={styles.categoryBadge} numberOfLines={1}>
                  {categoryName}
                </Text>

                {/* Verification Status Badge */}
                <View
                  style={[
                    styles.statusPill,
                    isVerified ? styles.statusPillVerified : styles.statusPillPending,
                  ]}
                >
                  <View
                    style={[
                    styles.statusDot,
                    { backgroundColor: isVerified ? Colors.success : Colors.warning },
                    ]}
                  />
                  <Text
                    style={[
                      styles.statusText,
                      { color: isVerified ? '#065f46' : '#92400e' },
                    ]}
                  >
                    {isVerified ? 'Verified Provider' : 'Under Review'}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            {phoneOrEmail ? (
              <View style={styles.contactRow}>
                <Ionicons name="call-outline" size={13} color={Colors.textMuted} />
                <Text style={styles.contactText} numberOfLines={1}>
                  {phoneOrEmail}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.divider} />

          {/* Menu Items */}
          <View style={styles.menuContainer}>
            {menuItems.map((item) => {
              const isSelected = currentRoute === item.screen;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.menuItem, isSelected && styles.menuItemActive]}
                  onPress={() => handleNavigate(item.screen)}
                  activeOpacity={0.7}
                >
                  <View style={styles.menuItemLeft}>
                    <View
                      style={[
                        styles.iconBox,
                        isSelected && { backgroundColor: Colors.primary },
                      ]}
                    >
                      <Ionicons
                        name={(isSelected ? item.activeIcon : item.icon) as any}
                        size={20}
                        color={isSelected ? '#ffffff' : Colors.primary}
                      />
                    </View>
                    <Text
                      style={[
                        styles.menuItemText,
                        isSelected && styles.menuItemTextActive,
                      ]}
                    >
                      {item.title}
                    </Text>
                  </View>

                  {/* Pending Badge */}
                  {item.badge !== undefined && (
                    <View
                      style={[
                        styles.badgePill,
                        item.badge > 0 ? styles.badgePillActive : styles.badgePillZero,
                      ]}
                    >
                      {item.badge > 0 && <View style={styles.badgePulseDot} />}
                      <Text
                        style={[
                          styles.badgeText,
                          item.badge > 0 ? styles.badgeTextActive : styles.badgeTextZero,
                        ]}
                      >
                        {item.badge}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Bottom Logout Button & Footer */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.logoutBtn}
              onPress={handleLogout}
              activeOpacity={0.7}
            >
              <Ionicons name="log-out-outline" size={20} color={Colors.danger} />
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>

            <View style={styles.brandFooter}>
              <Ionicons name="pulse" size={14} color={Colors.primary} />
              <Text style={styles.versionText}>Vitlojas Provider v1.0 • 2026</Text>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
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
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  drawer: {
    width: DRAWER_WIDTH,
    height: '100%',
    backgroundColor: Colors.surface,
    paddingTop: Platform.OS === 'ios' ? 48 : 36,
    paddingBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 20,
    justifyContent: 'space-between',
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  closeBtn: {
    alignSelf: 'flex-end',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatarImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  avatarFallback: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.primary,
  },
  verifiedCheckBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: Colors.surface,
    borderRadius: 10,
  },
  profileDetails: {
    flex: 1,
  },
  providerName: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 2,
  },
  categoryBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
    marginBottom: 6,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  statusPillVerified: {
    backgroundColor: '#d1fae5',
  },
  statusPillPending: {
    backgroundColor: '#fef3c7',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 4,
  },
  contactText: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 4,
  },
  menuContainer: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 4,
  },
  menuItemActive: {
    backgroundColor: Colors.primaryLight,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textMain,
  },
  menuItemTextActive: {
    color: Colors.primaryDark,
    fontWeight: '800',
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 4,
  },
  badgePillActive: {
    backgroundColor: '#fee2e2',
  },
  badgePillZero: {
    backgroundColor: '#f1f5f9',
  },
  badgePulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.danger,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  badgeTextActive: {
    color: Colors.danger,
  },
  badgeTextZero: {
    color: Colors.textMuted,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    marginBottom: 16,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.danger,
  },
  brandFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  versionText: {
    fontSize: 11,
    color: Colors.textLight,
    fontWeight: '600',
  },
});
