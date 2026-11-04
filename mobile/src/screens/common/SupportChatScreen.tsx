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

interface ChatMessage {
  id: string;
  sender: 'USER' | 'BOT';
  text: string;
  timestamp: string;
  action?: {
    type: 'CALL_SUPPORT' | 'REPORT_PROVIDER' | 'VIEW_BOOKING' | 'PAY_NOW' | 'EMERGENCY_112';
    label: string;
    payload?: any;
  };
}

export const SupportChatScreen: React.FC<{ navigation: any; route: any }> = ({
  navigation,
  route,
}) => {
  const { user } = useAuth();
  const initialPrompt = route?.params?.initialPrompt || '';

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      sender: 'BOT',
      text: `Hello ${user?.fullName ? user.fullName.split(' ')[0] : 'there'}! 👋 I am your Vitlojas Assistant. How can I help you today?`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState(initialPrompt);
  const [isTyping, setIsTyping] = useState(false);
  const [supportPhone, setSupportPhone] = useState('+918120966578');

  const scrollViewRef = useRef<any>(null);

  useEffect(() => {
    fetchSupportPhone();
    if (initialPrompt && initialPrompt.trim().length > 0) {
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
      const res = await api.post('/support/chat', { message: messageText.trim() });
      if (res.data?.success) {
        const botMsg: ChatMessage = {
          id: `msg-${Date.now()}-bot`,
          sender: 'BOT',
          text: res.data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          action: res.data.action,
        };
        setMessages((prev) => [...prev, botMsg]);
      } else {
        throw new Error(res.data?.message || 'Chatbot service error');
      }
    } catch (err: any) {
      const fallbackMsg: ChatMessage = {
        id: `msg-${Date.now()}-err`,
        sender: 'BOT',
        text: "I'm having trouble retrieving details right now. Would you like to speak to our support desk directly?",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        action: {
          type: 'CALL_SUPPORT',
          label: '📞 Call Vitlojas Support',
        },
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsTyping(false);
      scrollToBottom();
    }
  };

  const handleActionClick = (action: ChatMessage['action']) => {
    if (!action) return;

    switch (action.type) {
      case 'CALL_SUPPORT': {
        const cleaned = supportPhone.replace(/[^0-9+]/g, '');
        Linking.openURL(`tel:${cleaned}`).catch(() => {
          Alert.alert('Helpline', `Please call: ${supportPhone}`);
        });
        break;
      }
      case 'REPORT_PROVIDER': {
        navigation.navigate('ReportIssue', {
          bookingId: action.payload?.bookingId,
          reportedUserId: action.payload?.providerId,
          reportedUserName: action.payload?.providerName,
          category: action.payload?.category,
          reportType: user?.role === 'PROVIDER' ? 'CUSTOMER_COMPLAINT' : 'PROVIDER_COMPLAINT',
        });
        break;
      }
      case 'PAY_NOW':
      case 'VIEW_BOOKING': {
        if (action.payload?.bookingId) {
          if (user?.role === 'PROVIDER') {
            navigation.navigate('ProviderBookingDetails', { bookingId: action.payload.bookingId });
          } else {
            navigation.navigate('MyBookingsTab', {
              screen: 'BookingDetail',
              params: { bookingId: action.payload.bookingId },
            });
          }
        }
        break;
      }
      case 'EMERGENCY_112': {
        Linking.openURL('tel:112');
        break;
      }
      default:
        break;
    }
  };

  const quickQuestions = [
    'My Booking',
    'Payment',
    'Cancel Booking',
    'Provider Problem',
    'Safety Issue',
    'Refund',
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
          <Text style={styles.headerTitle}>Vitlojas Assistant</Text>
          <View style={styles.onlineStatusRow}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineStatusText}>Online • Instant Help</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.callSupportBtn}
          onPress={() => {
            const cleaned = supportPhone.replace(/[^0-9+]/g, '');
            Linking.openURL(`tel:${cleaned}`).catch(() => {
              Alert.alert('Support Helpline', supportPhone);
            });
          }}
        >
          <Ionicons name="call" size={18} color="#16a34a" />
        </TouchableOpacity>
      </View>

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

                {/* Optional Action Button */}
                {msg.action && (
                  <View style={styles.actionWrap}>
                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        msg.action.type === 'REPORT_PROVIDER'
                          ? styles.actionDanger
                          : msg.action.type === 'EMERGENCY_112'
                          ? styles.actionEmergency
                          : styles.actionPrimary,
                      ]}
                      onPress={() => handleActionClick(msg.action)}
                    >
                      <Text style={styles.actionButtonText}>{msg.action.label}</Text>
                    </TouchableOpacity>
                  </View>
                )}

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
  callSupportBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#dcfce7',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bbf7d0',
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
