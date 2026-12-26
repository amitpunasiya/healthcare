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
import { FontFamily, FontSize, Palette, Radius, Shadow, Spacing, TouchTarget } from '../../theme/tokens';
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

  const statusBarOffset = Platform.select({
    ios: Math.max(insets.top, 44),
    android: Math.max(insets.top, StatusBar.currentHeight || 24),
    default: insets.top || Spacing[4],
  });
  const headerPaddingTop = statusBarOffset + Spacing[2];

  useEffect(() => {
    fetchBadges();
    const interval = setInterval(fetchBadges, 12000);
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
    } catch {
      // silent fallback
    }
  };

  return (
    <>
      <View style={[styles.headerContainer, { paddingTop: headerPaddingTop }]}>
        <View style={styles.leftGroup}>
          {showBack ? (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="arrow-back" size={22} color={Palette.text} />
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

        <View style={styles.rightGroup}>
          {rightComponent}

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => navigation.navigate('ProviderProfileMenu')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Provider Profile Menu"
          >
            <Ionicons name="person-outline" size={20} color={Palette.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => navigation.navigate('Notifications')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={20} color={Palette.text} />
            {unreadNotifCount > 0 ? (
              <View style={styles.notifBadgeDot}>
                <Text style={styles.badgeText}>{unreadNotifCount > 9 ? '9+' : unreadNotifCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setDrawerVisible(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Open Provider Menu"
          >
            <Ionicons name="menu-outline" size={24} color={Palette.text} />
            {pendingCount > 0 ? (
              <View style={styles.hamburgerBadgeDot}>
                <Text style={styles.badgeText}>{pendingCount > 9 ? '9+' : pendingCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>
      </View>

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
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
    ...Shadow.xs,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: Spacing[3],
    minWidth: 0,
  },
  backBtn: {
    width: TouchTarget.minWidth,
    height: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleGroup: {
    flex: 1,
    minWidth: 0,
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
    fontWeight: '500',
    color: Palette.textMuted,
    marginTop: 1,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  iconBtn: {
    width: TouchTarget.minWidth,
    height: TouchTarget.minHeight,
    borderRadius: Radius.md,
    backgroundColor: Palette.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: Palette.border,
  },
  notifBadgeDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: Palette.primary,
    minWidth: 18,
    height: 18,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing[1],
    borderWidth: 1.5,
    borderColor: Palette.surface,
  },
  hamburgerBadgeDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: Palette.danger,
    minWidth: 18,
    height: 18,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing[1],
    borderWidth: 1.5,
    borderColor: Palette.surface,
  },
  badgeText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: 10,
    fontWeight: '700',
  },
});
