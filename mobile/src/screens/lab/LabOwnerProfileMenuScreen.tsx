import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import api from '../../api/client';

export const LabOwnerProfileMenuScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [meta, setMeta] = useState({
    labName: user?.fullName || 'Vitlojas Diagnostic Centre',
    activeStaff: 0,
    netEarnings: 0,
    averageRating: 5.0,
    totalReviews: 0,
    unreadNotifs: 0,
  });

  const loadMeta = useCallback(async () => {
    try {
      const [pRes, eRes, fRes, rRes, nRes] = await Promise.all([
        api.get('/owner/profile').catch(() => null),
        api.get('/owner/employees').catch(() => null),
        api.get('/owner/financials').catch(() => null),
        api.get('/reviews/my-reviews').catch(() => null),
        api.get('/notifications').catch(() => null),
      ]);
      const emps = eRes?.data?.employees || [];
      setMeta({
        labName: pRes?.data?.lab?.labName || user?.fullName || 'Vitlojas Diagnostic Centre',
        activeStaff: emps.filter((e: any) => e.isActive).length,
        netEarnings: fRes?.data?.summary?.netEarnings ?? fRes?.data?.netEarnings ?? 0,
        averageRating: rRes?.data?.averageRating ?? 5.0,
        totalReviews: rRes?.data?.totalReviews ?? 0,
        unreadNotifs: nRes?.data?.unreadCount ?? 0,
      });
    } finally {
      setRefreshing(false);
    }
  }, [user?.fullName]);

  useFocusEffect(
    useCallback(() => {
      loadMeta();
    }, [loadMeta])
  );

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => await logout() },
    ]);
  };

  // All 12 Lab Owner Profile Menu Items (zero Physiotherapy/Elder Care clutter)
  const items: Array<{
    id: string;
    label: string;
    subtitle: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconColor: string;
    iconBg: string;
    badge?: string;
    onPress: () => void;
  }> = [
    {
      id: 'lab-profile',
      label: 'My Lab Profile',
      subtitle: 'Personal info, owner photo, business info & registration',
      icon: 'business-outline',
      iconColor: '#0284c7',
      iconBg: '#e0f2fe',
      onPress: () => navigation.navigate('LabOwnerProfile', { initialTab: 'personal' }),
    },
    {
      id: 'lab-verification',
      label: 'Lab Details & Verification',
      subtitle: 'Aadhaar, PAN, Lab Cert, License, DMLT & compliance docs',
      icon: 'document-text-outline',
      iconColor: '#4f46e5',
      iconBg: '#e0e7ff',
      badge: user?.verificationStatus === 'VERIFIED' ? 'Verified' : 'Review',
      onPress: () => navigation.navigate('LabOwnerProfile', { initialTab: 'documents' }),
    },
    {
      id: 'lab-ratings',
      label: 'My Ratings & Reviews',
      subtitle: 'Patient feedback for pathology & home collection',
      icon: 'star-outline',
      iconColor: '#d97706',
      iconBg: '#fef3c7',
      badge: `★ ${Number(meta.averageRating || 5).toFixed(1)} (${meta.totalReviews})`,
      onPress: () => navigation.navigate('MyRatings'),
    },
    {
      id: 'lab-help',
      label: 'Help & Support',
      subtitle: 'Vitlojas AI Support Chatbot, chat history & helpline',
      icon: 'help-circle-outline',
      iconColor: '#2563eb',
      iconBg: '#dbeafe',
      badge: 'AI Chat',
      onPress: () => navigation.navigate('HelpCenter'),
    },
    {
      id: 'lab-policies',
      label: 'Policies',
      subtitle: 'Diagnostic centre terms, phlebotomist guidelines & reports',
      icon: 'shield-checkmark-outline',
      iconColor: '#059669',
      iconBg: '#d1fae5',
      badge: '17 Policies',
      onPress: () => navigation.navigate('LabOwnerPolicies'),
    },
    {
      id: 'lab-financials',
      label: 'Centre Financials',
      subtitle: 'Bookings, revenue, platform charges, weekly & monthly earnings',
      icon: 'wallet-outline',
      iconColor: '#059669',
      iconBg: '#d1fae5',
      badge: `₹${Math.round(meta.netEarnings)}`,
      onPress: () => navigation.navigate('LabOwnerProfile', { initialTab: 'financials' }),
    },
    {
      id: 'lab-fleet',
      label: 'Phlebotomist Fleet',
      subtitle: 'Manage up to 10 verified phlebotomists with real photos',
      icon: 'people-outline',
      iconColor: '#0d9488',
      iconBg: '#ccfbf1',
      badge: `${meta.activeStaff}/10`,
      onPress: () => navigation.navigate('LabOwnerProfile', { initialTab: 'fleet' }),
    },
    {
      id: 'lab-address',
      label: 'Registered Business Address & GPS',
      subtitle: 'Permanent centre address & GPS coordinates',
      icon: 'location-outline',
      iconColor: '#0284c7',
      iconBg: '#e0f2fe',
      onPress: () => navigation.navigate('LabOwnerProfile', { initialTab: 'business' }),
    },
    {
      id: 'lab-notifications',
      label: 'Notifications',
      subtitle: 'Sample collection orders & admin updates',
      icon: 'notifications-outline',
      iconColor: '#7c3aed',
      iconBg: '#ede9fe',
      badge: meta.unreadNotifs > 0 ? `${meta.unreadNotifs} New` : undefined,
      onPress: () => navigation.navigate('Notifications'),
    },
    {
      id: 'lab-complaints',
      label: 'Complaints',
      subtitle: 'Report disputes & track support tickets',
      icon: 'warning-outline',
      iconColor: '#ea580c',
      iconBg: '#ffedd5',
      onPress: () => navigation.navigate('ReportIssue', { reportType: 'CUSTOMER_COMPLAINT' }),
    },
    {
      id: 'lab-settings',
      label: 'Settings',
      subtitle: 'Account security & notification preferences',
      icon: 'settings-outline',
      iconColor: '#475569',
      iconBg: '#f1f5f9',
      onPress: () => navigation.navigate('ProviderSettings'),
    },
    {
      id: 'lab-book-service',
      label: 'Book Healthcare Services',
      subtitle: 'Book Physiotherapy, OT, Elder Care or Laboratory Test personally',
      icon: 'heart-outline',
      iconColor: '#e11d48',
      iconBg: '#ffe4e6',
      badge: 'Personal',
      onPress: () => navigation.navigate('BookService'),
    },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.topHeader}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Lab Owner Menu</Text>
        <View style={styles.labPill}>
          <Text style={styles.labPillText}>LAB OWNER</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadMeta();
            }}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Profile Header */}
        <TouchableOpacity
          style={styles.profileHeader}
          onPress={() => navigation.navigate('LabOwnerHome', { section: 'profile' })}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{meta.labName.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={styles.name} numberOfLines={1}>{meta.labName}</Text>
            <Text style={styles.phone}>{user?.phone ? `+91 ${user.phone}` : user?.email}</Text>
            <Text style={styles.idText}>Vitlojas Lab ID: {user?.carePulseId || 'VT-LAB'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
        </TouchableOpacity>

        {/* Menu Rows */}
        {items.map((row) => (
          <TouchableOpacity key={row.id} style={styles.row} onPress={row.onPress} activeOpacity={0.7}>
            <View style={[styles.iconBox, { backgroundColor: row.iconBg }]}>
              <Ionicons name={row.icon} size={20} color={row.iconColor} />
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={styles.rowLabel}>{row.label}</Text>
              <Text style={styles.rowSub} numberOfLines={1}>{row.subtitle}</Text>
            </View>
            {row.badge ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{row.badge}</Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={18} color="#94a3b8" style={{ marginLeft: 6 }} />
          </TouchableOpacity>
        ))}

        {/* Logout Row */}
        <TouchableOpacity style={[styles.row, { borderBottomWidth: 0 }]} onPress={handleLogout}>
          <View style={[styles.iconBox, { backgroundColor: '#fef2f2' }]}>
            <Ionicons name="log-out-outline" size={20} color="#dc2626" />
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={[styles.rowLabel, { color: '#dc2626' }]}>Logout</Text>
            <Text style={styles.rowSub}>Sign out of your Lab Owner account</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#fca5a5" />
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>VITLOJAS</Text>
          <Text style={styles.footerSub}>Your Health, Our Care.</Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  screenTitle: { fontSize: 18, fontWeight: '900', color: '#0f172a', flex: 1, marginLeft: 10 },
  labPill: { backgroundColor: '#0f172a', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  labPillText: { color: '#eff76e', fontSize: 9, fontWeight: '900' },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 6,
    borderBottomColor: '#f8fafc',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#bae6fd',
  },
  avatarText: { fontSize: 22, fontWeight: '900', color: '#0284c7' },
  name: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  phone: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 2 },
  idText: { fontSize: 11, fontWeight: '700', color: '#0284c7', marginTop: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  rowSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  badge: { backgroundColor: '#e0f2fe', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#0369a1' },
  footer: { alignItems: 'center', marginTop: 22 },
  footerTitle: { fontSize: 13, fontWeight: '900', letterSpacing: 1.5, color: '#0f172a' },
  footerSub: { fontSize: 11, fontWeight: '600', color: '#0284c7', marginTop: 2 },
});
