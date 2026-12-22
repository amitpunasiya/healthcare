import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { ProviderHamburgerDrawer } from './ProviderHamburgerDrawer';
import { VitlojasLogo } from '../common/VitlojasLogo';
import api from '../../api/client';

interface ProviderHeaderProps {
  title?: string;
  subtitle?: string;
  navigation: any;
  showBack?: boolean;
  currentRoute?: string;
  onRefreshTrigger?: () => void;
  rightComponent?: React.ReactNode;
}

export const ProviderHeader: React.FC<ProviderHeaderProps> = ({
  title = 'Vitlojas Provider',
  subtitle,
  navigation,
  showBack = false,
  currentRoute,
  onRefreshTrigger,
  rightComponent,
}) => {
  const insets = useSafeAreaInsets();
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  // Status bar clearance + ~12px vertical spacing to shift header down cleanly
  const statusBarOffset = Platform.select({
    ios: Math.max(insets.top, 44),
    android: Math.max(insets.top, StatusBar.currentHeight || 24),
    default: insets.top || 16,
  });
  const headerPaddingTop = statusBarOffset + 12;

  useEffect(() => {
    fetchBadges();
    const interval = setInterval(fetchBadges, 12000); // 12s live poll
    return () => clearInterval(interval);
  }, []);

  const fetchBadges = async () => {
    try {
      const [pendingRes, notifRes] = await Promise.all([
        api.get('/provider/pending-count').catch(() => null),
        api.get('/notifications').catch(() => null),
      ]);
      if (pendingRes?.data?.success && pendingRes.data.count !== undefined) {
        setPendingCount(pendingRes.data.count);
      }
      if (notifRes?.data?.success && notifRes.data.unreadCount !== undefined) {
        setUnreadNotifCount(notifRes.data.unreadCount);
      }
    } catch (e) {
      // silent fallback
    }
  };

  return (
    <>
      <View style={[styles.headerContainer, { paddingTop: headerPaddingTop }]}>
        {/* Left Side: Back Button or Brand Logo */}
        <View style={styles.leftGroup}>
          {showBack ? (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => navigation.goBack()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="arrow-back" size={24} color={Colors.textMain} />
            </TouchableOpacity>
          ) : (
            <VitlojasLogo size="sm" variant="icon" theme="light" />
          )}

          <View style={styles.titleGroup}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Right Side: Custom Right Component + Notifications + ☰ Hamburger Button */}
        <View style={styles.rightGroup}>
          {rightComponent}

          {/* Provider Profile Menu Avatar Button */}
          <TouchableOpacity
            style={styles.notifBtn}
            onPress={() => navigation.navigate('ProviderProfileMenu')}
            activeOpacity={0.7}
            accessibilityLabel="Provider Profile Menu"
          >
            <Ionicons name="person-outline" size={21} color={Colors.primary} />
          </TouchableOpacity>

          {/* Notifications Bell */}
          <TouchableOpacity
            style={styles.notifBtn}
            onPress={() => navigation.navigate('Notifications')}
            activeOpacity={0.7}
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={22} color={Colors.textMain} />
            {unreadNotifCount > 0 && (
              <View style={styles.notifBadgeDot}>
                <Text style={styles.notifBadgeText}>
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* 3 Horizontal Lines (☰) Hamburger Button */}
          <TouchableOpacity
            style={styles.hamburgerBtn}
            onPress={() => setDrawerVisible(true)}
            activeOpacity={0.7}
            accessibilityLabel="Open Provider Menu"
          >
            <Ionicons name="menu" size={26} color={Colors.textMain} />

            {/* Live Pending Count Dot/Badge */}
            {pendingCount > 0 && (
              <View style={styles.hamburgerBadgeDot}>
                <Text style={styles.hamburgerBadgeText}>
                  {pendingCount > 9 ? '9+' : pendingCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Slide-in Hamburger Drawer */}
      <ProviderHamburgerDrawer
        visible={drawerVisible}
        onClose={() => {
          setDrawerVisible(false);
          fetchBadges();
          if (onRefreshTrigger) onRefreshTrigger();
        }}
        navigation={navigation}
        currentRoute={currentRoute}
        pendingCount={pendingCount}
      />
    </>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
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
    shadowRadius: 3,
    elevation: 3,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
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
  brandIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textMuted,
    marginTop: 1,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  notifBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  notifBadgeDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: Colors.primary,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: Colors.surface,
  },
  notifBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
  },
  hamburgerBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  hamburgerBadgeDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: Colors.danger,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: Colors.surface,
  },
  hamburgerBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
  },
});
