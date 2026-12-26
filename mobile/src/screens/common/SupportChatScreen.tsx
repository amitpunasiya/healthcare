import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { FontFamily, FontSize, Palette, Radius, Spacing, TouchTarget } from '../../theme/tokens';
import { useToast } from '../../components/ui';

interface ChatAction {
  type: string;
  label: string;
  payload?: any;
}

interface ChatMessage {
  id: string;
  sender: 'USER' | 'BOT';
  text: string;
  timestamp: string;
  action?: ChatAction;
  actions?: ChatAction[];
}

export const SupportChatScreen: React.FC<{ navigation: any; route: any }> = ({
  navigation,
  route,
}) => {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const isProvider = String(user?.role || '').toUpperCase() === 'PROVIDER';
  const initialPrompt = route?.params?.initialPrompt || '';
  const initialSessionId = route?.params?.sessionId || null;

  const welcomeMessage = () =>
    isProvider
      ? `Namaste ${user?.fullName ? user.fullName.split(' ')[0] : 'Partner'}. I am Vitlojas Provider Assistant. Ask me about registration progress, document verification, bookings, availability, earnings, settlements, or bank details.`
      : `Namaste ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}. I am Vitlojas Assistant. Ask about bookings, lab reports, payments, or your account.`;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      sender: 'BOT',
      text: welcomeMessage(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState(initialPrompt);
  const [isTyping, setIsTyping] = useState(false);
  const [supportPhone, setSupportPhone] = useState('+918120966578');
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId);
  const [chatSessions, setChatSessions] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const scrollViewRef = useRef<any>(null);

  const fetchChatSessions = async () => {
    try {
      const res = await api.get('/support/chat/sessions');
      if (res.data?.success && Array.isArray(res.data.sessions)) {
        setChatSessions(res.data.sessions);
      }
    } catch (_) {}
  };

  const handleOpenSession = async (targetId: string) => {
    setLoadingHistory(true);
    try {
      const res = await api.get(`/support/chat/sessions/${targetId}`);
      if (res.data?.success && res.data.session) {
        setSessionId(res.data.session._id);
        const mapped: ChatMessage[] = (res.data.session.messages || []).map((m: any, idx: number) => ({
          id: m._id || `hist-${idx}`,
          sender: m.sender === 'USER' ? 'USER' : 'BOT',
          text: m.text,
          timestamp: m.createdAt
            ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '',
          actions: m.actions || [],
        }));
        setMessages(mapped);
        setShowHistory(false);
      }
    } catch {
      toast.error('Unable to load previous conversation.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleStartNewChat = async () => {
    setShowHistory(false);
    setSessionId(null);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'BOT',
        text: welcomeMessage(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    try {
      const res = await api.post('/support/chat/sessions', {
        title: isProvider ? 'Provider Support Chat' : 'Customer Support Chat',
      });
      if (res.data?.success && res.data.session?._id) {
        setSessionId(res.data.session._id);
        fetchChatSessions();
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchSupportPhone();
    fetchChatSessions();
    if (initialSessionId) {
      handleOpenSession(initialSessionId);
    } else if (initialPrompt && initialPrompt.trim().length > 0) {
      sendMessage(initialPrompt.trim());
    }
  }, []);

  const fetchSupportPhone = async () => {
    try {
      const res = await api.get('/support/config');
      if (res.data?.success && res.data.config?.supportPhoneNumber) {
        setSupportPhone(res.data.config.supportPhoneNumber);
      }
    } catch {
      // ignore
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const sendMessage = async (messageText: string) => {
    if (!messageText.trim() || isTyping) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-user`,
      sender: 'USER',
      text: messageText.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsTyping(true);
    scrollToBottom();

    try {
      const res = await api.post('/support/chat', {
        message: messageText.trim(),
        sessionId: sessionId || undefined,
      });
      if (res.data?.success) {
        if (res.data.sessionId) setSessionId(res.data.sessionId);
        const botMsg: ChatMessage = {
          id: `msg-${Date.now()}-bot`,
          sender: 'BOT',
          text: res.data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          action: res.data.action,
          actions: Array.isArray(res.data.actions)
            ? res.data.actions
            : res.data.action
            ? [res.data.action]
            : [],
        };
        setMessages((prev) => [...prev, botMsg]);
        fetchChatSessions();
      } else {
        throw new Error(res.data?.message || 'Chatbot service error');
      }
    } catch {
      const fallbackMsg: ChatMessage = {
        id: `msg-${Date.now()}-err`,
        sender: 'BOT',
        text: "I am having trouble retrieving details right now. Contact our support desk directly for assistance.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actions: [{ type: 'CALL_SUPPORT', label: 'Call Vitlojas Support' }],
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsTyping(false);
      scrollToBottom();
    }
  };

  const handleActionClick = (action?: ChatAction) => {
    if (!action) return;

    switch (action.type) {
      case 'CALL_SUPPORT': {
        const cleaned = (action.payload?.number || supportPhone).replace(/[^0-9+]/g, '');
        Linking.openURL(`tel:${cleaned}`).catch(() => {
          toast.info(`Helpline: ${supportPhone}`);
        });
        break;
      }
      case 'CALL_EMERGENCY':
      case 'EMERGENCY_112': {
        Linking.openURL('tel:112');
        break;
      }
      case 'REPORT_PROVIDER':
      case 'REPORT_SAFETY':
      case 'CREATE_TICKET': {
        navigation.navigate('ReportIssue', {
          bookingId: action.payload?.bookingId,
          reportedUserId: action.payload?.providerId,
          reportedUserName: action.payload?.providerName,
          category: action.payload?.category,
          reportType: isProvider ? 'CUSTOMER_COMPLAINT' : 'PROVIDER_COMPLAINT',
        });
        break;
      }
      case 'OPEN_REGISTRATION': {
        if (isProvider) navigation.navigate('RegistrationCompletionDashboard');
        break;
      }
      case 'OPEN_EARNINGS': {
        if (isProvider) navigation.navigate('ProviderEarnings');
        break;
      }
      case 'OPEN_DASHBOARD': {
        if (isProvider) navigation.navigate('ProviderHome');
        break;
      }
      case 'OPEN_PROFILE': {
        navigation.navigate(isProvider ? 'ProviderProfile' : 'CustomerProfileEdit');
        break;
      }
      case 'OPEN_REPORTS': {
        if (!isProvider) navigation.navigate('MyLabReports');
        break;
      }
      case 'BOOK_SERVICE': {
        if (!isProvider) navigation.navigate('BookTab');
        break;
      }
      case 'PAY_NOW':
      case 'VIEW_BOOKING': {
        if (action.payload?.bookingId) {
          if (isProvider) {
            navigation.navigate('ProviderBookingDetails', { bookingId: action.payload.bookingId });
          } else {
            navigation.navigate('MyBookingsTab', {
              screen: 'BookingDetail',
              params: { bookingId: action.payload.bookingId },
            });
          }
        } else {
          navigation.navigate(isProvider ? 'ProviderBookings' : 'MyBookingsTab');
        }
        break;
      }
      default:
        break;
    }
  };

  const quickQuestions = isProvider
    ? [
        'Registration & Verification',
        'Earnings & Settlements',
        'Online / Offline Status',
        'Bank Details',
        'My Booking',
        'Start OTP',
        'Talk to Support',
      ]
    : [
        'My Booking',
        'Payment & Refund',
        'Lab Reports',
        'Account & Profile',
        'Cancel Booking',
        'Safety Issue',
        'Talk to Support',
      ];

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 44 : 0}
    >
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

        <View style={styles.botAvatar}>
          <Ionicons name="fitness" size={20} color={Palette.textInverse} />
        </View>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Vitlojas Assistant
          </Text>
          <View style={styles.onlineStatusRow}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineStatusText} numberOfLines={1}>
              {isProvider ? 'Partner Support • Online' : 'Online • Support Help'}
            </Text>
          </View>
        </View>

        <View style={styles.headerActionsRow}>
          <TouchableOpacity
            style={styles.headerActionPill}
            onPress={handleStartNewChat}
            accessibilityRole="button"
            accessibilityLabel="Start New Chat"
          >
            <Ionicons name="add" size={14} color={Palette.primary} />
            <Text style={styles.headerActionPillText}>New</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.headerActionPill, showHistory && styles.headerActionPillActive]}
            onPress={() => {
              const next = !showHistory;
              setShowHistory(next);
              if (next) fetchChatSessions();
            }}
            accessibilityRole="button"
            accessibilityLabel="Previous Chat History"
          >
            <Ionicons
              name="time-outline"
              size={14}
              color={showHistory ? Palette.textInverse : Palette.primary}
            />
            <Text
              style={[
                styles.headerActionPillText,
                showHistory && { color: Palette.textInverse },
              ]}
            >
              {chatSessions.length}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.callSupportBtn}
            onPress={() => {
              const cleaned = supportPhone.replace(/[^0-9+]/g, '');
              Linking.openURL(`tel:${cleaned}`).catch(() => {
                toast.info(`Support helpline: ${supportPhone}`);
              });
            }}
            accessibilityRole="button"
            accessibilityLabel="Call Vitlojas support helpline"
          >
            <Ionicons name="call" size={18} color={Palette.successText} />
          </TouchableOpacity>
        </View>
      </View>

      {showHistory && (
        <View style={styles.historyPanel}>
          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>Previous Chat History</Text>
            <TouchableOpacity style={styles.historyNewBtn} onPress={handleStartNewChat}>
              <Text style={styles.historyNewLink}>+ Start New Chat</Text>
            </TouchableOpacity>
          </View>
          {loadingHistory ? (
            <ActivityIndicator size="small" color={Palette.primary} style={{ marginVertical: Spacing[2] }} />
          ) : chatSessions.length === 0 ? (
            <Text style={styles.historyEmptyText}>
              No previous chats yet. Send a message below to start a conversation.
            </Text>
          ) : (
            <ScrollView style={{ maxHeight: 168 }} showsVerticalScrollIndicator={false}>
              {chatSessions.map((sess) => {
                const isActive = sess._id === sessionId;
                return (
                  <TouchableOpacity
                    key={sess._id}
                    style={[styles.historyItem, isActive && styles.historyItemActive]}
                    onPress={() => handleOpenSession(sess._id)}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="chatbubble-ellipses-outline"
                      size={16}
                      color={isActive ? Palette.primary : Palette.textMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.historyItemTitle} numberOfLines={1}>
                        {sess.title || 'Vitlojas Support Chat'}
                      </Text>
                      <Text style={styles.historyItemMeta} numberOfLines={1}>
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
                );
              })}
            </ScrollView>
          )}
        </View>
      )}

      <View style={styles.chipsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {quickQuestions.map((q) => (
            <TouchableOpacity
              key={q}
              style={styles.chipButton}
              onPress={() => sendMessage(q)}
              disabled={isTyping}
              accessibilityRole="button"
            >
              <Text style={styles.chipText}>{q}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        ref={scrollViewRef}
        style={styles.messagesScroll}
        contentContainerStyle={styles.messagesContent}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToBottom}
      >
        {messages.map((msg) => {
          const isUser = msg.sender === 'USER';
          return (
            <View
              key={msg.id}
              style={[
                styles.messageRow,
                isUser ? styles.messageRowUser : styles.messageRowBot,
              ]}
            >
              {!isUser && (
                <View style={styles.botMsgAvatar}>
                  <Ionicons name="fitness" size={14} color={Palette.textInverse} />
                </View>
              )}

              <View
                style={[
                  styles.messageBubble,
                  isUser ? styles.bubbleUser : styles.bubbleBot,
                ]}
              >
                <Text
                  style={[
                    styles.messageText,
                    isUser ? styles.messageTextUser : styles.messageTextBot,
                  ]}
                >
                  {msg.text}
                </Text>

                {(() => {
                  const actionList =
                    msg.actions && msg.actions.length > 0
                      ? msg.actions
                      : msg.action
                      ? [msg.action]
                      : [];
                  if (actionList.length === 0) return null;
                  return (
                    <View style={styles.actionWrap}>
                      {actionList.map((act, idx) => (
                        <TouchableOpacity
                          key={`${act.type}-${idx}`}
                          style={[
                            styles.actionButton,
                            act.type === 'REPORT_PROVIDER'
                              ? styles.actionDanger
                              : act.type === 'EMERGENCY_112'
                              ? styles.actionEmergency
                              : styles.actionPrimary,
                          ]}
                          onPress={() => handleActionClick(act)}
                          accessibilityRole="button"
                        >
                          <Text style={styles.actionButtonText}>{act.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  );
                })()}

                <Text
                  style={[
                    styles.timestampText,
                    isUser ? styles.timestampUser : styles.timestampBot,
                  ]}
                >
                  {msg.timestamp}
                </Text>
              </View>
            </View>
          );
        })}

        {isTyping && (
          <View style={[styles.messageRow, styles.messageRowBot]}>
            <View style={styles.botMsgAvatar}>
              <Ionicons name="fitness" size={14} color={Palette.textInverse} />
            </View>
            <View style={[styles.messageBubble, styles.bubbleBot, styles.typingBubble]}>
              <ActivityIndicator size="small" color={Palette.primary} />
              <Text style={styles.typingText}>Vitlojas Assistant is typing...</Text>
            </View>
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.inputBar,
          { paddingBottom: Math.max(insets.bottom + Spacing[2], Spacing[3]) },
        ]}
      >
        <TextInput
          style={styles.inputField}
          placeholder="Type your question..."
          placeholderTextColor={Palette.textSubtle}
          value={inputText}
          onChangeText={setInputText}
          multiline
          maxLength={300}
        />
        <TouchableOpacity
          style={[
            styles.sendButton,
            (!inputText.trim() || isTyping) && styles.sendButtonDisabled,
          ]}
          onPress={() => sendMessage(inputText)}
          disabled={!inputText.trim() || isTyping}
          accessibilityRole="button"
          accessibilityLabel="Send message"
        >
          <Ionicons
            name="send"
            size={18}
            color={!inputText.trim() || isTyping ? Palette.textSubtle : Palette.textInverse}
          />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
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
    marginRight: Spacing[2],
  },
  botAvatar: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing[2],
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    fontWeight: '700',
    color: Palette.text,
  },
  onlineStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: Radius.full,
    backgroundColor: Palette.success,
  },
  onlineStatusText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.successText,
    fontWeight: '600',
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
  },
  headerActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.full,
    backgroundColor: Palette.infoBg,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
  },
  headerActionPillActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  headerActionPillText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  callSupportBtn: {
    minWidth: TouchTarget.minWidth,
    minHeight: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.successBg,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Palette.successBorder,
  },
  historyPanel: {
    backgroundColor: Palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[3],
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing[2],
  },
  historyTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  historyNewBtn: {
    minHeight: TouchTarget.minHeight,
    justifyContent: 'center',
  },
  historyNewLink: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  historyEmptyText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    paddingVertical: Spacing[2],
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    minHeight: TouchTarget.minHeight,
    paddingVertical: Spacing[2],
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: Spacing[2],
    backgroundColor: Palette.surfaceSubtle,
  },
  historyItemActive: {
    backgroundColor: Palette.infoBg,
    borderColor: Palette.infoBorder,
  },
  historyItemTitle: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Palette.text,
  },
  historyItemMeta: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    marginTop: 2,
  },
  chipsContainer: {
    backgroundColor: Palette.surface,
    paddingVertical: Spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
  },
  chipsScroll: {
    paddingHorizontal: Spacing[4],
    gap: Spacing[2],
  },
  chipButton: {
    minHeight: TouchTarget.minHeight,
    backgroundColor: Palette.infoBg,
    paddingHorizontal: Spacing[3],
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Palette.infoBorder,
  },
  chipText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Palette.primary,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    padding: Spacing[4],
    gap: Spacing[3],
    paddingBottom: Spacing[6],
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing[2],
  },
  messageRowUser: {
    justifyContent: 'flex-end',
  },
  messageRowBot: {
    justifyContent: 'flex-start',
  },
  botMsgAvatar: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  messageBubble: {
    maxWidth: '82%',
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[3],
  },
  bubbleUser: {
    backgroundColor: Palette.primary,
    borderBottomRightRadius: 4,
  },
  bubbleBot: {
    backgroundColor: Palette.surface,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  messageText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
  messageTextUser: {
    color: Palette.textInverse,
    fontWeight: '500',
  },
  messageTextBot: {
    color: Palette.text,
    fontWeight: '400',
  },
  actionWrap: {
    marginTop: Spacing[3],
    gap: Spacing[2],
  },
  actionButton: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing[3],
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPrimary: {
    backgroundColor: Palette.primary,
  },
  actionDanger: {
    backgroundColor: Palette.danger,
  },
  actionEmergency: {
    backgroundColor: Palette.dangerText,
  },
  actionButtonText: {
    fontFamily: FontFamily,
    color: Palette.textInverse,
    fontSize: FontSize.xs,
    fontWeight: '700',
  },
  timestampText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    marginTop: Spacing[1],
    alignSelf: 'flex-end',
  },
  timestampUser: {
    color: 'rgba(255, 255, 255, 0.8)',
  },
  timestampBot: {
    color: Palette.textSubtle,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[2],
    paddingVertical: Spacing[3],
  },
  typingText: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    color: Palette.textMuted,
    fontStyle: 'italic',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    paddingHorizontal: Spacing[4],
    paddingTop: Spacing[3],
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    gap: Spacing[2],
  },
  inputField: {
    flex: 1,
    minHeight: TouchTarget.minHeight,
    maxHeight: 110,
    fontFamily: FontFamily,
    fontSize: FontSize.base,
    color: Palette.text,
    backgroundColor: Palette.surfaceSubtle,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    borderWidth: 1,
    borderColor: Palette.borderStrong,
  },
  sendButton: {
    width: TouchTarget.minWidth,
    height: TouchTarget.minHeight,
    borderRadius: Radius.full,
    backgroundColor: Palette.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: Palette.border,
  },
});
