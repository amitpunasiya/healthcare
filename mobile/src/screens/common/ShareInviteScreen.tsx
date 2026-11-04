import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';

interface InvitedFriend {
  id: string;
  name: string;
  role: string;
  joinedAt: string;
}

interface InviteInfo {
  referralCode: string;
  inviteLink: string;
  androidAppLink: string;
  iosAppLink: string | null;
  shareTitle: string;
  shareMessage: string;
  totalInvited: number;
  recentInvited: InvitedFriend[];
}

export const ShareInviteScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inviteData, setInviteData] = useState<InviteInfo | null>(null);

  useEffect(() => {
    fetchInviteInfo();
  }, []);

  const fetchInviteInfo = async () => {
    try {
      setLoading(true);
      const res = await api.get('/invites/my-info');
      if (res.data?.success && res.data.data) {
        setInviteData(res.data.data);
      }
    } catch (e) {
      console.log('Failed to fetch invite info:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleNativeShare = async () => {
    if (!inviteData) return;

    try {
      // Log share trigger asynchronously
      api.post('/invites/track-share', { channel: 'NATIVE_SHARE' }).catch(() => {});

      const result = await Share.share(
        {
          title: inviteData.shareTitle || 'Join Vitlojas Healthcare',
          message: inviteData.shareMessage,
          url: Platform.OS === 'ios' ? inviteData.inviteLink : undefined,
        },
        {
          dialogTitle: 'Invite friends & family to Vitlojas',
          subject: 'Vitlojas - Home Healthcare Services',
        }
      );

      if (result.action === Share.sharedAction) {
        // Shared successfully
      }
    } catch (error: any) {
      Alert.alert('Share Error', error.message || 'Unable to open share sheet.');
    }
  };

  const handleShareCodeOnly = async () => {
    if (!inviteData?.referralCode) return;
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 3000);

    try {
      await Share.share({
        message: `My Vitlojas Invite Code: ${inviteData.referralCode}`,
        title: 'Vitlojas Referral Code',
      });
    } catch {
      // ignore
    }
  };

  const handleDirectWhatsApp = () => {
    if (!inviteData) return;
    const text = encodeURIComponent(inviteData.shareMessage);
    const url = `whatsapp://send?text=${text}`;
    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) {
          return Linking.openURL(url);
        } else {
          handleNativeShare();
        }
      })
      .catch(() => handleNativeShare());
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textMain} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Share & Invite</Text>
          <Text style={styles.headerSubtitle}>Invite Friends & Family to Vitlojas</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading your unique invite link...</Text>
        </View>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          {/* Hero Banner Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroBadgeCircle}>
              <Ionicons name="gift" size={38} color="#ffffff" />
            </View>
            <Text style={styles.heroTitle}>Invite your friends to Vitlojas</Text>
            <Text style={styles.heroDesc}>
              Vitlojas par trusted healthcare professionals ke saath home healthcare services book karein. App download karein aur easily service book karein.
            </Text>

            {/* Referral Code Box */}
            <View style={styles.codeContainer}>
              <Text style={styles.codeLabel}>YOUR UNIQUE INVITE CODE</Text>
              <View style={styles.codeRow}>
                <Text style={styles.codeText}>{inviteData?.referralCode || 'CAREPULSE'}</Text>
                <TouchableOpacity
                  style={[styles.copyCodeBtn, copiedCode && styles.copyCodeBtnSuccess]}
                  onPress={handleShareCodeOnly}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={copiedCode ? 'checkmark-circle' : 'copy-outline'}
                    size={16}
                    color="#ffffff"
                  />
                  <Text style={styles.copyCodeText}>
                    {copiedCode ? 'Copied' : 'Share Code'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Primary Native Share Button */}
            <TouchableOpacity
              style={styles.sharePrimaryBtn}
              activeOpacity={0.85}
              onPress={handleNativeShare}
            >
              <Ionicons name="share-social" size={20} color="#ffffff" />
              <Text style={styles.sharePrimaryBtnText}>📤 Share Vitlojas</Text>
            </TouchableOpacity>

            {/* Quick WhatsApp Share Button */}
            <TouchableOpacity
              style={styles.whatsAppBtn}
              activeOpacity={0.85}
              onPress={handleDirectWhatsApp}
            >
              <Ionicons name="logo-whatsapp" size={18} color="#15803d" />
              <Text style={styles.whatsAppBtnText}>Share via WhatsApp</Text>
            </TouchableOpacity>
          </View>

          {/* Invite Metrics Section */}
          <View style={styles.statsCard}>
            <View style={styles.statsHeader}>
              <View style={styles.statsIconCircle}>
                <Ionicons name="people" size={20} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.statsTitle}>People Invited</Text>
                <Text style={styles.statsSubtitle}>Friends who joined through your invite</Text>
              </View>
              <View style={styles.statsNumberBadge}>
                <Text style={styles.statsNumberText}>
                  {inviteData?.totalInvited ?? 0}
                </Text>
              </View>
            </View>

            {/* List of joined friends if any */}
            {inviteData && inviteData.recentInvited && inviteData.recentInvited.length > 0 ? (
              <View style={styles.friendsList}>
                <Text style={styles.friendsListHeading}>Recently Joined</Text>
                {inviteData.recentInvited.map((friend) => (
                  <View key={friend.id} style={styles.friendRow}>
                    <View style={styles.friendAvatar}>
                      <Text style={styles.friendAvatarText}>
                        {friend.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.friendName}>{friend.name}</Text>
                      <Text style={styles.friendMeta}>
                        Joined on {new Date(friend.joinedAt).toLocaleDateString()}
                      </Text>
                    </View>
                    <View style={styles.friendRoleBadge}>
                      <Text style={styles.friendRoleBadgeText}>{friend.role}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.noInvitesYetBox}>
                <Ionicons name="sparkles-outline" size={24} color={Colors.textLight} />
                <Text style={styles.noInvitesYetText}>
                  No friends have joined yet. Share your link to get your first invite!
                </Text>
              </View>
            )}
          </View>

          {/* How It Works Card */}
          <View style={styles.howItWorksCard}>
            <Text style={styles.howItWorksTitle}>How It Works</Text>

            <View style={styles.stepRow}>
              <View style={styles.stepNumberCircle}>
                <Text style={styles.stepNumberText}>1</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>Share Your Link</Text>
                <Text style={styles.stepDesc}>
                  Send your personalized Vitlojas invite link via WhatsApp, SMS, or Social Apps.
                </Text>
              </View>
            </View>

            <View style={styles.stepRow}>
              <View style={styles.stepNumberCircle}>
                <Text style={styles.stepNumberText}>2</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>Friends Install Vitlojas</Text>
                <Text style={styles.stepDesc}>
                  They install the app and enter your referral code during quick registration.
                </Text>
              </View>
            </View>

            <View style={[styles.stepRow, { borderBottomWidth: 0 }]}>
              <View style={styles.stepNumberCircle}>
                <Text style={styles.stepNumberText}>3</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>Book Home Healthcare</Text>
                <Text style={styles.stepDesc}>
                  They receive verified, doorstep physiotherapy, occupational therapy, or elder care sessions.
                </Text>
              </View>
            </View>
          </View>

          {/* App Download Link Information Card */}
          <View style={styles.appLinkInfoCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="logo-android" size={18} color="#16a34a" />
              <Text style={styles.appLinkInfoTitle}>Official App Link</Text>
            </View>
            <Text style={styles.appLinkInfoUrl} numberOfLines={2}>
              {inviteData?.androidAppLink}
            </Text>
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 54,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    padding: 6,
    marginRight: 6,
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
  },
  headerSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
    elevation: 2,
  },
  heroBadgeCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 4,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textMain,
    textAlign: 'center',
    marginBottom: 8,
  },
  heroDesc: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  codeContainer: {
    width: '100%',
    backgroundColor: '#f0f9ff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#bae6fd',
    alignItems: 'center',
    marginBottom: 18,
  },
  codeLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 1,
    marginBottom: 6,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 6,
  },
  codeText: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textMain,
    letterSpacing: 2,
  },
  copyCodeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  copyCodeBtnSuccess: {
    backgroundColor: '#16a34a',
  },
  copyCodeText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  sharePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 10,
    shadowColor: Colors.primary,
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 3,
  },
  sharePrimaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  whatsAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingVertical: 12,
    borderRadius: 14,
  },
  whatsAppBtnText: {
    color: '#15803d',
    fontSize: 14,
    fontWeight: '700',
  },
  statsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statsIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  statsSubtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  statsNumberBadge: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  statsNumberText: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.primary,
  },
  friendsList: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 12,
    gap: 10,
  },
  friendsListHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 12,
  },
  friendAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendAvatarText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
  friendName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  friendMeta: {
    fontSize: 11,
    color: Colors.textLight,
  },
  friendRoleBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  friendRoleBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  noInvitesYetBox: {
    alignItems: 'center',
    paddingVertical: 18,
    gap: 8,
  },
  noInvitesYetText: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 17,
  },
  howItWorksCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  howItWorksTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 16,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingBottom: 14,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  stepNumberCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#eff6ff',
    borderWidth: 1.5,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  stepDesc: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 17,
    marginTop: 2,
  },
  appLinkInfoCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  appLinkInfoTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textMain,
  },
  appLinkInfoUrl: {
    fontSize: 11,
    color: Colors.textMuted,
    lineHeight: 16,
  },
});
