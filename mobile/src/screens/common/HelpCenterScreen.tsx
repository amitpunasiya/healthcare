import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Linking,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { Button, EmptyState, Modal, SkeletonCard, useToast } from '../../components/ui';

interface FAQItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

interface ChatSessionPreview {
  _id: string;
  title: string;
  lastMessageAt?: string;
  messageCount?: number;
}

const CUSTOMER_FAQ_DATA: FAQItem[] = [
  {
    id: 'pay-1',
    category: 'Payment Help',
    question: 'When do I need to pay for the service?',
    answer:
      'Vitlojas follows a strict policy: payment is requested ONLY after the provider successfully completes the home visit. You can pay via UPI, Card, Net Banking or Cash on Delivery.',
  },
  {
    id: 'pay-2',
    category: 'Payment Help',
    question: 'What if a provider demands extra money in cash?',
    answer:
      'Providers are strictly forbidden from charging extra amounts beyond the final app invoice. If someone asks for cash beyond the app total, report them immediately under "Report a Provider".',
  },
  {
    id: 'book-1',
    category: 'Booking Help',
    question: 'How does provider matching work?',
    answer:
      'Vitlojas automatically finds verified healthcare professionals within a 5 km radius of your address. Once assigned, you can view provider credentials and estimated arrival time.',
  },
  {
    id: 'book-2',
    category: 'Booking Help',
    question: 'What is the 4-digit Start OTP?',
    answer:
      'When your specialist arrives at your home, share your unique 4-digit Start OTP to begin the session. There is NO completion OTP needed.',
  },
  {
    id: 'book-3',
    category: 'Booking Help',
    question: 'Can I cancel my booking?',
    answer:
      'Yes, you can cancel your booking from the appointment details screen before the provider begins service. If eligible, refund is processed within 3-5 business days.',
  },
  {
    id: 'acc-1',
    category: 'Account Help',
    question: 'How is provider verification conducted?',
    answer:
      'All Vitlojas healthcare specialists undergo government ID verification, professional license & qualification cross-checks, and mandatory live selfie matching before platform approval.',
  },
  {
    id: 'loc-1',
    category: 'Location Help',
    question: 'Can I change my home visit address after booking?',
    answer:
      'Because providers are matched based on your 5 km perimeter, addresses cannot be altered once a booking request is accepted. Please cancel and rebook with the updated address if needed.',
  },
  {
    id: 'safe-1',
    category: 'Safety & Security',
    question: 'What safety precautions does Vitlojas take?',
    answer:
      'All visits are strictly mapped and monitored. In case of emergency or misconduct, use our Report feature or dial 112 immediately. We enforce zero tolerance against harassment.',
  },
];

const PROVIDER_FAQ_DATA: FAQItem[] = [
  {
    id: 'prov-reg-1',
    category: 'Registration & Verification',
    question: 'How do I complete registration or re-upload rejected documents?',
    answer:
      'Open "Registration Progress" or "Documents & Verification" from your Provider Profile Menu to see completion %, missing fields, or any rejected documents and re-upload them directly.',
  },
  {
    id: 'prov-avail-1',
    category: 'Booking Help',
    question: 'Why am I not receiving new booking requests?',
    answer:
      'Ensure your ONLINE / Ready to Work toggle on the Provider Dashboard is switched ON, your verification status is VERIFIED, and you have no overdue cash settlement dues.',
  },
  {
    id: 'prov-otp-1',
    category: 'Booking Help',
    question: 'How does the 4-digit Start OTP work?',
    answer:
      'Ask the patient for their 4-digit Start OTP upon arriving at their home and enter it in the active booking card to officially begin the session. No completion OTP is required.',
  },
  {
    id: 'prov-earn-1',
    category: 'Payment Help',
    question: 'How do earnings, payouts, and 24-hour cash settlements work?',
    answer:
      'Online payments are credited automatically to your bank account after platform fee deduction. For Cash-on-Delivery visits, settle the 10% platform fee within 24 hours from Payments & Earnings to avoid account restrictions.',
  },
  {
    id: 'prov-bank-1',
    category: 'Account Help',
    question: 'How do I update my Bank Details or UPI ID?',
    answer:
      'Open "Bank Details" or "My Profile & Professional Details" in your Provider Profile Menu to update your account number, IFSC code, and UPI ID securely.',
  },
  {
    id: 'prov-safe-1',
    category: 'Safety & Security',
    question: 'What should I do if I face misconduct or an unsafe visit?',
    answer:
      'Your safety comes first. Leave the location immediately, dial 112 in an emergency, and submit a priority report via "Report a Customer" in Help & Support.',
  },
];

