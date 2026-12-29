import React, { useState, useCallback } from 'react';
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
import { getProviderPhotoUrl } from '../../utils/photoUtils';

interface ProviderMenuRow {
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

export const ProviderProfileMenuScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout, refreshUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const [meta, setMeta] = useState({
    totalBookingsTillDate: 0,
    totalCompletedBookings: 0,
    totalEarningsTillDate: 0,
    totalPlatformChargesDeducted: 0,
    netEarnings: 0,
    platformDue: 0,
    upcomingCount: 0,
    registrationProgress: 0,
    regBreakdown: null as any,
    averageRating: 5.0,
    totalReviews: 0,
    maskedBankAccount: '',
    unreadNotifs: 0,
    pendingPolicyCount: 0,
    specialization: 'Healthcare Specialist',
    verificationStatus: user?.verificationStatus || 'PENDING_VERIFICATION',
    photo: user?.profile?.photo || user?.photo || null,
    fullName: user?.profile?.fullName || user?.fullName || 'Vitlojas Specialist',
  });

  const loadMeta = useCallback(async () => {
    try {
      const [meRes, regRes, analyticsRes, bookingsRes, revRes, notifRes, polRes] = await Promise.all([
        api.get('/providers/me').catch(() => null),
        api.get('/providers/registration-progress').catch(() => null),
        api.get('/bookings/provider/analytics').catch(() => null),
        api.get('/bookings/provider').catch(() => null),
        api.get('/reviews/my-reviews').catch(() => null),
        api.get('/notifications').catch(() => null),
        api.get('/policies/my').catch(() => null),
      ]);

      const bookings = bookingsRes?.data?.bookings || [];
      const upcomingCount = bookings.filter((b: any) => ['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'].includes(b.status)).length;
      const completedBookings = bookings.filter((b: any) => ['COMPLETED', 'PAID'].includes(b.status));

      const summary = analyticsRes?.data?.summary || {};
      const totalBookingsTillDate = summary.totalBookingsTillDate ?? summary.totalBookings ?? bookings.length;
      const totalCompletedBookings = summary.totalCompletedBookings ?? summary.completedBookingsCount ?? completedBookings.length;
      const totalEarningsTillDate = summary.totalEarningsTillDate ?? summary.totalGrossEarnings ?? 0;
      const totalPlatformChargesDeducted = summary.totalPlatformChargesDeducted ?? 0;
      const netEarnings =
        summary.netEarnings ??
        summary.totalEarnings ??
        Math.max(0, totalEarningsTillDate - totalPlatformChargesDeducted);

      const platformDue = summary.totalPlatformAmountDue ?? 0;
      const breakdown = regRes?.data?.breakdown || null;
      const regPct = breakdown?.progressPercentage ?? meRes?.data?.profile?.registrationProgress ?? 0;
      const maskedBank = breakdown?.sections?.bank?.maskedAccountNumber || '';
      const spec =
        meRes?.data?.profile?.category?.name ||
        meRes?.data?.profile?.qualification ||
        'Healthcare Specialist';
      const verStatus = meRes?.data?.user?.verificationStatus || user?.verificationStatus || 'PENDING_VERIFICATION';

      setMeta({
        totalBookingsTillDate,
        totalCompletedBookings,
        totalEarningsTillDate,
        totalPlatformChargesDeducted,
        netEarnings,
        platformDue,
        upcomingCount,
        registrationProgress: regPct,
        regBreakdown: breakdown,
        averageRating: revRes?.data?.averageRating ?? 5.0,
        totalReviews: revRes?.data?.totalReviews ?? 0,
        maskedBankAccount: maskedBank,
        unreadNotifs: notifRes?.data?.unreadCount ?? 0,
        pendingPolicyCount: polRes?.data?.summary?.pendingReacceptanceCount ?? 0,
        specialization: spec,
        verificationStatus: verStatus,
        photo: meRes?.data?.profile?.photo || user?.profile?.photo || user?.photo || null,
        fullName: meRes?.data?.profile?.fullName || user?.fullName || 'Vitlojas Specialist',
      });
    } catch (_) {}
  }, [user?.fullName, user?.photo, user?.profile?.photo, user?.verificationStatus]);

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
      'Vitlojas Partner Safety',
      '• Always verify the patient\'s 4-digit Start OTP upon arrival.\n• Follow clinical & patient safety protocols on every visit.\n• 24/7 Emergency SOS: Dial 112 or report an incident directly.',
      [
        { text: 'Call 112 SOS', style: 'destructive', onPress: () => Linking.openURL('tel:112') },
        { text: 'Report Incident', onPress: () => navigation.navigate('ReportIssue', { reportType: 'CUSTOMER_COMPLAINT' }) },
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

  const isVerified = meta.verificationStatus === 'VERIFIED';
  const phoneDisplay = user?.phone ? `+91 ${user.phone}` : user?.email || 'Registered Partner';
  const sections = meta.regBreakdown?.sections || {};
  const showContinueReg = Boolean(meta.regBreakdown && meta.registrationProgress < 100);

  const providerRows: ProviderMenuRow[] = [
    {
      id: 'provider-bookings-earnings',
      label: 'My Bookings & Earnings',
      subtitle: `${meta.totalCompletedBookings} Completed • Net ₹${Math.round(meta.netEarnings)} • Fee ₹${Math.round(meta.totalPlatformChargesDeducted)}`,
      icon: 'wallet-outline',
      iconColor: '#059669',
      iconBg: '#d1fae5',
      badge: `₹${Math.round(meta.netEarnings)}`,
      badgeColor: '#047857',
      badgeBg: '#d1fae5',
      onPress: () => navigation.navigate('ProviderEarnings'),
    },
    {
      id: 'provider-bookings',
      label: 'My Bookings Schedule',
      subtitle: `${meta.upcomingCount} Active • ${meta.totalBookingsTillDate} Lifetime Bookings`,
      icon: 'calendar-outline',
      iconColor: '#0d9488',
      iconBg: '#ccfbf1',
      badge: `${meta.totalBookingsTillDate}`,
      badgeColor: '#0f766e',
      badgeBg: '#ccfbf1',
      onPress: () => navigation.navigate('ProviderBookings'),
    },
    {
      id: 'provider-ratings',
      label: 'My Ratings & Reviews',
      subtitle: 'Patient feedback and specialist rating score',
      icon: 'star-outline',
      iconColor: '#d97706',
      iconBg: '#fef3c7',
      badge: `★ ${Number(meta.averageRating || 5).toFixed(1)} (${meta.totalReviews})`,
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      onPress: () => navigation.navigate('MyRatings'),
    },
    {
      id: 'provider-team',
      label: 'My Healthcare Team (Max 10)',
      subtitle: 'Manage verified team members with individual real photos',
      icon: 'people-outline',
      iconColor: '#0284c7',
      iconBg: '#e0f2fe',
      badge: 'Team',
      badgeColor: '#0369a1',
      badgeBg: '#e0f2fe',
      onPress: () => navigation.navigate('ProviderTeam'),
    },
    {
      id: 'provider-help',
      label: 'Help & Support',
      subtitle: 'Vitlojas AI Chatbot, previous chats, FAQs & helpline',
      icon: 'help-circle-outline',
      iconColor: '#2563eb',
      iconBg: '#dbeafe',
      badge: 'AI Chat',
      badgeColor: '#1d4ed8',
      badgeBg: '#dbeafe',
      onPress: () => navigation.navigate('HelpCenter'),
    },
    {
      id: 'provider-complaints',
      label: 'Complaints & Disputes',
      subtitle: 'Report patient issue, upload proof & track status',
      icon: 'warning-outline',
      iconColor: '#ea580c',
      iconBg: '#ffedd5',
      onPress: () => navigation.navigate('ReportIssue', { reportType: 'CUSTOMER_COMPLAINT' }),
    },
    {
      id: 'provider-safety',
      label: 'Safety',
      subtitle: 'Emergency 112, safety guidelines & incident reporting',
      icon: 'shield-checkmark-outline',
      iconColor: '#16a34a',
      iconBg: '#dcfce7',
      onPress: handleSafetyPress,
    },
    {
      id: 'provider-notifications',
      label: 'Notifications',
      subtitle: 'Booking requests, payment, verification & admin alerts',
      icon: 'notifications-outline',
      iconColor: '#7c3aed',
      iconBg: '#ede9fe',
      badge: meta.unreadNotifs > 0 ? `${meta.unreadNotifs} New` : undefined,
      badgeColor: '#6d28d9',
      badgeBg: '#ede9fe',
      onPress: () => navigation.navigate('Notifications'),
    },
    {
      id: 'provider-policies',
      label: 'Policies',
      subtitle: 'Booking acceptance, cancellations, commissions & partner rules',
      icon: 'shield-checkmark-outline',
      iconColor: '#0284c7',
      iconBg: '#e0f2fe',
      badge: meta.pendingPolicyCount > 0 ? 'Updated' : undefined,
      badgeColor: '#b45309',
      badgeBg: '#fef3c7',
      onPress: () => navigation.navigate('ProviderPolicies'),
    },
    {
      id: 'provider-settings',
      label: 'Settings',
      subtitle: 'Personal info, professional details, documents & registration',
      icon: 'settings-outline',
      iconColor: '#475569',
      iconBg: '#f1f5f9',
      onPress: () => navigation.navigate('ProviderSettings'),
    },
    {
      id: 'provider-documents',
      label: 'Documents & Verification',
      subtitle: 'Preview uploaded files, status & replace rejected docs',
      icon: 'document-text-outline',
      iconColor: '#4f46e5',
      iconBg: '#e0e7ff',
      badge: isVerified ? 'Verified' : 'Under Review',
      badgeColor: isVerified ? '#15803d' : '#b45309',
      badgeBg: isVerified ? '#dcfce7' : '#fef3c7',
      onPress: () => navigation.navigate('ProviderProfile'),
    },
    {
      id: 'provider-registration',
      label: 'Registration Progress',
      subtitle: 'Resume incomplete onboarding steps without losing data',
      icon: 'clipboard-outline',
      iconColor: '#0284c7',
      iconBg: '#e0f2fe',
      badge: `${meta.registrationProgress}%`,
      badgeColor: meta.registrationProgress >= 100 ? '#15803d' : '#c2410c',
      badgeBg: meta.registrationProgress >= 100 ? '#dcfce7' : '#ffedd5',
      onPress: () =>
        navigation.navigate('RegistrationCompletionDashboard', {
          step: meta.regBreakdown?.firstIncompleteStep || 1,
        }),
    },
    {
      id: 'provider-bank',
      label: 'Bank Details',
      subtitle: meta.maskedBankAccount
        ? `Account ${meta.maskedBankAccount} (Encrypted)`
        : 'Add or review your encrypted payout account',
      icon: 'business-outline',
      iconColor: '#0f766e',
      iconBg: '#ccfbf1',
      badge: meta.maskedBankAccount || 'Add',
      badgeColor: meta.maskedBankAccount ? '#0f766e' : '#c2410c',
      badgeBg: meta.maskedBankAccount ? '#ccfbf1' : '#ffedd5',
      onPress: () => navigation.navigate('RegistrationCompletionDashboard', { step: 4 }),
    },
    {
      id: 'provider-book-service',
      label: 'Book Healthcare Services',
      subtitle: 'Book Physiotherapy, OT, Elder Care or Laboratory Test personally',
      icon: 'heart-outline',
      iconColor: '#e11d48',
      iconBg: '#ffe4e6',
      badge: 'Personal',
      badgeColor: '#be123c',
      badgeBg: '#ffe4e6',
      onPress: () => navigation.navigate('BookService'),
    },
  ];

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={22} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.screenTitle}>Provider Menu</Text>
        </View>
        <View style={styles.partnerPill}>
          <Text style={styles.partnerPillText}>VITLOJAS PARTNER</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
      >
        {/* 1. Large Clickable Provider Profile Header */}
        <TouchableOpacity
          style={styles.profileHeaderCard}
          onPress={() => navigation.navigate('ProviderProfile')}
          activeOpacity={0.75}
        >
          <View style={styles.avatarCircle}>
            {getProviderPhotoUrl(meta.photo) ? (
              <Image source={{ uri: getProviderPhotoUrl(meta.photo)! }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarInitial}>{meta.fullName.charAt(0).toUpperCase()}</Text>
            )}
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={styles.profileName} numberOfLines={1}>{meta.fullName}</Text>
            <Text style={styles.profilePhone}>{phoneDisplay}</Text>
            <Text style={styles.profileIdText}>
              Vitlojas ID: {user?.carePulseId || 'VT-PROVIDER'} • {meta.specialization}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
              <View style={[styles.verPill, { backgroundColor: isVerified ? '#dcfce7' : '#fef3c7' }]}>
                <Text style={[styles.verPillText, { color: isVerified ? '#15803d' : '#b45309' }]}>
                  {isVerified ? '✓ Verified Specialist' : '⏳ Pending Verification'}
                </Text>
              </View>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
        </TouchableOpacity>

