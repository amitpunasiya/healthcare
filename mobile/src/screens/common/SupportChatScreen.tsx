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
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';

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
  const { user } = useAuth();
  const isProvider = String(user?.role || '').toUpperCase() === 'PROVIDER';
  const initialPrompt = route?.params?.initialPrompt || '';
  const initialSessionId = route?.params?.sessionId || null;

  const welcomeMessage = () =>
    isProvider
      ? `Namaste ${user?.fullName ? user.fullName.split(' ')[0] : 'Partner'}! 👋 I am Vitlojas Provider Assistant. Ask me about registration progress, document verification, bookings, ONLINE/OFFLINE availability, earnings, settlements, or bank details.`
      : `Namaste ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! 👋 I am Vitlojas Assistant. How can I help you with bookings, lab reports, payments, or your account today?`;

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
    } catch (_) {
      Alert.alert('Error', 'Unable to load previous conversation.');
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
    } catch (e) {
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
          actions: Array.isArray(res.data.actions) ? res.data.actions : res.data.action ? [res.data.action] : [],
        };
        setMessages((prev) => [...prev, botMsg]);
        fetchChatSessions();
      } else {
        throw new Error(res.data?.message || 'Chatbot service error');
      }
    } catch (err: any) {
      const fallbackMsg: ChatMessage = {
        id: `msg-${Date.now()}-err`,
        sender: 'BOT',
        text: "I'm having trouble retrieving details right now. Would you like to speak to our support desk directly?",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actions: [{ type: 'CALL_SUPPORT', label: '📞 Call Vitlojas Support' }],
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
          Alert.alert('Helpline', `Please call: ${supportPhone}`);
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
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 44 : 0}
    >
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textMain} />
        </TouchableOpacity>

        <View style={styles.botAvatar}>
          <Ionicons name="fitness" size={20} color="#ffffff" />
        </View>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>Vitlojas Assistant</Text>
          <View style={styles.onlineStatusRow}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineStatusText} numberOfLines={1}>
              {isProvider ? 'Partner Support • Online' : 'Online • Instant Help'}
            </Text>
          </View>
        </View>

        <View style={styles.headerActionsRow}>
          <TouchableOpacity
            style={styles.headerActionPill}
            onPress={handleStartNewChat}
            accessibilityLabel="Start New Chat"
          >
            <Ionicons name="add" size={14} color={Colors.primary} />
            <Text style={styles.headerActionPillText}>New</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.headerActionPill, showHistory && styles.headerActionPillActive]}
            onPress={() => {
              const next = !showHistory;
              setShowHistory(next);
              if (next) fetchChatSessions();
            }}
            accessibilityLabel="Previous Chat History"
          >
            <Ionicons
              name="time-outline"
              size={14}
              color={showHistory ? '#ffffff' : Colors.primary}
            />
            <Text
              style={[
                styles.headerActionPillText,
                showHistory && { color: '#ffffff' },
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
                Alert.alert('Support Helpline', supportPhone);
              });
            }}
          >
            <Ionicons name="call" size={17} color="#16a34a" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Previous Chat History Panel (User-Isolated) */}
      {showHistory && (
        <View style={styles.historyPanel}>
          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>Previous Chat History</Text>
            <TouchableOpacity onPress={handleStartNewChat}>
              <Text style={styles.historyNewLink}>+ Start New Chat</Text>
            </TouchableOpacity>
          </View>
          {loadingHistory ? (
            <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 10 }} />
          ) : chatSessions.length === 0 ? (
            <Text style={styles.historyEmptyText}>
              No previous chats yet. Send a message below to start a saved conversation.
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
                  >
                    <Ionicons
                      name="chatbubble-ellipses-outline"
                      size={16}
                      color={isActive ? Colors.primary : Colors.textMuted}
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
                    <Ionicons name="chevron-forward" size={15} color={Colors.textLight} />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}

      {/* Quick Topic Chips */}
      <View style={styles.chipsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {quickQuestions.map((q) => (
            <TouchableOpacity
              key={q}
              style={styles.chipButton}
              onPress={() => sendMessage(q)}
              disabled={isTyping}
            >
              <Text style={styles.chipText}>{q}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Messages Scroll View */}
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
                  <Ionicons name="fitness" size={14} color="#ffffff" />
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

                {/* Optional Action Buttons (supports both actions[] and legacy singular action) */}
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

        {/* Typing indicator */}
        {isTyping && (
          <View style={[styles.messageRow, styles.messageRowBot]}>
            <View style={styles.botMsgAvatar}>
              <Ionicons name="fitness" size={14} color="#ffffff" />
            </View>
            <View style={[styles.messageBubble, styles.bubbleBot, styles.typingBubble]}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.typingText}>Vitlojas Assistant is typing...</Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Input Box */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.inputField}
          placeholder="Type your question..."
          placeholderTextColor={Colors.textMuted}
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
        >
          <Ionicons
            name="send"
            size={18}
            color={!inputText.trim() || isTyping ? Colors.textLight : '#ffffff'}
          />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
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
  botAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textMain,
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
    borderRadius: 3.5,
    backgroundColor: '#16a34a',
  },
  onlineStatusText: {
    fontSize: 11,
    color: '#16a34a',
    fontWeight: '600',
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  headerActionPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  headerActionPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  callSupportBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#dcfce7',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  historyPanel: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  historyTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  historyNewLink: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
  },
  historyEmptyText: {
    fontSize: 12,
    color: Colors.textMuted,
    paddingVertical: 6,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginBottom: 6,
    backgroundColor: '#f8fafc',
  },
  historyItemActive: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
  },
  historyItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMain,
  },
  historyItemMeta: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  chipsContainer: {
    backgroundColor: '#ffffff',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  chipsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chipButton: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 20,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  messageRowUser: {
    justifyContent: 'flex-end',
  },
  messageRowBot: {
    justifyContent: 'flex-start',
  },
  botMsgAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  messageBubble: {
    maxWidth: '82%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleUser: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleBot: {
    backgroundColor: '#ffffff',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 1,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  messageTextUser: {
    color: '#ffffff',
    fontWeight: '500',
  },
  messageTextBot: {
    color: Colors.textMain,
    fontWeight: '400',
  },
  actionWrap: {
    marginTop: 10,
    gap: 6,
  },
  actionButton: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionPrimary: {
    backgroundColor: Colors.primary,
  },
  actionDanger: {
    backgroundColor: '#dc2626',
  },
  actionEmergency: {
    backgroundColor: '#991b1b',
  },
  actionButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  timestampText: {
    fontSize: 10,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  timestampUser: {
    color: 'rgba(255, 255, 255, 0.75)',
  },
  timestampBot: {
    color: Colors.textLight,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  typingText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontStyle: 'italic',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 10,
  },
  inputField: {
    flex: 1,
    maxHeight: 100,
    fontSize: 14,
    color: Colors.textMain,
    backgroundColor: '#f8fafc',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#e2e8f0',
  },
});