export const HelpCenterScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const isProvider = user?.role === 'PROVIDER';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(null);

  const [supportPhone, setSupportPhone] = useState<string>('+918120966578');
  const [callModalVisible, setCallModalVisible] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [chatSessions, setChatSessions] = useState<ChatSessionPreview[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const handleCopyId = async () => {
    if (!user?.carePulseId) return;
    try {
      await Clipboard.setStringAsync(user.carePulseId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
      toast.success(`Copied ${user.carePulseId} to clipboard.`);
    } catch {
      toast.info(`Vitlojas ID: ${user.carePulseId}`);
    }
  };

  useEffect(() => {
    fetchSupportConfig();
  }, []);

  const fetchChatSessions = useCallback(async () => {
    try {
      setLoadingSessions(true);
      const res = await api.get('/support/chat/sessions');
      if (res.data?.success && Array.isArray(res.data.sessions)) {
        setChatSessions(res.data.sessions);
      }
    } catch {
      // silent fallback
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchChatSessions();
    }, [fetchChatSessions])
  );

  const fetchSupportConfig = async () => {
    try {
      const res = await api.get('/support/config');
      if (res.data?.success && res.data.config?.supportPhoneNumber) {
        setSupportPhone(res.data.config.supportPhoneNumber);
      }
    } catch {
      // fallback in state
    }
  };

  const handleOpenDialer = () => {
    setCallModalVisible(false);
    const cleaned = supportPhone.replace(/[^0-9+]/g, '');
    const telUrl = `tel:${cleaned}`;
    Linking.canOpenURL(telUrl)
      .then((supported) => {
        if (!supported) {
          toast.info(`Dial helpline: ${supportPhone}`);
        } else {
          return Linking.openURL(telUrl);
        }
      })
      .catch(() => {
        toast.error(`Unable to open dialer. Helpline: ${supportPhone}`);
      });
  };

  const activeFaqData = isProvider ? PROVIDER_FAQ_DATA : CUSTOMER_FAQ_DATA;
  const categories = isProvider
    ? ['ALL', 'Registration & Verification', 'Booking Help', 'Payment Help', 'Account Help', 'Safety & Security']
    : ['ALL', 'Payment Help', 'Booking Help', 'Account Help', 'Location Help', 'Safety & Security'];

  const filteredFaqs = activeFaqData.filter((faq) => {
    const matchesCategory = selectedCategory === 'ALL' || faq.category === selectedCategory;
    const matchesQuery =
      searchQuery.trim() === '' ||
      faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faq.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesQuery;
  });

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + Spacing[2], Spacing[4]) },
        ]}
      >
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={Palette.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Help & Support</Text>
          <Text style={styles.headerSubtitle}>
            {isProvider ? 'Vitlojas Partner Support' : 'Vitlojas Resolution Center'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.myTicketsIconBtn}
          onPress={() => navigation.navigate('MySupportRequests')}
          accessibilityRole="button"
          accessibilityLabel="View my support requests"
        >
          <Ionicons name="folder-open-outline" size={22} color={Palette.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + Spacing[6], Spacing[8]) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.searchCard}>
          <Ionicons name="search-outline" size={20} color={Palette.textMuted} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="How can we help you?"
            placeholderTextColor={Palette.textSubtle}
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => setSearchQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={18} color={Palette.textSubtle} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.supportIdBanner}>
          <View style={styles.supportIdLeft}>
            <View style={styles.supportIdIconWrap}>
              <Ionicons name="shield-checkmark" size={18} color={Palette.primary} />
            </View>
            <View>
              <Text style={styles.supportIdLabel}>YOUR VITLOJAS ID</Text>
              <Text style={styles.supportIdValue}>{user?.carePulseId || 'CP-USER'}</Text>
            </View>
          </View>
          {user?.carePulseId ? (
            <TouchableOpacity
              style={styles.supportIdCopyBtn}
              onPress={handleCopyId}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Copy Vitlojas ID"
            >
              <Ionicons
                name={copiedId ? 'checkmark-circle' : 'copy-outline'}
                size={15}
                color={copiedId ? Palette.successText : Palette.primary}
              />
              <Text style={[styles.supportIdCopyText, copiedId && { color: Palette.successText }]}>
                {copiedId ? 'Copied' : 'Copy'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <Text style={styles.sectionHeading}>Quick Help</Text>
        <View style={styles.grid}>
          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: Palette.infoBg, borderColor: Palette.infoBorder }]}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('SupportChat', { initialPrompt: searchQuery })}
            accessibilityRole="button"
          >
            <View style={[styles.gridIconWrap, { backgroundColor: Palette.info }]}>
              <Ionicons name="chatbubbles" size={22} color={Palette.textInverse} />
            </View>
            <Text style={styles.gridCardTitle}>Support Assistant</Text>
            <Text style={styles.gridCardSub}>
              {isProvider ? 'Registration, bookings & earnings help' : 'Instant answers & active booking help'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: Palette.successBg, borderColor: Palette.successBorder }]}
            activeOpacity={0.8}
            onPress={() => setCallModalVisible(true)}
            accessibilityRole="button"
          >
            <View style={[styles.gridIconWrap, { backgroundColor: Palette.success }]}>
              <Ionicons name="call" size={22} color={Palette.textInverse} />
            </View>
            <Text style={styles.gridCardTitle}>Call Support</Text>
            <Text style={styles.gridCardSub}>Connect with a live representative</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: Palette.dangerBg, borderColor: Palette.dangerBorder }]}
            activeOpacity={0.8}
            onPress={() =>
              navigation.navigate('ReportIssue', {
                reportType: isProvider ? 'CUSTOMER_COMPLAINT' : 'PROVIDER_COMPLAINT',
              })
            }
            accessibilityRole="button"
          >
            <View style={[styles.gridIconWrap, { backgroundColor: Palette.danger }]}>
              <Ionicons name="alert-circle" size={22} color={Palette.textInverse} />
            </View>
            <Text style={styles.gridCardTitle}>
              {isProvider ? 'Report a Customer' : 'Report a Provider'}
            </Text>
            <Text style={styles.gridCardSub}>Misconduct, no-show, or safety issue</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: Palette.surface, borderColor: Palette.border }]}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('MySupportRequests')}
            accessibilityRole="button"
          >
            <View style={[styles.gridIconWrap, { backgroundColor: Palette.primary }]}>
              <Ionicons name="receipt" size={22} color={Palette.textInverse} />
            </View>
            <Text style={styles.gridCardTitle}>My Support Requests</Text>
            <Text style={styles.gridCardSub}>Track status of submitted tickets</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.chatHistoryCard}>
          <View style={styles.chatHistoryHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.chatHistoryTitle}>Vitlojas Support Chat</Text>
              <Text style={styles.chatHistorySub}>
                Start a new conversation or resume previous chats
              </Text>
            </View>
            <Button
              title="Start New Chat"
              variant="primary"
              size="sm"
              leftIcon={<Ionicons name="add" size={16} color={Palette.textInverse} />}
              onPress={() => navigation.navigate('SupportChat', { initialPrompt: '' })}
            />
          </View>

          {loadingSessions ? (
            <SkeletonCard />
          ) : chatSessions.length === 0 ? (
            <Text style={styles.chatHistoryEmpty}>
              No previous chats yet. Tap Start New Chat for assistance.
            </Text>
          ) : (
            <View style={styles.chatSessionList}>
              {chatSessions.slice(0, 4).map((sess) => (
                <TouchableOpacity
                  key={sess._id}
                  style={styles.chatSessionRow}
                  onPress={() => navigation.navigate('SupportChat', { sessionId: sess._id })}
                  accessibilityRole="button"
                >
                  <View style={styles.chatSessionIcon}>
                    <Ionicons name="chatbubble-ellipses-outline" size={16} color={Palette.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chatSessionTitle} numberOfLines={1}>
                      {sess.title || 'Vitlojas Support Chat'}
                    </Text>
                    <Text style={styles.chatSessionMeta}>
                      {sess.messageCount || 0} messages •{' '}
                      {sess.lastMessageAt
                        ? new Date(sess.lastMessageAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })
                        : 'Recent'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={Palette.textSubtle} />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        <View style={styles.emergencyBanner}>
          <Ionicons name="shield-checkmark" size={20} color={Palette.info} />
          <View style={{ flex: 1 }}>
            <Text style={styles.emergencyBannerTitle}>Zero Tolerance for Harassment</Text>
            <Text style={styles.emergencyBannerDesc}>
              In an immediate emergency or threat to physical safety, call local police (112) immediately.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.emergencyBtn}
            onPress={() => Linking.openURL('tel:112')}
            accessibilityRole="button"
            accessibilityLabel="Call 112 emergency helpline"
          >
            <Text style={styles.emergencyBtnText}>112</Text>
          </TouchableOpacity>
        </View>

        {!isProvider && (
          <TouchableOpacity
            style={styles.shareBanner}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('ShareInvite')}
            accessibilityRole="button"
          >
            <View style={styles.shareBannerIconWrap}>
              <Ionicons name="gift" size={22} color={Palette.successText} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shareBannerTitle}>Invite Friends to Vitlojas</Text>
              <Text style={styles.shareBannerSub}>
                Share home healthcare services with family and friends
              </Text>
            </View>
            <View style={styles.shareBannerBtn}>
              <Text style={styles.shareBannerBtnText}>Share</Text>
            </View>
          </TouchableOpacity>
        )}

        <Text style={styles.sectionHeading}>Browse Help Topics</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryChipsRow}
        >
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat}
              style={[
                styles.categoryChip,
                selectedCategory === cat && styles.categoryChipActive,
              ]}
              onPress={() => setSelectedCategory(cat)}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.categoryChipText,
                  selectedCategory === cat && styles.categoryChipTextActive,
                ]}
              >
                {cat}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.faqList}>
          {filteredFaqs.length === 0 ? (
            <EmptyState
              icon="help-circle-outline"
              title="No matching answers found"
              description="Ask our Vitlojas Assistant or report an issue directly."
              actionLabel="Ask Vitlojas Assistant"
              onAction={() => navigation.navigate('SupportChat', { initialPrompt: searchQuery })}
            />
          ) : (
            filteredFaqs.map((faq) => {
              const isExpanded = expandedFaqId === faq.id;
              return (
                <View key={faq.id} style={styles.faqCard}>
                  <TouchableOpacity
                    style={styles.faqQuestionRow}
                    activeOpacity={0.7}
                    onPress={() => setExpandedFaqId(isExpanded ? null : faq.id)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isExpanded }}
                  >
                    <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                      <Text style={styles.faqCategoryTag}>{faq.category}</Text>
                      <Text style={styles.faqQuestionText}>{faq.question}</Text>
                    </View>
                    <Ionicons
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color={Palette.textMuted}
                    />
                  </TouchableOpacity>
                  {isExpanded && (
                    <View style={styles.faqAnswerWrap}>
                      <Text style={styles.faqAnswerText}>{faq.answer}</Text>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </View>

        <View style={styles.bottomCard}>
          <Text style={styles.bottomCardTitle}>Still need assistance?</Text>
          <Text style={styles.bottomCardDesc}>
            Our Vitlojas Care team is available to help resolve booking or billing questions.
          </Text>
          <View style={styles.bottomBtnRow}>
            <View style={{ flex: 1 }}>
              <Button
                title="Call Helpline"
                variant="primary"
                size="md"
                leftIcon={<Ionicons name="call" size={16} color={Palette.textInverse} />}
                onPress={() => setCallModalVisible(true)}
                fullWidth
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Create Ticket"
                variant="secondary"
                size="md"
                leftIcon={<Ionicons name="document-text-outline" size={16} color={Palette.text} />}
                onPress={() =>
                  navigation.navigate('ReportIssue', {
                    reportType: 'GENERAL_TICKET',
                  })
                }
                fullWidth
              />
            </View>
          </View>
        </View>
      </ScrollView>

      <Modal
        open={callModalVisible}
        onClose={() => setCallModalVisible(false)}
        title="Call Vitlojas Support"
        description="Connect to our official customer care helpline"
        footer={
          <View style={styles.callModalBtnRow}>
            <View style={{ flex: 1 }}>
              <Button
                title="Cancel"
                variant="secondary"
                onPress={() => setCallModalVisible(false)}
                fullWidth
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Call Now"
                variant="primary"
                leftIcon={<Ionicons name="call" size={18} color={Palette.textInverse} />}
                onPress={handleOpenDialer}
                fullWidth
              />
            </View>
          </View>
        }
      >
        <View style={styles.phoneDisplayBox}>
          <Ionicons name="call-outline" size={18} color={Palette.primary} />
          <Text style={styles.phoneDisplayText}>{supportPhone}</Text>
        </View>

        {user?.carePulseId ? (
          <View style={styles.modalIdNoticeBox}>
            <Ionicons name="information-circle" size={16} color={Palette.info} />
            <Text style={styles.modalIdNoticeText}>
              Quote your Vitlojas ID <Text style={styles.modalIdHighlight}>{user.carePulseId}</Text> to
              the support representative.
            </Text>
          </View>
        ) : null}
      </Modal>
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
  backButton: {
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
  myTicketsIconBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.infoBg,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing[4],
  },
  searchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    marginBottom: Spacing[4],
  },
  searchIcon: {
    marginRight: Spacing[2],
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    paddingVertical: Spacing[2],
  },
  clearBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportIdBanner: {
    backgroundColor: Palette.infoBg,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[3],
    marginBottom: Spacing[4],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  supportIdLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    flex: 1,
  },
  supportIdIconWrap: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportIdLabel: {
    fontFamily: FontFamily,
    fontSize: 10,
    fontWeight: '700',
    color: Palette.infoText,
    letterSpacing: 0.5,
  },
  supportIdValue: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: FontSize.sm,
    fontWeight: '800',
    color: Palette.text,
    letterSpacing: 0.8,
    marginTop: 2,
  },
  supportIdCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.surface,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
  },
  supportIdCopyText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  modalIdNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.infoBg,
    padding: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
  },
  modalIdNoticeText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.infoText,
    flex: 1,
  },
  modalIdHighlight: {
    fontWeight: '800',
    color: Palette.primary,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  sectionHeading: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: Spacing[3],
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing[3],
    marginBottom: Spacing[4],
  },
  gridCard: {
    width: '48%',
    padding: Spacing[3],
    borderRadius: Radius.md,
    borderWidth: 1,
    justifyContent: 'space-between',
  },
  gridIconWrap: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing[2],
  },
  gridCardTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
    marginBottom: 4,
  },
  gridCardSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    lineHeight: 16,
  },
  emergencyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    backgroundColor: Palette.infoBg,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginBottom: Spacing[4],
  },
  emergencyBannerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.infoText,
  },
  emergencyBannerDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  emergencyBtn: {
    backgroundColor: Palette.danger,
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontWeight: '800',
    fontSize: FontSize.sm,
  },
  shareBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    backgroundColor: Palette.successBg,
    borderWidth: 1,
    borderColor: Palette.successBorder,
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginBottom: Spacing[4],
  },
  shareBannerIconWrap: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBannerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.successText,
  },
  shareBannerSub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    marginTop: 2,
    lineHeight: 16,
  },
  shareBannerBtn: {
    backgroundColor: Palette.success,
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    justifyContent: 'center',
  },
  shareBannerBtnText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  categoryChipsRow: {
    gap: Spacing[2],
    paddingBottom: Spacing[3],
  },
  categoryChip: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[4],
    backgroundColor: Palette.surface,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    justifyContent: 'center',
  },
  categoryChipActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  categoryChipText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textSecondary,
  },
  categoryChipTextActive: {
    color: Palette.textInverse,
  },
  faqList: {
    gap: Spacing[2],
    marginBottom: Spacing[6],
  },
  faqCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Palette.border,
    overflow: 'hidden',
  },
  faqQuestionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: TouchTarget.minHeight,
    padding: Spacing[3],
  },
  faqCategoryTag: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  faqQuestionText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
    lineHeight: 20,
  },
  faqAnswerWrap: {
    paddingHorizontal: Spacing[3],
    paddingBottom: Spacing[3],
    paddingTop: Spacing[2],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    backgroundColor: Palette.surfaceSubtle,
  },
  faqAnswerText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.textSecondary,
    lineHeight: 20,
  },
  bottomCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
    gap: Spacing[2],
  },
  bottomCardTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  bottomCardDesc: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    lineHeight: 18,
  },
  bottomBtnRow: {
    flexDirection: 'row',
    gap: Spacing[2],
    marginTop: Spacing[2],
  },
  phoneDisplayBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[2],
    backgroundColor: Palette.surfaceSubtle,
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[3],
    borderRadius: Radius.md,
    marginBottom: Spacing[3],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  phoneDisplayText: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '800',
    color: Palette.primary,
  },
  callModalBtnRow: {
    flexDirection: 'row',
    gap: Spacing[2],
  },
  chatHistoryCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.md,
    padding: Spacing[4],
    marginBottom: Spacing[4],
    borderWidth: 1,
    borderColor: Palette.border,
  },
  chatHistoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing[2],
    marginBottom: Spacing[3],
  },
  chatHistoryTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  chatHistorySub: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  chatHistoryEmpty: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    paddingVertical: Spacing[1],
  },
  chatSessionList: {
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingTop: Spacing[2],
  },
  chatSessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    minHeight: TouchTarget.minHeight,
    paddingVertical: Spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  chatSessionIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: Palette.infoBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatSessionTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  chatSessionMeta: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
});
