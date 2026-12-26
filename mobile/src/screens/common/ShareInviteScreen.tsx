import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
  Linking,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Badge, Button, SkeletonCard, useToast } from '../../components/ui';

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
  const insets = useSafeAreaInsets();
  const toast = useToast();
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
      api.post('/invites/track-share', { channel: 'NATIVE_SHARE' }).catch(() => {});

      await Share.share(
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
    } catch (error: any) {
      toast.error(error.message || 'Unable to open share sheet.');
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
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) },
        ]}
      >
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Share & Invite</Text>
          <Text style={styles.headerSubtitle}>Invite friends & family to Vitlojas</Text>
        </View>
      </View>

      {loading ? (
        <View style={{ padding: Spacing[4], gap: Spacing[3] }}>
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
          ]}
        >
          <View style={styles.heroCard}>
            <View style={styles.heroBadgeCircle}>
              <Ionicons name="gift" size={34} color={Palette.textInverse} />
            </View>
            <Text style={styles.heroTitle}>Invite friends to Vitlojas</Text>
            <Text style={styles.heroDesc}>
              Share your invite link so friends and family can download Vitlojas and book doorstep healthcare services.
            </Text>

            <View style={styles.codeContainer}>
              <Text style={styles.codeLabel}>YOUR UNIQUE INVITE CODE</Text>
              <View style={styles.codeRow}>
                <Text style={styles.codeText}>{inviteData?.referralCode || 'VITLOJAS'}</Text>
                <Button
                  title={copiedCode ? 'Copied' : 'Share Code'}
                  variant={copiedCode ? 'secondary' : 'primary'}
                  size="sm"
                  leftIcon={
                    <Ionicons
                      name={copiedCode ? 'checkmark-circle' : 'copy-outline'}
                      size={16}
                      color={copiedCode ? Palette.successText : Palette.textInverse}
                    />
                  }
                  onPress={handleShareCodeOnly}
                />
              </View>
            </View>

            <View style={{ width: '100%', gap: Spacing[2] }}>
              <Button
                title="Share Vitlojas Invite"
                variant="primary"
                size="lg"
                leftIcon={<Ionicons name="share-social" size={18} color={Palette.textInverse} />}
                onPress={handleNativeShare}
                fullWidth
              />
              <Button
                title="Share via WhatsApp"
                variant="secondary"
                size="md"
                leftIcon={<Ionicons name="logo-whatsapp" size={18} color={Palette.successText} />}
                onPress={handleDirectWhatsApp}
                fullWidth
              />
            </View>
          </View>

          <View style={styles.statsCard}>
            <View style={styles.statsHeader}>
              <View style={styles.statsIconCircle}>
                <Ionicons name="people" size={20} color={Palette.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.statsTitle}>People Invited</Text>
                <Text style={styles.statsSubtitle}>Friends who joined through your invite</Text>
              </View>
              <View style={styles.statsNumberBadge}>
                <Text style={styles.statsNumberText}>{inviteData?.totalInvited ?? 0}</Text>
              </View>
            </View>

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
                    <Badge label={friend.role} variant="neutral" />
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.noInvitesYetBox}>
                <Ionicons name="people-outline" size={24} color={Palette.textSubtle} />
                <Text style={styles.noInvitesYetText}>
                  No friends have joined yet. Share your link to send your first invite.
                </Text>
              </View>
            )}
          </View>

          <View style={styles.howItWorksCard}>
            <Text style={styles.howItWorksTitle}>How It Works</Text>

            <View style={styles.stepRow}>
              <View style={styles.stepNumberCircle}>
                <Text style={styles.stepNumberText}>1</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>Share Your Link</Text>
                <Text style={styles.stepDesc}>
                  Send your Vitlojas invite link via WhatsApp, SMS, or messaging apps.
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
                  They install the app and enter your referral code during registration.
                </Text>
              </View>
            </View>

            <View style={[styles.stepRow, { borderBottomWidth: 0, marginBottom: 0, paddingBottom: 0 }]}>
              <View style={styles.stepNumberCircle}>
                <Text style={styles.stepNumberText}>3</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>Book Home Healthcare</Text>
                <Text style={styles.stepDesc}>
                  They book verified doorstep physiotherapy, occupational therapy, or elder care sessions.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.appLinkInfoCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2] }}>
              <Ionicons name="logo-android" size={18} color={Palette.successText} />
              <Text style={styles.appLinkInfoTitle}>Official App Link</Text>
            </View>
            <Text style={styles.appLinkInfoUrl} numberOfLines={2}>
              {inviteData?.androidAppLink}
            </Text>
          </View>
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing[4],
    paddingBottom: Spacing[3],
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  backBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing[3],
  },
  headerTitleWrap: {
    flex: 1,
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
    color: Palette.textMuted,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing[4],
    gap: Spacing[4],
  },
  heroCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.lg,
    padding: Spacing[4],
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Palette.border,
  },
  heroBadgeCircle: {
    width: 68,
    height: 68,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing[3],
  },
  heroTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Palette.text,
    textAlign: 'center',
    marginBottom: Spacing[2],
  },
  heroDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing[4],
  },
  codeContainer: {
    width: '100%',
    backgroundColor: Palette.infoBg,
    borderRadius: Radius.md,
    padding: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.infoBorder,
    alignItems: 'center',
    marginBottom: Spacing[4],
  },
  codeLabel: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
    letterSpacing: 1,
    marginBottom: Spacing[2],
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: Spacing[2],
  },
  codeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.lg,
    fontWeight: '800',
    color: Palette.text,
    letterSpacing: 2,
  },
  statsCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  statsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
  },
  statsIconCircle: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Palette.infoBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  statsSubtitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  statsNumberBadge: {
    backgroundColor: Palette.infoBg,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
  },
  statsNumberText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.primary,
  },
  friendsList: {
    marginTop: Spacing[4],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingTop: Spacing[3],
    gap: Spacing[2],
  },
  friendsListHeading: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    backgroundColor: Palette.surfaceSubtle,
    padding: Spacing[3],
    borderRadius: Radius.sm,
  },
  friendAvatar: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendAvatarText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontWeight: '800',
    fontSize: FontSize.sm,
  },
  friendName: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  friendMeta: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSubtle,
  },
  noInvitesYetBox: {
    alignItems: 'center',
    paddingVertical: Spacing[4],
    gap: Spacing[2],
  },
  noInvitesYetText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  howItWorksCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  howItWorksTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[4],
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing[3],
    paddingBottom: Spacing[3],
    marginBottom: Spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  stepNumberCircle: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    backgroundColor: Palette.infoBg,
    borderWidth: 1.5,
    borderColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: Palette.primary,
  },
  stepTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  stepDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    lineHeight: 18,
    marginTop: 2,
  },
  appLinkInfoCard: {
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.md,
    padding: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.border,
    gap: Spacing[1],
  },
  appLinkInfoTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.text,
  },
  appLinkInfoUrl: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    lineHeight: 18,
  },
});
