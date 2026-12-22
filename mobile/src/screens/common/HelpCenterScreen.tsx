import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Linking,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Colors } from '../../theme/colors';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';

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
  const { user } = useAuth();
  const isProvider = user?.role === 'PROVIDER';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(null);

  // Call Support & Chatbot History state
  const [supportPhone, setSupportPhone] = useState<string>('+918120966578');
  const [callModalVisible, setCallModalVisible] = useState(false);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [chatSessions, setChatSessions] = useState<ChatSessionPreview[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const handleCopyId = async () => {
    if (!user?.carePulseId) return;
    try {
      await Clipboard.setStringAsync(user.carePulseId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
      Alert.alert(
        'Vitlojas ID Copied',
        `Copied ${user.carePulseId} to clipboard! Share this ID when contacting support.`
      );
    } catch (e) {
      Alert.alert('Your Vitlojas ID', user.carePulseId);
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
      setLoadingConfig(true);
      const res = await api.get('/support/config');
      if (res.data?.success && res.data.config?.supportPhoneNumber) {
        setSupportPhone(res.data.config.supportPhoneNumber);
      }
    } catch (e) {
      // Use fallback configured in state
    } finally {
      setLoadingConfig(false);
    }
  };

  const handleOpenDialer = () => {
    setCallModalVisible(false);
    const cleaned = supportPhone.replace(/[^0-9+]/g, '');
    const telUrl = `tel:${cleaned}`;
    Linking.canOpenURL(telUrl)
      .then((supported) => {
        if (!supported) {
          Alert.alert('Phone Dialing Unavailable', `Please dial: ${supportPhone}`);
        } else {
          return Linking.openURL(telUrl);
        }
      })
      .catch(() => {
        Alert.alert('Phone Dialing Error', `Helpline number: ${supportPhone}`);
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
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textMain} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Help & Support</Text>
          <Text style={styles.headerSubtitle}>
            {isProvider ? '24x7 Vitlojas Partner Support' : '24x7 Vitlojas Resolution Center'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.myTicketsIconBtn}
          onPress={() => navigation.navigate('MySupportRequests')}
        >
          <Ionicons name="folder-open-outline" size={22} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Search Bar */}
        <View style={styles.searchCard}>
          <Ionicons name="search-outline" size={20} color={Colors.textMuted} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="How can we help you?"
            placeholderTextColor={Colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={18} color={Colors.textLight} />
            </TouchableOpacity>
          )}
        </View>

        {/* User Vitlojas Support ID Banner */}
        <View style={styles.supportIdBanner}>
          <View style={styles.supportIdLeft}>
            <View style={styles.supportIdIconWrap}>
              <Ionicons name="shield-checkmark" size={18} color="#0284c7" />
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
            >
              <Ionicons
                name={copiedId ? 'checkmark-circle' : 'copy-outline'}
                size={14}
                color={copiedId ? '#16a34a' : '#0284c7'}
              />
              <Text style={[styles.supportIdCopyText, copiedId && { color: '#16a34a' }]}>
                {copiedId ? 'Copied' : 'Copy'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Quick Help Action Grid */}
        <Text style={styles.sectionHeading}>Quick Help</Text>
        <View style={styles.grid}>
          {/* Ask Bot */}
          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('SupportChat', { initialPrompt: searchQuery })}
          >
            <View style={[styles.gridIconWrap, { backgroundColor: '#3b82f6' }]}>
              <Ionicons name="chatbubbles" size={24} color="#ffffff" />
            </View>
            <Text style={styles.gridCardTitle}>Ask Vitlojas AI Bot</Text>
            <Text style={styles.gridCardSub}>
              {isProvider ? 'Registration, bookings & earnings help' : 'Instant answers & active booking help'}
            </Text>
          </TouchableOpacity>

          {/* Call Support */}
          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }]}
            activeOpacity={0.8}
            onPress={() => setCallModalVisible(true)}
          >
            <View style={[styles.gridIconWrap, { backgroundColor: '#16a34a' }]}>
              <Ionicons name="call" size={24} color="#ffffff" />
            </View>
            <Text style={styles.gridCardTitle}>Call Support</Text>
            <Text style={styles.gridCardSub}>Connect with a live representative</Text>
          </TouchableOpacity>

          {/* Report Provider / Customer */}
          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: '#fef2f2', borderColor: '#fecaca' }]}
            activeOpacity={0.8}
            onPress={() =>
              navigation.navigate('ReportIssue', {
                reportType: isProvider ? 'CUSTOMER_COMPLAINT' : 'PROVIDER_COMPLAINT',
              })
            }
          >
            <View style={[styles.gridIconWrap, { backgroundColor: '#dc2626' }]}>
              <Ionicons name="alert-circle" size={24} color="#ffffff" />
            </View>
            <Text style={styles.gridCardTitle}>
              {isProvider ? 'Report a Customer' : 'Report a Provider'}
            </Text>
            <Text style={styles.gridCardSub}>Misconduct, no-show, or safety issue</Text>
          </TouchableOpacity>

          {/* My Support Requests */}
          <TouchableOpacity
            style={[styles.gridCard, { backgroundColor: '#faf5ff', borderColor: '#e9d5ff' }]}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('MySupportRequests')}
          >
            <View style={[styles.gridIconWrap, { backgroundColor: '#9333ea' }]}>
              <Ionicons name="receipt" size={24} color="#ffffff" />
            </View>
            <Text style={styles.gridCardTitle}>My Support Requests</Text>
            <Text style={styles.gridCardSub}>Track status of submitted tickets</Text>
          </TouchableOpacity>
        </View>

        {/* AI Support Chat & Previous Chat History */}
        <View style={styles.chatHistoryCard}>
          <View style={styles.chatHistoryHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.chatHistoryTitle}>Vitlojas AI Support Chat</Text>
              <Text style={styles.chatHistorySub}>
                Start a new conversation or resume your previous chats
              </Text>
            </View>
            <TouchableOpacity
              style={styles.newChatPillBtn}
              onPress={() => navigation.navigate('SupportChat', { initialPrompt: '' })}
            >
              <Ionicons name="add" size={15} color="#ffffff" />
              <Text style={styles.newChatPillText}>Start New Chat</Text>
            </TouchableOpacity>
          </View>

          {loadingSessions ? (
            <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 10 }} />
          ) : chatSessions.length === 0 ? (
            <Text style={styles.chatHistoryEmpty}>
              No previous chats yet. Tap "Start New Chat" for instant assistance.
            </Text>
          ) : (
            <View style={styles.chatSessionList}>
              {chatSessions.slice(0, 4).map((sess) => (
                <TouchableOpacity
                  key={sess._id}
                  style={styles.chatSessionRow}
                  onPress={() => navigation.navigate('SupportChat', { sessionId: sess._id })}
                >
                  <View style={styles.chatSessionIcon}>
                    <Ionicons name="chatbubble-ellipses-outline" size={16} color={Colors.primary} />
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
                  <Ionicons name="chevron-forward" size={16} color={Colors.textLight} />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Safety & Emergency Notice Banner */}
        <View style={styles.emergencyBanner}>
          <Ionicons name="shield-checkmark" size={20} color="#0284c7" />
          <View style={{ flex: 1 }}>
            <Text style={styles.emergencyBannerTitle}>Zero Tolerance for Harassment</Text>
            <Text style={styles.emergencyBannerDesc}>
              In an immediate emergency or threat to physical safety, call local police (112) immediately.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.emergencyBtn}
            onPress={() => Linking.openURL('tel:112')}
          >
            <Text style={styles.emergencyBtnText}>112</Text>
          </TouchableOpacity>
        </View>

        {/* Share & Invite Banner (Customer Only) */}
        {!isProvider && (
          <TouchableOpacity
            style={styles.shareBanner}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('ShareInvite')}
          >
            <View style={styles.shareBannerIconWrap}>
              <Ionicons name="gift" size={24} color="#16a34a" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shareBannerTitle}>Invite Friends to Vitlojas</Text>
              <Text style={styles.shareBannerSub}>
                Share verified home healthcare visits with your family & friends
              </Text>
            </View>
            <View style={styles.shareBannerBtn}>
              <Text style={styles.shareBannerBtnText}>Share</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Categories Chips */}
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

        {/* FAQs Accordion */}
        <View style={styles.faqList}>
          {filteredFaqs.length === 0 ? (
            <View style={styles.emptyFaqWrap}>
              <Ionicons name="help-circle-outline" size={44} color={Colors.textLight} />
              <Text style={styles.emptyFaqTitle}>No matching answers found</Text>
              <Text style={styles.emptyFaqSub}>
                Try asking our Vitlojas AI Bot or report an issue directly.
              </Text>
              <TouchableOpacity
                style={styles.askBotBtn}
                onPress={() => navigation.navigate('SupportChat', { initialPrompt: searchQuery })}
              >
                <Ionicons name="chatbubble-ellipses" size={18} color="#ffffff" />
                <Text style={styles.askBotBtnText}>Ask Vitlojas Assistant</Text>
              </TouchableOpacity>
            </View>
          ) : (
            filteredFaqs.map((faq) => {
              const isExpanded = expandedFaqId === faq.id;
              return (
                <View key={faq.id} style={styles.faqCard}>
                  <TouchableOpacity
                    style={styles.faqQuestionRow}
                    activeOpacity={0.7}
                    onPress={() => setExpandedFaqId(isExpanded ? null : faq.id)}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.faqCategoryTag}>{faq.category}</Text>
                      <Text style={styles.faqQuestionText}>{faq.question}</Text>
                    </View>
                    <Ionicons
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color={Colors.textMuted}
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

        {/* Bottom Support Desk Card */}
        <View style={styles.bottomCard}>
          <Text style={styles.bottomCardTitle}>Still need assistance?</Text>
          <Text style={styles.bottomCardDesc}>
            Our Vitlojas Customer & Provider Care team is on standby 24/7 to help resolve questions.
          </Text>
          <View style={styles.bottomBtnRow}>
            <TouchableOpacity
              style={styles.bottomCallBtn}
              onPress={() => setCallModalVisible(true)}
            >
              <Ionicons name="call" size={16} color="#ffffff" />
              <Text style={styles.bottomCallBtnText}>Call Helpline</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.bottomTicketBtn}
              onPress={() =>
                navigation.navigate('ReportIssue', {
                  reportType: 'GENERAL_TICKET',
                })
              }
            >
              <Ionicons name="document-text-outline" size={16} color={Colors.primary} />
              <Text style={styles.bottomTicketBtnText}>Create Ticket</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Call Support Modal */}
      <Modal
        visible={callModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCallModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.callModalCard}>
            <View style={styles.callModalIconCircle}>
              <Ionicons name="headset" size={32} color="#16a34a" />
            </View>
            <Text style={styles.callModalTitle}>Call Vitlojas Support</Text>
            <Text style={styles.callModalDesc}>
              Need immediate assistance from our support team? You will be connected to our official customer care line:
            </Text>

            <View style={styles.phoneDisplayBox}>
              <Ionicons name="call-outline" size={18} color={Colors.primary} />
              <Text style={styles.phoneDisplayText}>{supportPhone}</Text>
            </View>

            {user?.carePulseId ? (
              <View style={styles.modalIdNoticeBox}>
                <Ionicons name="information-circle" size={16} color="#0284c7" />
                <Text style={styles.modalIdNoticeText}>
                  Quote your Vitlojas ID <Text style={styles.modalIdHighlight}>{user.carePulseId}</Text> to the support representative.
                </Text>
              </View>
            ) : null}

            <View style={styles.callModalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setCallModalVisible(false)}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.modalCallBtn} onPress={handleOpenDialer}>
                <Ionicons name="call" size={18} color="#ffffff" />
                <Text style={styles.modalCallBtnText}>Call Now</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  backButton: {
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
  myTicketsIconBtn: {
    padding: 8,
    backgroundColor: '#f0f9ff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  searchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 2,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.textMain,
    paddingVertical: 2,
  },
  supportIdBanner: {
    backgroundColor: '#f0f9ff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#bae6fd',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#0284c7',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 1,
  },
  supportIdLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  supportIdIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportIdLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#0284c7',
    letterSpacing: 0.5,
  },
  supportIdValue: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0369a1',
    letterSpacing: 0.8,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 1,
  },
  supportIdCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  supportIdCopyText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0284c7',
  },
  modalIdNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0f9ff',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bae6fd',
    marginBottom: 16,
  },
  modalIdNoticeText: {
    fontSize: 12,
    color: '#0369a1',
    flex: 1,
  },
  modalIdHighlight: {
    fontWeight: '800',
    color: '#0284c7',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  gridCard: {
    width: '48%',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'space-between',
  },
  gridIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  gridCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 4,
  },
  gridCardSub: {
    fontSize: 11,
    color: Colors.textMuted,
    lineHeight: 15,
  },
  emergencyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 14,
    padding: 12,
    marginBottom: 20,
  },
  emergencyBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0369a1',
  },
  emergencyBannerDesc: {
    fontSize: 11,
    color: '#0c4a6e',
    marginTop: 2,
    lineHeight: 15,
  },
  emergencyBtn: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  emergencyBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
  shareBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
  },
  shareBannerIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#15803d',
  },
  shareBannerSub: {
    fontSize: 11,
    color: '#166534',
    marginTop: 2,
    lineHeight: 15,
  },
  shareBannerBtn: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  shareBannerBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  categoryChipsRow: {
    gap: 8,
    paddingBottom: 14,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  categoryChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  categoryChipTextActive: {
    color: '#ffffff',
  },
  faqList: {
    gap: 10,
    marginBottom: 24,
  },
  faqCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  faqQuestionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
  },
  faqCategoryTag: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.primary,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  faqQuestionText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
    lineHeight: 18,
  },
  faqAnswerWrap: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    backgroundColor: '#fafafa',
  },
  faqAnswerText: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 18,
  },
  emptyFaqWrap: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyFaqTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textMain,
    marginTop: 8,
  },
  emptyFaqSub: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  askBotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  askBotBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  bottomCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  bottomCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  bottomCardDesc: {
    fontSize: 12,
    color: Colors.textMuted,
    lineHeight: 17,
  },
  bottomBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  bottomCallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16a34a',
    paddingVertical: 10,
    borderRadius: 10,
  },
  bottomCallBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  bottomTicketBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    paddingVertical: 10,
    borderRadius: 10,
  },
  bottomTicketBtnText: {
    color: Colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  callModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  callModalIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#dcfce7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  callModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textMain,
    marginBottom: 8,
  },
  callModalDesc: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 16,
  },
  phoneDisplayBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  phoneDisplayText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
  },
  callModalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalCancelBtnText: {
    color: Colors.textMuted,
    fontSize: 14,
    fontWeight: '700',
  },
  modalCallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16a34a',
    paddingVertical: 12,
    borderRadius: 12,
  },
  modalCallBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  chatHistoryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chatHistoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  chatHistoryTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textMain,
  },
  chatHistorySub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  newChatPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 18,
  },
  newChatPillText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  chatHistoryEmpty: {
    fontSize: 12,
    color: Colors.textMuted,
    paddingVertical: 4,
  },
  chatSessionList: {
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 6,
  },
  chatSessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  chatSessionIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatSessionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  chatSessionMeta: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
});
