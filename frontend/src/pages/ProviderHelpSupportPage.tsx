import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  HelpCircle,
  History,
  Mail,
  Phone,
  Plus,
  Send,
} from 'lucide-react';
import api from '../api/client';
import { tokens } from '../theme/tokens';
import { Badge, Button, Card } from '../components/ui';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  actions?: Array<{ type: string; label: string; payload?: any }>;
}

export const ProviderHelpSupportPage: React.FC = () => {
  const navigate = useNavigate();
  const [supportPhone, setSupportPhone] = useState<string>('+918120966578');
  const [supportEmail, setSupportEmail] = useState<string>('support@vitlojas.com');
  const [supportHours, setSupportHours] = useState<string>('24/7 Helpline Available');

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Welcome to the Vitlojas Partner Help Center. I can assist you with registration progress, document verification, booking requests, ONLINE/OFFLINE availability, doorstep OTP verification, earnings, settlements, bank details, and partner safety.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [chatSessions, setChatSessions] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [loadingHistory] = useState(false);
  const [loadingHistoryItem, setLoadingHistoryItem] = useState(false);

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
    } catch (_) {}
  };

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await api.get('/support/config');
        if (res.data?.success && res.data.config) {
          if (res.data.config.supportPhoneNumber) setSupportPhone(res.data.config.supportPhoneNumber);
          if (res.data.config.supportEmail) setSupportEmail(res.data.config.supportEmail);
          if (res.data.config.supportHours) setSupportHours(res.data.config.supportHours);
        }
      } catch {
        // fallback pre-set
      }
    };
    fetchConfig();
    fetchChatSessions();
  }, []);

  const handleStartNewChat = async () => {
    setShowHistory(false);
    setSessionId(null);
    setMessages([
      {
        id: `welcome_${Date.now()}`,
        sender: 'bot',
        text: 'Started a new Partner Support conversation. Ask about registration, document verification, bookings, earnings, settlements, or bank details.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    try {
      const res = await api.post('/support/chat/sessions', { title: 'Provider Support Chat' });
      if (res.data?.success && res.data.session?._id) {
        setSessionId(res.data.session._id);
        fetchChatSessions();
      }
    } catch (_) {}
  };

  const handleOpenSession = async (targetSessionId: string) => {
    setLoadingHistoryItem(true);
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
    } catch (_) {}
    finally {
      setLoadingHistoryItem(false);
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
      case 'OPEN_REGISTRATION':
        navigate('/provider/complete-registration');
        break;
      case 'OPEN_EARNINGS':
        navigate('/provider/earnings');
        break;
      case 'OPEN_PROFILE':
        navigate('/provider/profile');
        break;
      case 'OPEN_DASHBOARD':
        navigate('/provider/dashboard');
        break;
      case 'REPORT_PROVIDER':
      case 'REPORT_SAFETY':
      case 'CREATE_TICKET':
        navigate('/provider/complaints');
        break;
      case 'VIEW_BOOKING':
        navigate('/provider/bookings');
        break;
      default:
        break;
    }
  };

  const PROVIDER_FAQS = [
    {
      label: 'How do I check registration and document verification?',
      answer: 'Open Profile → Registration Progress to see your completion percentage, missing fields, and document review status.',
    },
    {
      label: 'How do I receive and accept bookings?',
      answer: 'Turn your ONLINE/OFFLINE toggle ON on the Provider Dashboard. When a patient within your 5 km radius requests a home visit, tap "Accept". Your account must be VERIFIED by Admin.',
    },
    {
      label: 'How does Start OTP work?',
      answer: 'Every patient is assigned a unique 4-digit Start OTP. Ask the patient for this code upon arrival and enter it before starting the clinical session.',
    },
    {
      label: 'How do cash settlements and earnings work?',
      answer: 'For cash bookings, you collect the gross payment from the patient at the doorstep and remit the fixed platform charge within 24 hours.',
    },
    {
      label: 'How do I update my Bank Details?',
      answer: 'Go to Profile → Bank Details or Registration Progress (Step 4) to add or update your payout bank account.',
    },
    {
      label: 'What should I do if a customer refuses to pay?',
      answer: 'Do not escalate in person. Open Complaints from your menu, select the booking, and file a dispute for Operations review.',
    },
  ];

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

    const matchingFaq = PROVIDER_FAQS.find(
      (f) =>
        query.toLowerCase().includes(f.label.toLowerCase()) ||
        f.label.toLowerCase().includes(query.toLowerCase())
    );

    try {
      let botResponse = '';
      let botActions: Array<{ type: string; label: string; payload?: any }> = [];
      const res = await api.post('/support/chat', {
        message: query,
        sessionId: sessionId || undefined,
      });
      if (res.data?.success && res.data.reply) {
        if (res.data.sessionId) setSessionId(res.data.sessionId);
        botResponse = res.data.reply;
        botActions = res.data.actions || [];
        fetchChatSessions();
      } else if (matchingFaq) {
        botResponse = matchingFaq.answer;
      } else {
        botResponse =
          'Thank you for reaching out. Vitlojas Partner Operations team is available to assist you. You can also call support directly.';
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `bot_${Date.now()}`,
          sender: 'bot',
          text: botResponse,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actions: botActions,
        },
      ]);
    } catch {
      const fallbackReply = matchingFaq
        ? matchingFaq.answer
        : `Partner Support: For urgent queries, please call our support helpline at ${supportPhone}.`;
      setMessages((prev) => [
        ...prev,
        {
          id: `bot_${Date.now()}`,
          sender: 'bot',
          text: fallbackReply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="vit-page" style={{ maxWidth: '1040px' }}>
      {/* Header */}
      <div
        className="vit-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[3],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3] }}>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Back to provider menu"
            onClick={() => navigate('/provider/menu')}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <div className="vit-eyebrow">Vitlojas partner support</div>
            <h1 className="vit-h1">Provider Help Center</h1>
          </div>
        </div>

        <a
          href={`tel:${supportPhone}`}
          className="ui-btn ui-btn--primary ui-btn--md"
          style={{ textDecoration: 'none' }}
        >
          <Phone size={16} aria-hidden="true" />
          <span>Call support ({supportPhone})</span>
        </a>
      </div>

      {/* Operations Desk Strip */}
      <Card
        padding="md"
        style={{
          backgroundColor: tokens.colors.surfaceSubtle,
          marginBottom: tokens.spacing[6],
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[4],
        }}
      >
        <div>
          <div style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text }}>
            Vitlojas Partner Operations Desk
          </div>
          <div style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted, marginTop: '2px' }}>
            Dedicated assistance for active visits, OTP verification, earnings reconciliation, and partner safety ({supportHours}).
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[4], flexWrap: 'wrap', fontSize: tokens.fontSize.sm, fontWeight: 600 }}>
          <a
            href={`tel:${supportPhone}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1], color: tokens.colors.primary, textDecoration: 'none' }}
          >
            <Phone size={15} aria-hidden="true" /> {supportPhone}
          </a>
          <a
            href={`mailto:${supportEmail}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing[1], color: tokens.colors.primary, textDecoration: 'none' }}
          >
            <Mail size={15} aria-hidden="true" /> {supportEmail}
          </a>
        </div>
      </Card>

      {/* Main Split Grid */}
      <div className="vit-grid vit-grid--2" style={{ alignItems: 'stretch' }}>
        {/* Chat Panel */}
        <Card
          padding="md"
          style={{
            display: 'flex',
            flexDirection: 'column',
            minHeight: '540px',
            maxHeight: '620px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: tokens.spacing[2],
              marginBottom: tokens.spacing[3],
              paddingBottom: tokens.spacing[3],
              borderBottom: `1px solid ${tokens.colors.border}`,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: tokens.radius.full,
                  backgroundColor: tokens.colors.primaryLight,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Bot size={18} color={tokens.colors.primary} aria-hidden="true" />
              </div>
              <div>
                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text }}>
                  Vitlojas Partner Assistant
                </div>
                <div style={{ marginTop: '2px' }}>
                  <Badge variant="success" hideIcon icon={<CheckCircle2 size={11} aria-hidden="true" />}>
                    Online
                  </Badge>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleStartNewChat}
                leftIcon={<Plus size={14} aria-hidden="true" />}
              >
                New chat
              </Button>
              <Button
                type="button"
                variant={showHistory ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => {
                  setShowHistory(!showHistory);
                  if (!showHistory) fetchChatSessions();
                }}
                leftIcon={<History size={14} aria-hidden="true" />}
              >
                History ({chatSessions.length})
              </Button>
            </div>
          </div>

          {showHistory && (
            <div
              style={{
                backgroundColor: tokens.colors.surfaceSubtle,
                border: `1px solid ${tokens.colors.border}`,
                borderRadius: tokens.radius.md,
                padding: tokens.spacing[3],
                marginBottom: tokens.spacing[3],
                maxHeight: '160px',
                overflowY: 'auto',
              }}
            >
              <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.text, marginBottom: tokens.spacing[2] }}>
                Previous partner conversations
              </div>
              {loadingHistory || loadingHistoryItem ? (
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Loading conversation...</div>
              ) : chatSessions.length === 0 ? (
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>No previous conversations yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[1] }}>
                  {chatSessions.map((s) => (
                    <button
                      key={s._id}
                      type="button"
                      onClick={() => handleOpenSession(s._id)}
                      style={{
                        textAlign: 'left',
                        minHeight: '44px',
                        backgroundColor: sessionId === s._id ? tokens.colors.primaryLight : tokens.colors.surface,
                        border: `1px solid ${sessionId === s._id ? tokens.colors.primaryBorder : tokens.colors.border}`,
                        borderRadius: tokens.radius.sm,
                        padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.text }}>
                        {s.title}
                      </div>
                      {s.lastMessagePreview && (
                        <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {s.lastMessagePreview}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: `${tokens.spacing[2]} 0`, display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: m.sender === 'user' ? 'flex-end' : 'flex-start',
                }}
              >
                <div
                  style={{
                    maxWidth: '85%',
                    padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
                    borderRadius: tokens.radius.md,
                    backgroundColor: m.sender === 'user' ? tokens.colors.primary : tokens.colors.surfaceSubtle,
                    color: m.sender === 'user' ? tokens.colors.textInverse : tokens.colors.text,
                    border: m.sender === 'user' ? 'none' : `1px solid ${tokens.colors.border}`,
                    fontSize: tokens.fontSize.sm,
                    lineHeight: 1.55,
                    whiteSpace: 'pre-line',
                  }}
                >
                  <div>{m.text}</div>
                  {m.actions && m.actions.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2], marginTop: tokens.spacing[2] }}>
                      {m.actions.map((act, aIdx) => (
                        <Button
                          key={aIdx}
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleActionClick(act)}
                        >
                          {act.label}
                        </Button>
                      ))}
                    </div>
                  )}
                  <div
                    style={{
                      fontSize: tokens.fontSize.xs,
                      marginTop: tokens.spacing[1],
                      textAlign: 'right',
                      opacity: 0.78,
                    }}
                  >
                    {m.timestamp}
                  </div>
                </div>
              </div>
            ))}
            {sending && (
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <div
                  style={{
                    padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                    backgroundColor: tokens.colors.surfaceSubtle,
                    borderRadius: tokens.radius.md,
                    fontSize: tokens.fontSize.xs,
                    color: tokens.colors.textMuted,
                  }}
                >
                  Partner assistant is typing...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            style={{
              borderTop: `1px solid ${tokens.colors.border}`,
              paddingTop: tokens.spacing[3],
              display: 'flex',
              gap: tokens.spacing[2],
              alignItems: 'center',
            }}
          >
            <input
              type="text"
              aria-label="Ask a provider support question"
              placeholder="Ask about OTP, earnings, cash settlements..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="ui-input"
              style={{ flex: 1 }}
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={sending || !inputText.trim()}
              aria-label="Send message"
              leftIcon={<Send size={16} aria-hidden="true" />}
            >
              Send
            </Button>
          </form>
        </Card>

        {/* FAQs Panel */}
        <Card padding="md" style={{ display: 'flex', flexDirection: 'column', maxHeight: '620px' }}>
          <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[1] }}>
            Popular provider questions
          </h2>
          <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted, margin: `0 0 ${tokens.spacing[4]}` }}>
            Select a topic to ask the assistant immediately:
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2], overflowY: 'auto' }}>
            {PROVIDER_FAQS.map((faq, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(faq.label)}
                style={{
                  textAlign: 'left',
                  minHeight: '44px',
                  padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
                  borderRadius: tokens.radius.md,
                  backgroundColor: tokens.colors.surfaceSubtle,
                  border: `1px solid ${tokens.colors.border}`,
                  color: tokens.colors.text,
                  fontSize: tokens.fontSize.sm,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: tokens.spacing[2],
                  lineHeight: 1.4,
                }}
              >
                <HelpCircle size={16} color={tokens.colors.primary} style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>{faq.label}</span>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default ProviderHelpSupportPage;