        {/* 2. Lifetime Bookings & Net Earnings Summary Card */}
        <TouchableOpacity
          style={styles.lifetimeCard}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('ProviderEarnings')}
        >
          <View style={styles.lifetimeTop}>
            <Text style={styles.lifetimeHeading}>LIFETIME BOOKINGS &amp; EARNINGS</Text>
            <Text style={styles.lifetimeLink}>Details →</Text>
          </View>
          <View style={styles.metricsStrip}>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>BOOKINGS</Text>
              <Text style={[styles.metricVal, { color: '#0f172a' }]}>{meta.totalBookingsTillDate}</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>COMPLETED</Text>
              <Text style={[styles.metricVal, { color: '#15803d' }]}>{meta.totalCompletedBookings}</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>NET EARNINGS</Text>
              <Text style={[styles.metricVal, { color: '#059669' }]}>₹{Math.round(meta.netEarnings)}</Text>
            </View>
          </View>
          <View style={styles.lifetimeFooter}>
            <Text style={styles.lifetimeSub}>Gross: ₹{Math.round(meta.totalEarningsTillDate)}</Text>
            <Text style={styles.lifetimeSub}>Platform Fee: ₹{Math.round(meta.totalPlatformChargesDeducted)}</Text>
          </View>
        </TouchableOpacity>

        {/* CONTINUE YOUR REGISTRATION (shown if incomplete) */}
        {showContinueReg && (
          <View style={styles.continueRegCard}>
            <View style={styles.continueRegTop}>
              <Text style={styles.continueRegTitle}>
                CONTINUE YOUR REGISTRATION ({meta.registrationProgress}%)
              </Text>
              <TouchableOpacity
                style={styles.continueRegBtn}
                onPress={() =>
                  navigation.navigate('RegistrationCompletionDashboard', {
                    step: meta.regBreakdown?.firstIncompleteStep || 1,
                  })
                }
              >
                <Text style={styles.continueRegBtnText}>Continue →</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.stepPillWrap}>
              {[
                { label: 'Personal', done: Boolean(sections.personal?.completed) },
                { label: 'Professional', done: Boolean(sections.professional?.completed) },
                { label: 'Documents', done: Boolean(sections.documents?.completed) },
                { label: 'Bank', done: Boolean(sections.bank?.completed) },
                { label: 'Submission', done: meta.registrationProgress >= 100 },
              ].map((st) => (
                <View
                  key={st.label}
                  style={[styles.stepPill, { backgroundColor: st.done ? '#dcfce7' : '#ffedd5' }]}
                >
                  <Text style={[styles.stepPillText, { color: st.done ? '#15803d' : '#c2410c' }]}>
                    {st.done ? '✓ ' : '• '}
                    {st.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Full-Width Provider Menu List */}
        <View style={styles.menuListContainer}>
          {providerRows.map((row) => (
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

          {/* Red Logout Row */}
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
              <Text style={styles.rowSub}>Sign out of your Partner account</Text>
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
  container: { flex: 1, backgroundColor: '#ffffff' },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 38,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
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
  screenTitle: { fontSize: 19, fontWeight: '900', color: '#0f172a', letterSpacing: -0.3 },
  partnerPill: { backgroundColor: '#0f172a', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  partnerPillText: { color: '#eff76e', fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  scrollContent: { paddingBottom: 40 },
  profileHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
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
  avatarImage: { width: 60, height: 60 },
  avatarInitial: { fontSize: 24, fontWeight: '900', color: '#0284c7' },
  profileName: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  profilePhone: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 2 },
  profileIdText: { fontSize: 11, fontWeight: '700', color: '#0284c7', marginTop: 2 },
  verPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  verPillText: { fontSize: 10, fontWeight: '800' },
  lifetimeCard: {
    marginHorizontal: 14,
    marginTop: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 12,
  },
  lifetimeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  lifetimeHeading: { fontSize: 10, fontWeight: '900', color: '#0f172a', letterSpacing: 0.4 },
  lifetimeLink: { fontSize: 11, fontWeight: '800', color: '#0284c7' },
  metricsStrip: { flexDirection: 'row', gap: 8 },
  metricBox: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  metricLabel: { fontSize: 9, fontWeight: '800', color: '#64748b' },
  metricVal: { fontSize: 15, fontWeight: '900', marginTop: 2 },
  lifetimeFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  lifetimeSub: { fontSize: 11, fontWeight: '700', color: '#475569' },
  continueRegCard: {
    marginHorizontal: 14,
    marginTop: 10,
    backgroundColor: '#fffaf5',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    borderRadius: 14,
    padding: 12,
  },
  continueRegTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  continueRegTitle: { fontSize: 11, fontWeight: '900', color: '#c2410c', flex: 1 },
  continueRegBtn: { backgroundColor: '#ea580c', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  continueRegBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '800' },
  stepPillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stepPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  stepPillText: { fontSize: 10, fontWeight: '800' },
  menuListContainer: { marginTop: 10, backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    backgroundColor: '#ffffff',
  },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  rowSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  badgePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  footerBrand: { alignItems: 'center', marginTop: 22, paddingBottom: 10 },
  footerTitle: { fontSize: 13, fontWeight: '900', letterSpacing: 1.5, color: '#0f172a' },
  footerTagline: { fontSize: 11, fontWeight: '600', color: '#0284c7', marginTop: 2 },
});
