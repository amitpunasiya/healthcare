import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { Button, Card } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { Phone, Send, AlertTriangle, Bot } from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  actions?: Array<{ type: string; label: string; payload?: any }>;
}

const QUICK_QUESTIONS = [
  { label: 'Booking Status', query: 'Where is my provider and what is my booking status?' },
  { label: 'Payment & Refund', query: 'How does payment and refund work?' },
  { label: 'Lab Reports', query: 'How do I download my blood test lab reports?' },
  { label: 'Profile & Address', query: 'How do I update my profile, address or emergency contact?' },
  { label: 'Cancellation Policy', query: 'What is your cancellation and refund policy?' },
  { label: 'File a Complaint', query: 'How do I submit a complaint against a specialist?' },
];

export const HelpSupportPage: React.FC = () => {
  const navigate = useNavigate();

  const [supportPhone, setSupportPhone] = useState<string>('+918120966578');
  const [supportEmail, setSupportEmail] = useState<string>('support@vitlojas.com');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Hello, I am the Vitlojas Support Assistant. How can I assist you with your home healthcare booking, lab reports, payments, or customer account?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [chatSessions, setChatSessions] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length <= 1) return;
    const container = messagesEndRef.current?.parentElement;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages]);

  const fetchChatSessions = async () => {
    try {
      const res = await api.get('/support/chat/sessions');
      if (res.data?.success && Array.isArray(res.data.sessions)) {
        setChatSessions(res.data.sessions);
      }
    } catch {
      // non-blocking
    }
  };

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await api.get('/support/config');
        if (res.data?.success && res.data.config) {
          if (res.data.config.supportPhoneNumber) setSupportPhone(res.data.config.supportPhoneNumber);
          if (res.data.config.supportEmail) setSupportEmail(res.data.config.supportEmail);
        }
      } catch {
        // use fallback
      }
    };
    void fetchConfig();
    void fetchChatSessions();
  }, []);

  const handleStartNewChat = async () => {
    setShowHistory(false);
    setSessionId(null);
    setMessages([
      {
        id: `welcome_${Date.now()}`,
        sender: 'bot',
        text: 'Started a new Vitlojas Support conversation. How can I help you with bookings, lab reports, payments, or your account?',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    try {
      const res = await api.post('/support/chat/sessions', { title: 'Customer Support Chat' });
      if (res.data?.success && res.data.session?._id) {
        setSessionId(res.data.session._id);
        void fetchChatSessions();
      }
    } catch {
      // non-blocking
    }
  };

  const handleOpenSession = async (targetSessionId: string) => {
    setLoadingHistory(true);
    try {
      const res = await api.get(`/support/chat/sessions/${targetSessionId}`);
      if (res.data?.success && res.data.session) {
        setSessionId(res.data.session._id);
        const mapped: ChatMessage[] = (res.data.session.messages || []).map((m: any, idx: number) => ({
          id: m._id || `hist_${idx}`,
          sender: m.sender === 'USER' ? 'user' : 'bot',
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
      // non-blocking
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputText).trim();
    if (!query) return;

    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputText('');
    setSending(true);

    try {
      const res = await api.post('/support/chat', {
        message: query,
        sessionId: sessionId || undefined,
      });
      if (res.data?.success) {
        if (res.data.sessionId) setSessionId(res.data.sessionId);
        const botMsg: ChatMessage = {
          id: `bot_${Date.now()}`,
          sender: 'bot',
          text: res.data.reply || 'Thank you for contacting Vitlojas. Our team is available 24/7.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actions: res.data.actions || [],
        };
        setMessages((prev) => [...prev, botMsg]);
        void fetchChatSessions();
      }
    } catch {
      const errBotMsg: ChatMessage = {
        id: `bot_${Date.now()}`,
        sender: 'bot',
        text: 'Unable to reach the automated support desk right now. Please call our 24/7 support helpline directly.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actions: [{ type: 'CALL_SUPPORT', label: 'Call Support Helpline', payload: { number: supportPhone } }],
      };
      setMessages((prev) => [...prev, errBotMsg]);
    } finally {
      setSending(false);
    }
  };

  const handleActionClick = (action: { type: string; label: string; payload?: any }) => {
    switch (action.type) {
      case 'CALL_EMERGENCY':
        window.location.href = 'tel:112';
        break;
      case 'CALL_SUPPORT':
        window.location.href = `tel:${action.payload?.number || supportPhone}`;
        break;
      case 'REPORT_PROVIDER':
      case 'REPORT_SAFETY':
      case 'CREATE_TICKET':
        navigate('/complaints', { state: action.payload });
        break;
      case 'VIEW_BOOKING':
      case 'PAY_NOW':
        if (action.payload?.bookingId) {
          navigate(`/booking-live/${action.payload.bookingId}`);
        } else {
          navigate(action.type === 'PAY_NOW' ? '/payments' : '/customer/bookings/current');
        }
        break;
      case 'OPEN_REPORTS':
        navigate('/my-reports');
        break;
      case 'OPEN_PROFILE':
        navigate('/customer/profile');
        break;
      case 'BOOK_SERVICE':
        navigate('/book?mode=HOME_VISIT');
        break;
      default:
        break;
    }
  };

  return (
    <div className="vit-page vit-page--narrow" style={{ maxWidth: '840px' }}>
      <div className="vit-page-header">
        <h1 className="vit-h1">Help &amp; Support</h1>
        <p className="vit-subtitle">
          24/7 patient support helpline, automated query assistance, and dispute resolution
        </p>
      </div>

      {/* Direct Support Banner */}
      <Card
        padding="md"
        style={{
          backgroundColor: colors.successBg,
          borderColor: colors.successBorder,
          marginBottom: spacing[4],
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: spacing[3],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                color: colors.successText,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Phone size={20} strokeWidth={2} aria-hidden="true" />
            </div>
            <div>
              <div style={{ fontSize: fontSize.xs, color: colors.successText, fontWeight: 700, textTransform: 'uppercase' }}>
                Vitlojas 24/7 Priority Support
              </div>
              <div style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.text }}>
                {supportPhone}
              </div>
              <div style={{ fontSize: fontSize.xs, color: colors.successText }}>
                Email: <strong>{supportEmail}</strong> • Response within 15 minutes
              </div>
            </div>
          </div>

          <a
            href={`tel:${supportPhone}`}
            className="ui-btn ui-btn--primary ui-btn--sm"
            style={{ textDecoration: 'none' }}
          >
            <Phone size={15} strokeWidth={2} aria-hidden="true" />
            <span>Call Support</span>
          </a>
        </div>
      </Card>

      {/* Emergency Notice */}
      <Card
        padding="sm"
        style={{
          backgroundColor: colors.dangerBg,
          borderColor: colors.dangerBorder,
          marginBottom: spacing[6],
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: spacing[3],
            fontSize: fontSize.sm,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], color: colors.dangerText }}>
            <AlertTriangle size={18} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              <strong>Medical Emergency?</strong> Vitlojas is not a substitute for emergency services. Call 112 immediately.
            </span>
          </div>
          <a
            href="tel:112"
            className="ui-btn ui-btn--danger ui-btn--sm"
            style={{ textDecoration: 'none' }}
          >
            Dial 112
          </a>
        </div>
      </Card>

      {/* Support Chat Card */}
      <Card padding="sm" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            backgroundColor: colors.brandDark,
            color: colors.textInverse,
            padding: `${spacing[3]} ${spacing[4]}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: spacing[3],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[3] }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: radius.full,
                backgroundColor: colors.primary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Bot size={18} strokeWidth={2} color={colors.textInverse} aria-hidden="true" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: fontSize.sm }}>Vitlojas Support Assistant</div>
              <div style={{ fontSize: fontSize.xs, color: '#cbd5e1' }}>
                Verified FAQ &amp; booking status helper
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
            <Button type="button" variant="primary" size="sm" onClick={() => void handleStartNewChat()}>
              + New Chat
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowHistory(!showHistory);
                if (!showHistory) void fetchChatSessions();
              }}
              style={{ color: colors.textInverse, border: '1px solid rgba(255,255,255,0.25)' }}
            >
              History ({chatSessions.length})
            </Button>
          </div>
        </div>

        {/* History Drawer */}
        {showHistory ? (
          <div style={{ padding: spacing[4], backgroundColor: colors.surfaceSubtle, borderBottom: `1px solid ${colors.border}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing[2] }}>
              <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.text }}>Previous Conversations</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowHistory(false)}>
                Close
              </Button>
            </div>
            {loadingHistory ? (
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>Loading conversation...</div>
            ) : chatSessions.length === 0 ? (
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted }}>No previous conversations yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[2], maxHeight: '200px', overflowY: 'auto' }}>
                {chatSessions.map((s) => (
                  <button
                    key={s._id}
                    type="button"
                    onClick={() => void handleOpenSession(s._id)}
                    style={{
                      width: '100%',
                      minHeight: '44px',
                      textAlign: 'left',
                      backgroundColor: sessionId === s._id ? colors.primaryLight : colors.surface,
                      border: `1px solid ${sessionId === s._id ? colors.primaryBorder : colors.border}`,
                      borderRadius: radius.sm,
                      padding: `${spacing[2]} ${spacing[3]}`,
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: spacing[2] }}>
                      <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.text }}>{s.title}</span>
                      <span style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                        {new Date(s.lastMessageAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                    {s.lastMessagePreview ? (
                      <div
                        style={{
                          fontSize: fontSize.xs,
                          color: colors.textMuted,
                          marginTop: '2px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {s.lastMessagePreview}
                      </div>
                    ) : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* Quick Questions */}
        <div
          className="vit-pill-row"
          style={{
            padding: spacing[3],
            backgroundColor: colors.surfaceSubtle,
            borderBottom: `1px solid ${colors.border}`,
          }}
        >
          {QUICK_QUESTIONS.map((chip, idx) => (
            <Button
              key={idx}
              type="button"
              variant="secondary"
              size="sm"
              disabled={sending}
              onClick={() => void handleSendMessage(chip.query)}
            >
              {chip.label}
            </Button>
          ))}
        </div>

        {/* Message List */}
        <div
          style={{
            padding: spacing[4],
            minHeight: '320px',
            maxHeight: '420px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: spacing[3],
            backgroundColor: colors.surface,
          }}
        >
          {messages.map((m) => (
            <div key={m.id} style={{ display: 'flex', justifyContent: m.sender === 'user' ? 'flex-end' : 'flex-start' }}>
              <div
                style={{
                  maxWidth: '82%',
                  backgroundColor: m.sender === 'user' ? colors.primary : colors.surfaceSubtle,
                  color: m.sender === 'user' ? colors.textInverse : colors.text,
                  border: m.sender === 'user' ? 'none' : `1px solid ${colors.border}`,
                  padding: `${spacing[3]} ${spacing[4]}`,
                  borderRadius: radius.md,
                  fontSize: fontSize.sm,
                  lineHeight: 1.5,
                  whiteSpace: 'pre-line',
                }}
              >
                {m.text}

                {m.actions && m.actions.length > 0 ? (
                  <div style={{ marginTop: spacing[2], display: 'flex', flexDirection: 'column', gap: spacing[1] }}>
                    {m.actions.map((act, aIdx) => (
                      <Button
                        key={aIdx}
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleActionClick(act)}
                        style={{ justifyContent: 'flex-start' }}
                      >
                        {act.label}
                      </Button>
                    ))}
                  </div>
                ) : null}

                <div
                  style={{
                    fontSize: fontSize.xs,
                    color: m.sender === 'user' ? '#bae6fd' : colors.textMuted,
                    marginTop: spacing[1],
                    textAlign: 'right',
                  }}
                >
                  {m.timestamp}
                </div>
              </div>
            </div>
          ))}

          {sending ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], color: colors.textMuted, fontSize: fontSize.xs }}>
              <Bot size={15} strokeWidth={2} color={colors.primary} aria-hidden="true" />
              <span>Support assistant is replying...</span>
            </div>
          ) : null}

          <div ref={messagesEndRef} />
        </div>

        {/* Chat Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSendMessage();
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: spacing[2],
            padding: `${spacing[3]} ${spacing[4]}`,
            borderTop: `1px solid ${colors.border}`,
            backgroundColor: colors.surfaceSubtle,
          }}
        >
          <input
            type="text"
            aria-label="Ask a support question"
            placeholder="Type your question or issue here..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={sending}
            className="ui-input"
            style={{ flex: 1 }}
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={sending || !inputText.trim()}
            aria-label="Send message"
            title="Send message"
          >
            <Send size={16} strokeWidth={2} aria-hidden="true" />
          </Button>
        </form>
      </Card>
    </div>
  );
};

export default HelpSupportPage;
