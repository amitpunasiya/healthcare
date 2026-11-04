import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  HelpCircle,
  Phone,
  Send,
  MessageSquare,
  AlertTriangle,
  ShieldCheck,
  CreditCard,
  Calendar,
  XCircle,
  ArrowRight,
  Sparkles,
  Bot,
  User,
  Clock,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  actions?: Array<{ type: string; label: string; payload?: any }>;
}

export const HelpSupportPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [supportPhone, setSupportPhone] = useState<string>('+918120966578');
  const [supportEmail, setSupportEmail] = useState<string>('support@vitlojas.com');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Namaste! 🙏 I am Vitlojas AI Support Assistant. How can I assist you with your home healthcare booking or specialist visit today?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Fetch support configuration
  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await api.get('/support/config');
        if (res.data?.success && res.data.config) {
          if (res.data.config.supportPhoneNumber) setSupportPhone(res.data.config.supportPhoneNumber);
          if (res.data.config.supportEmail) setSupportEmail(res.data.config.supportEmail);
        }
      } catch {
        // use default fallback
      }
    };
    fetchConfig();
  }, []);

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
      const res = await api.post('/support/chat', { message: query });
      if (res.data?.success) {
        const botMsg: ChatMessage = {
          id: `bot_${Date.now()}`,
          sender: 'bot',
          text: res.data.reply || 'Thank you for contacting Vitlojas. Our team is available 24/7.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actions: res.data.actions || [],
        };
        setMessages((prev) => [...prev, botMsg]);
      }
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `bot_${Date.now()}`,
        sender: 'bot',
        text: 'I am currently unable to reach the knowledge base. Please call our 24/7 support helpline directly.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actions: [{ type: 'CALL_SUPPORT', label: '📞 Call Support Helpline', payload: { number: supportPhone } }],
      };
      setMessages((prev) => [...prev, errorMsg]);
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
        navigate('/complaints', { state: action.payload });
        break;
      case 'VIEW_BOOKING':
        if (action.payload?.bookingId) {
          navigate(`/booking-live/${action.payload.bookingId}`);
        } else {
          navigate('/customer/bookings/current');
        }
        break;
      case 'PAY_NOW':
        if (action.payload?.bookingId) {
          navigate(`/booking-live/${action.payload.bookingId}`);
        }
        break;
      default:
        break;
    }
  };

  const QUICK_QUESTIONS = [
    { label: '📅 How to book a service', query: 'How do I book a home visit service?' },
    { label: '📍 Where is my provider / Booking status', query: 'Where is my provider and what is my booking status?' },
    { label: '❌ Cancellation & refund policy', query: 'What is your cancellation and refund policy?' },
    { label: '💳 Payment & billing questions', query: 'How does payment work? Do I pay upfront or after service?' },
    { label: '🛡️ Provider verification & safety', query: 'How are Vitlojas healthcare specialists verified?' },
    { label: '📝 Submit a complaint', query: 'How do I submit a complaint against a specialist?' },
  ];

  return (
    <div className="container" style={{ padding: '2.5rem 1.25rem', maxWidth: '820px' }}>
      {/* Top Header */}
      <div style={{ marginBottom: '1.75rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
          Help & Support
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
          24/7 dedicated patient assistance, automated query resolution, and live call desk
        </p>
      </div>

      {/* Direct Contact Banner */}
      <div
        style={{
          backgroundColor: '#f0fdf4',
          border: '1px solid #bbf7d0',
          borderRadius: '16px',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.75rem',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Phone size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.78rem', color: '#166534', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Vitlojas 24/7 Priority Support
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#14532d' }}>
              {supportPhone}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#15803d' }}>
              Email: <strong>{supportEmail}</strong> • Response within 15 minutes
            </div>
          </div>
        </div>

        <a
          href={`tel:${supportPhone}`}
          className="btn btn-primary"
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 800, backgroundColor: '#16a34a', borderColor: '#16a34a', padding: '0.65rem 1.25rem', borderRadius: '10px' }}
        >
          <Phone size={16} /> Call Support Now
        </a>
      </div>

      {/* Emergency Notice */}
      <div
        style={{
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '14px',
          padding: '0.85rem 1.15rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '1.75rem',
          fontSize: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#991b1b' }}>
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <span>
            <strong>Urgent Medical / Police Emergency?</strong> Vitlojas is not a substitute for national emergency response. Call 112 immediately.
          </span>
        </div>
        <a
          href="tel:112"
          className="btn btn-sm"
          style={{ backgroundColor: '#dc2626', color: 'white', fontWeight: 800, borderRadius: '8px' }}
        >
          🚨 Dial 112
        </a>
      </div>

      {/* Vitlojas AI Chatbot Box */}
      <div
        className="card"
        style={{
          borderRadius: '20px',
          padding: 0,
          border: '1px solid var(--border)',
          overflow: 'hidden',
          backgroundColor: 'white',
          boxShadow: '0 4px 16px rgba(0,0,0,0.04)',
        }}
      >
        {/* Chatbot Header */}
        <div
          style={{
            backgroundColor: '#0f172a',
            color: 'white',
            padding: '1rem 1.35rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bot size={20} color="white" />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                Vitlojas Support Bot <Sparkles size={14} color="#38bdf8" />
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                Verified FAQ & Booking Status Assistant
              </div>
            </div>
          </div>

          <span style={{ fontSize: '0.7rem', backgroundColor: '#1e293b', color: '#38bdf8', padding: '0.2rem 0.5rem', borderRadius: '6px', fontWeight: 700 }}>
            ● ONLINE
          </span>
        </div>

        {/* Quick Question Chips */}
        <div style={{ padding: '0.85rem 1.15rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: '0.4rem', overflowX: 'auto' }}>
          {QUICK_QUESTIONS.map((chip, idx) => (
            <button
              key={idx}
              onClick={() => handleSendMessage(chip.query)}
              disabled={sending}
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '0.35rem 0.75rem',
                borderRadius: '999px',
                border: '1px solid #cbd5e1',
                backgroundColor: 'white',
                color: '#334155',
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Messages Stream */}
        <div
          style={{
            padding: '1.25rem',
            minHeight: '340px',
            maxHeight: '440px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            backgroundColor: '#ffffff',
          }}
        >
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
                  maxWidth: '82%',
                  backgroundColor: m.sender === 'user' ? '#0284c7' : '#f1f5f9',
                  color: m.sender === 'user' ? 'white' : '#0f172a',
                  padding: '0.85rem 1.1rem',
                  borderRadius: m.sender === 'user' ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                  fontSize: '0.875rem',
                  lineHeight: '1.5',
                  whiteSpace: 'pre-line',
                }}
              >
                {m.text}

                {/* Interactive Action Buttons */}
                {m.actions && m.actions.length > 0 && (
                  <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {m.actions.map((act, aIdx) => (
                      <button
                        key={aIdx}
                        onClick={() => handleActionClick(act)}
                        style={{
                          textAlign: 'left',
                          padding: '0.45rem 0.8rem',
                          borderRadius: '8px',
                          border: '1px solid #0284c7',
                          backgroundColor: 'white',
                          color: '#0284c7',
                          fontWeight: 800,
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                        }}
                      >
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    fontSize: '0.65rem',
                    color: m.sender === 'user' ? '#bae6fd' : '#94a3b8',
                    marginTop: '0.35rem',
                    textAlign: 'right',
                  }}
                >
                  {m.timestamp}
                </div>
              </div>
            </div>
          ))}

          {sending && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#64748b', fontSize: '0.825rem' }}>
              <Bot size={16} color="#0284c7" />
              <span>Vitlojas assistant is typing...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.75rem 1.15rem',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
          }}
        >
          <input
            type="text"
            placeholder="Type your question or issue here..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={sending}
            className="form-input"
            style={{
              flex: 1,
              height: '42px',
              borderRadius: '999px',
              paddingLeft: '1.25rem',
              backgroundColor: 'white',
            }}
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            className="btn btn-primary"
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
};
export default HelpSupportPage;
