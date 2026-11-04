import React, { useState, useEffect, useRef } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  HelpCircle,
  Phone,
  Send,
  Bot,
  User,
  ShieldCheck,
  CreditCard,
  Key,
  Calendar,
  AlertTriangle,
  RotateCw,
  ExternalLink,
  MessageSquare
} from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
}

export const ProviderHelpSupportPage: React.FC = () => {
  const { user } = useAuth();
  const [supportPhone, setSupportPhone] = useState<string>('+918120966578');
  const [supportEmail, setSupportEmail] = useState<string>('support@vitlojas.com');
  const [supportHours, setSupportHours] = useState<string>('24/7 Helpline Available');

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Namaste Partner! 🙏 Welcome to the CarePulse Healthcare Provider Help Center. I can assist you with booking requests, doorstep OTP verification, cash settlements, commission queries, and partner safety.',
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
        // Fallback already pre-set
      }
    };
    fetchConfig();
  }, []);

  // Quick FAQ Prompts
  const PROVIDER_FAQS = [
    {
      label: 'How do I receive & accept bookings?',
      answer: 'When a patient within your service radius requests a home visit, you receive a real-time notification alert. Navigate to "My Bookings" or "Dashboard" and tap "Accept Visit". Note: Your account must be in VERIFIED status to accept bookings.',
    },
    {
      label: 'How does Start OTP work?',
      answer: 'For your security, every patient is assigned a unique 4-digit Start OTP. When you arrive at the doorstep, ask the patient for this OTP and enter it in "Enter Start OTP" before starting the clinical session.',
    },
    {
      label: 'How does cash settlement work?',
      answer: 'For cash bookings, you collect the total gross payment from the patient at doorstep. In accordance with CarePulse 24-hour settlement rules, you remit CarePulse\'s fixed platform fee within 24 hours. Settling dues keeps your account in good standing.',
    },
    {
      label: 'How are platform charges calculated?',
      answer: 'CarePulse uses transparent category-wise pricing snapshots (e.g. fixed ₹100 platform fee for single physiotherapy sessions). Commission rates are locked at the time of booking and never deducted using arbitrary percentages.',
    },
    {
      label: 'How do I upload or re-upload documents?',
      answer: 'Go to "My Profile" > "Submitted Documents". Click "Upload" or "Re-upload" on any required document. Re-uploaded documents are audited by Vitlojas compliance administrators.',
    },
    {
      label: 'What should I do if a customer refuses to pay?',
      answer: 'Do not escalate in person. Open "Complaints" from your menu, select the booking, and file a "Customer refusing to pay" dispute. Our administrative team will investigate the audit logs and follow up.',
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

    // Check if query matches local provider FAQ first for instant honest response
    const matchingFaq = PROVIDER_FAQS.find((f) =>
      query.toLowerCase().includes(f.label.toLowerCase()) || f.label.toLowerCase().includes(query.toLowerCase())
    );

    try {
      let botResponse = '';
      const res = await api.post('/support/chat', { message: query });
      if (res.data?.success && res.data.reply) {
        botResponse = res.data.reply;
      } else if (matchingFaq) {
        botResponse = matchingFaq.answer;
      } else {
        botResponse =
          'Thank you for reaching out. Vitlojas Partner Operations team is available to assist you. You can also call support directly using the Call Support button above.';
      }

      const botMsg: ChatMessage = {
        id: `bot_${Date.now()}`,
        sender: 'bot',
        text: botResponse,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch {
      const fallbackReply = matchingFaq
        ? matchingFaq.answer
        : `Partner Support: For immediate assistance regarding active bookings or urgent queries, please call our 24/7 hotline at ${supportPhone}.`;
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
    <div className="container" style={{ maxWidth: '960px', margin: '0 auto', padding: '1.5rem 1rem 5rem' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Vitlojas Partner Portal • Support</span>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0f172a', margin: '0.2rem 0 0', letterSpacing: '-0.02em' }}>
            Provider Help Center
          </h1>
        </div>

        {/* SECTION B: CALL CAREPULSE SUPPORT BUTTON */}
        <a
          href={`tel:${supportPhone}`}
          className="btn btn-primary"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.6rem 1.25rem',
            fontSize: '0.9rem',
            fontWeight: 800,
            borderRadius: '12px',
            textDecoration: 'none',
            boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)',
          }}
        >
          <Phone size={17} /> Call Support ({supportPhone})
        </a>
      </div>

      {/* Support Hours Card */}
      <div
        style={{
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          padding: '1.15rem 1.4rem',
          marginBottom: '1.75rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
            Vitlojas Partner Operations Desk
          </div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
            Dedicated assistance for active visits, OTP verification, earnings reconciliation, and partner safety.
          </div>
        </div>
        <div style={{ fontSize: '0.8rem', color: '#0284c7', fontWeight: 700 }}>
          📞 {supportPhone} • ✉️ {supportEmail}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
        {/* SECTION A: SUPPORT CHATBOT */}
        <div className="card" style={{ padding: '1.25rem', borderRadius: '18px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', display: 'flex', flexDirection: 'column', height: '520px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bot size={18} color="#0284c7" />
            </div>
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>Vitlojas Support Bot</div>
              <div style={{ fontSize: '0.7rem', color: '#16a34a', fontWeight: 700 }}>● Online • Instant FAQ & Guidance</div>
            </div>
          </div>

          {/* Messages Container */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem 0', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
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
                    padding: '0.75rem 1rem',
                    borderRadius: m.sender === 'user' ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                    backgroundColor: m.sender === 'user' ? '#0284c7' : '#f8fafc',
                    color: m.sender === 'user' ? '#ffffff' : '#0f172a',
                    border: m.sender === 'user' ? 'none' : '1px solid #e2e8f0',
                    fontSize: '0.82rem',
                    lineHeight: 1.5,
                  }}
                >
                  <div>{m.text}</div>
                  <div
                    style={{
                      fontSize: '0.65rem',
                      marginTop: '0.35rem',
                      textAlign: 'right',
                      color: m.sender === 'user' ? 'rgba(255,255,255,0.75)' : '#94a3b8',
                    }}
                  >
                    {m.timestamp}
                  </div>
                </div>
              </div>
            ))}
            {sending && (
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <div style={{ padding: '0.5rem 0.85rem', backgroundColor: '#f8fafc', borderRadius: '12px', fontSize: '0.75rem', color: '#64748b' }}>
                  Vitlojas Assistant is typing...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Box */}
          <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem', display: 'flex', gap: '0.45rem' }}>
            <input
              type="text"
              placeholder="Ask a question about OTP, earnings, cash rules..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              className="form-input"
              style={{ flex: 1, borderRadius: '10px', fontSize: '0.82rem' }}
            />
            <button
              onClick={() => handleSendMessage()}
              disabled={sending || !inputText.trim()}
              className="btn btn-primary"
              style={{ borderRadius: '10px', padding: '0.55rem 0.85rem' }}
            >
              <Send size={15} />
            </button>
          </div>
        </div>

        {/* FREQUENTLY ASKED TOPICS */}
        <div className="card" style={{ padding: '1.25rem', borderRadius: '18px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', overflowY: 'auto', height: '520px' }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.85rem' }}>
            Popular Provider Questions
          </h3>
          <p style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '1rem' }}>
            Tap any question to receive an immediate answer in chat:
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {PROVIDER_FAQS.map((faq, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(faq.label)}
                style={{
                  textAlign: 'left',
                  padding: '0.75rem 0.95rem',
                  borderRadius: '12px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  color: '#0f172a',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'background 0.15s ease',
                  lineHeight: 1.4,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#e0f2fe')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
              >
                ❓ {faq.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
