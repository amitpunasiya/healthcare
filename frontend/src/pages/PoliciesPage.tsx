import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  Shield,
  ShieldCheck,
  RefreshCw,
  Calendar,
  CreditCard,
  Home,
  UserCheck,
  Clock,
  Lock,
  MessageSquare,
  XCircle,
  CheckCircle2,
  Wallet,
  Award,
  FileCheck,
  AlertTriangle,
  Clipboard,
  Banknote,
  ChevronDown,
  ChevronUp,
  Search,
  Sparkles,
} from 'lucide-react';
import api from '../api/client';

interface PolicyItem {
  _id: string;
  audience: 'PATIENT' | 'PROVIDER' | 'LAB';
  slug: string;
  title: string;
  category: string;
  icon: string;
  summary: string;
  content: string;
  bulletPoints: string[];
  order: number;
  version: string;
  effectiveDate: string;
  lastUpdatedAt: string;
  isActive: boolean;
  requiresReacceptance: boolean;
  acceptance?: {
    isAccepted: boolean;
    acceptedVersion: string | null;
    acceptedAt: string | null;
    needsReacceptance: boolean;
  };
}

interface PolicySummary {
  audience: 'PATIENT' | 'PROVIDER' | 'LAB';
  totalPolicies: number;
  acceptedCount: number;
  unacceptedCount: number;
  pendingReacceptanceCount: number;
  needsReacceptance: boolean;
}

interface PoliciesPageProps {
  audience: 'PATIENT' | 'PROVIDER' | 'LAB';
}

const formatDate = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const renderPolicyIcon = (iconName: string, color = '#0284c7') => {
  const props = { size: 19, color };
  switch (iconName) {
    case 'x-circle':
      return <XCircle {...props} />;
    case 'refresh-cw':
      return <RefreshCw {...props} />;
    case 'calendar':
      return <Calendar {...props} />;
    case 'credit-card':
      return <CreditCard {...props} />;
    case 'home':
      return <Home {...props} />;
    case 'user-check':
      return <UserCheck {...props} />;
    case 'clock':
      return <Clock {...props} />;
    case 'lock':
      return <Lock {...props} />;
    case 'shield':
      return <Shield {...props} />;
    case 'message-square':
      return <MessageSquare {...props} />;
    case 'check-circle':
      return <CheckCircle2 {...props} />;
    case 'wallet':
      return <Wallet {...props} />;
    case 'award':
      return <Award {...props} />;
    case 'file-check':
      return <FileCheck {...props} />;
    case 'alert-triangle':
      return <AlertTriangle {...props} />;
    case 'clipboard':
      return <Clipboard {...props} />;
    case 'banknote':
      return <Banknote {...props} />;
    default:
      return <FileText {...props} />;
  }
};

export const PoliciesPage: React.FC<PoliciesPageProps> = ({ audience }) => {
  const navigate = useNavigate();
  const isPatient = audience === 'PATIENT';
  const isLab = audience === 'LAB';
  const backPath = isPatient ? '/customer/menu' : isLab ? '/lab/menu' : '/provider/menu';

  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [summary, setSummary] = useState<PolicySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [acceptingAll, setAcceptingAll] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadPolicies = async () => {
    setLoading(true);
    setError(null);
    try {
      const endpoint = isPatient ? '/policies/patient' : isLab ? '/policies/lab' : '/policies/provider';
      const res = await api.get(endpoint);
      if (res.data?.success) {
        const list: PolicyItem[] = res.data.policies || [];
        setPolicies(list);
        setSummary(res.data.summary || null);
        if (list.length > 0 && !expandedId) {
          setExpandedId(list[0]._id);
        }
      } else {
        setError('Unable to load policies right now.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load policies. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolicies();
  }, [audience]);

  const filteredPolicies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return policies;
    return policies.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        (p.bulletPoints || []).some((b) => b.toLowerCase().includes(q))
    );
  }, [policies, searchQuery]);

  const handleAcceptSingle = async (policyId: string) => {
    setAcceptingId(policyId);
    try {
      const res = await api.post(`/policies/${policyId}/accept`);
      if (res.data?.success) {
        setToast(res.data.message || 'Policy accepted.');
        await loadPolicies();
        setTimeout(() => setToast(null), 3500);
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to record policy acceptance.');
    } finally {
      setAcceptingId(null);
    }
  };

  const handleAcceptAll = async () => {
    setAcceptingAll(true);
    try {
      const res = await api.post('/policies/accept-all', { audience });
      if (res.data?.success) {
        setToast(res.data.message || 'All policies accepted.');
        await loadPolicies();
        setTimeout(() => setToast(null), 3500);
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to accept policies.');
    } finally {
      setAcceptingAll(false);
    }
  };

  const allAccepted = Boolean(summary && summary.totalPolicies > 0 && summary.unacceptedCount === 0);

  return (
    <div style={{ minHeight: '85vh', backgroundColor: '#f8fafc', padding: '1.5rem 1rem 4rem' }}>
      <div style={{ maxWidth: '880px', margin: '0 auto' }}>
        {/* Top Bar with Back to Profile */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '1.25rem',
          }}
        >
          <button
            type="button"
            data-testid="policies-back-to-profile"
            onClick={() => navigate(backPath)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '0.5rem 0.9rem',
              fontSize: '0.84rem',
              fontWeight: 700,
              color: '#0f172a',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
            }}
          >
            <ArrowLeft size={16} color="#0284c7" />
            Back to Profile
          </button>

          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 800,
              color: '#0369a1',
              backgroundColor: '#e0f2fe',
              border: '1px solid #bae6fd',
              padding: '0.32rem 0.75rem',
              borderRadius: '999px',
              letterSpacing: '0.03em',
            }}
          >
            VITLOJAS — Your Health, Our Care.
          </span>
        </div>

        {/* Hero Header Card */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #e2e8f0',
            padding: '1.5rem',
            marginBottom: '1.15rem',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.9rem', flex: 1, minWidth: '240px' }}>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)',
                }}
              >
                <ShieldCheck size={24} color="#ffffff" />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <h1
                    data-testid="policies-page-heading"
                    style={{ margin: 0, fontSize: '1.45rem', fontWeight: 900, color: '#0f172a' }}
                  >
                    {isPatient ? 'Patient Policies' : isLab ? 'Lab Owner Policies' : 'Provider Policies'}
                  </h1>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '0.18rem 0.55rem',
                      borderRadius: '999px',
                      backgroundColor: '#eff6ff',
                      color: '#1d4ed8',
                      border: '1px solid #bfdbfe',
                    }}
                  >
                    {policies.length} {policies.length === 1 ? 'Policy' : 'Policies'}
                  </span>
                </div>
                <p style={{ margin: '0.35rem 0 0', fontSize: '0.88rem', color: '#475569', lineHeight: 1.5 }}>
                  {isPatient
                    ? 'Clear, transparent rules for Vitlojas patients covering cancellations, refunds, rescheduling, home visits, safety, privacy, and dispute resolution.'
                    : isLab
                    ? 'Official Vitlojas diagnostic laboratory standards covering home sample collection, phlebotomist fleet management, cold chain protocols, pricing, digital reports, and settlements.'
                    : 'Official Vitlojas partner standards covering booking acceptance, cancellations, commissions, home visit safety, verification, completion, and cash settlements.'}
                </p>
              </div>
            </div>

            {summary && summary.totalPolicies > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.4rem' }}>
                {allAccepted ? (
                  <div
                    data-testid="policies-all-accepted-badge"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      backgroundColor: '#f0fdf4',
                      color: '#15803d',
                      border: '1px solid #bbf7d0',
                      padding: '0.45rem 0.85rem',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 800,
                    }}
                  >
                    <CheckCircle2 size={16} />
                    All {summary.totalPolicies} Policies Accepted
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="policies-accept-all-btn"
                    disabled={acceptingAll}
                    onClick={handleAcceptAll}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      backgroundColor: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      padding: '0.55rem 1rem',
                      borderRadius: '10px',
                      fontSize: '0.83rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      boxShadow: '0 3px 10px rgba(2, 132, 199, 0.25)',
                    }}
                  >
                    <CheckCircle2 size={16} />
                    {acceptingAll
                      ? 'Saving Acceptance...'
                      : `Accept All Policies (${summary.acceptedCount}/${summary.totalPolicies})`}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Search Filter */}
          <div style={{ position: 'relative', marginTop: '1.1rem' }}>
            <Search
              size={16}
              color="#64748b"
              style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${isPatient ? 'Patient' : 'Provider'} policies (e.g., cancellation, refund, safety)...`}
              style={{
                width: '100%',
                padding: '0.62rem 0.9rem 0.62rem 2.4rem',
                borderRadius: '11px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#f8fafc',
                fontSize: '0.87rem',
                color: '#0f172a',
                outline: 'none',
              }}
            />
          </div>
        </div>

        {/* Toast Feedback */}
        {toast && (
          <div
            data-testid="policies-toast"
            style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #86efac',
              color: '#166534',
              borderRadius: '12px',
              padding: '0.75rem 1rem',
              marginBottom: '1rem',
              fontSize: '0.86rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <CheckCircle2 size={17} />
            {toast}
          </div>
        )}

        {/* Re-Acceptance Required Banner */}
        {summary?.needsReacceptance && (
          <div
            data-testid="policies-reacceptance-banner"
            style={{
              backgroundColor: '#fffbeb',
              border: '1.5px solid #fcd34d',
              borderRadius: '14px',
              padding: '1rem 1.15rem',
              marginBottom: '1.15rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', flex: 1, minWidth: '220px' }}>
              <Sparkles size={20} color="#d97706" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#92400e' }}>
                  Updated Vitlojas Policies Require Your Confirmation
                </div>
                <div style={{ fontSize: '0.8rem', color: '#b45309', marginTop: '2px' }}>
                  {summary.pendingReacceptanceCount}{' '}
                  {summary.pendingReacceptanceCount === 1 ? 'policy has' : 'policies have'} been updated. Please review the changes and accept the updated terms.
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={acceptingAll}
              onClick={handleAcceptAll}
              style={{
                backgroundColor: '#d97706',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                padding: '0.5rem 0.95rem',
                fontSize: '0.82rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {acceptingAll ? 'Confirming...' : 'Review & Accept Updated Policies'}
            </button>
          </div>
        )}

        {/* Content Area */}
        {loading ? (
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              padding: '3rem 1.5rem',
              textAlign: 'center',
              color: '#64748b',
              fontSize: '0.9rem',
            }}
          >
            Loading Vitlojas {isPatient ? 'Patient' : 'Provider'} Policies...
          </div>
        ) : error ? (
          <div
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '14px',
              padding: '1.5rem',
              textAlign: 'center',
              color: '#991b1b',
            }}
          >
            <p style={{ margin: '0 0 0.75rem', fontWeight: 700 }}>{error}</p>
            <button type="button" onClick={loadPolicies} className="btn btn-primary btn-sm">
              Retry
            </button>
          </div>
        ) : filteredPolicies.length === 0 ? (
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
              padding: '2.5rem 1.5rem',
              textAlign: 'center',
              color: '#64748b',
            }}
          >
            No matching policies found for “{searchQuery}”.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {filteredPolicies.map((policy, index) => {
              const isExpanded = expandedId === policy._id;
              const isAccepted = Boolean(policy.acceptance?.isAccepted);
              const needsReaccept = Boolean(policy.acceptance?.needsReacceptance);

              return (
                <div
                  key={policy._id}
                  data-testid={`policy-card-${policy.slug}`}
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '16px',
                    border: needsReaccept
                      ? '1.5px solid #f59e0b'
                      : isExpanded
                      ? '1.5px solid #0284c7'
                      : '1px solid #e2e8f0',
                    boxShadow: isExpanded
                      ? '0 6px 20px rgba(2, 132, 199, 0.08)'
                      : '0 1px 4px rgba(15, 23, 42, 0.03)',
                    overflow: 'hidden',
                    transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                  }}
                >
                  {/* Expandable Header */}
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : policy._id)}
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      padding: '1.05rem 1.2rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.85rem',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '11px',
                          backgroundColor: isExpanded ? '#e0f2fe' : '#f1f5f9',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {renderPolicyIcon(policy.icon, isExpanded ? '#0284c7' : '#334155')}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b' }}>
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>
                            {policy.title}
                          </h2>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              color: '#0369a1',
                              backgroundColor: '#e0f2fe',
                              padding: '0.12rem 0.45rem',
                              borderRadius: '999px',
                            }}
                          >
                            v{policy.version}
                          </span>
                          {needsReaccept ? (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                color: '#b45309',
                                backgroundColor: '#fef3c7',
                                padding: '0.12rem 0.5rem',
                                borderRadius: '999px',
                              }}
                            >
                              Update Requires Acceptance
                            </span>
                          ) : isAccepted ? (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                color: '#15803d',
                                backgroundColor: '#dcfce7',
                                padding: '0.12rem 0.5rem',
                                borderRadius: '999px',
                              }}
                            >
                              Accepted
                            </span>
                          ) : null}
                        </div>
                        <p
                          style={{
                            margin: '0.28rem 0 0',
                            fontSize: '0.82rem',
                            color: '#64748b',
                            lineHeight: 1.4,
                          }}
                        >
                          {policy.summary}
                        </p>
                      </div>
                    </div>

                    <div style={{ flexShrink: 0, color: '#64748b' }}>
                      {isExpanded ? <ChevronUp size={20} color="#0284c7" /> : <ChevronDown size={20} />}
                    </div>
                  </button>

                  {/* Expanded Body */}
                  {isExpanded && (
                    <div
                      style={{
                        borderTop: '1px solid #f1f5f9',
                        padding: '1.1rem 1.25rem 1.25rem',
                        backgroundColor: '#fcfdff',
                      }}
                    >
                      {/* Effective Date & Last Updated Strip */}
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                          marginBottom: '0.9rem',
                          paddingBottom: '0.75rem',
                          borderBottom: '1px dashed #e2e8f0',
                          fontSize: '0.76rem',
                          color: '#475569',
                        }}
                      >
                        <span>
                          <strong>Effective Date:</strong> {formatDate(policy.effectiveDate)}
                        </span>
                        <span>•</span>
                        <span>
                          <strong>Last Updated:</strong> {formatDate(policy.lastUpdatedAt)}
                        </span>
                        <span>•</span>
                        <span>
                          <strong>Policy Version:</strong> v{policy.version}
                        </span>
                        {policy.acceptance?.acceptedAt && isAccepted && (
                          <>
                            <span>•</span>
                            <span style={{ color: '#15803d', fontWeight: 700 }}>
                              ✓ Accepted on {formatDate(policy.acceptance.acceptedAt)}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Plain-Language Explanation */}
                      <p style={{ margin: '0 0 0.85rem', fontSize: '0.9rem', color: '#1e293b', lineHeight: 1.65 }}>
                        {policy.content}
                      </p>

                      {/* Key Policy Rules Bullet List */}
                      {policy.bulletPoints && policy.bulletPoints.length > 0 && (
                        <ul
                          style={{
                            margin: 0,
                            paddingLeft: '1.2rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem',
                          }}
                        >
                          {policy.bulletPoints.map((point, idx) => (
                            <li
                              key={idx}
                              style={{
                                fontSize: '0.87rem',
                                color: '#334155',
                                lineHeight: 1.55,
                              }}
                            >
                              {point}
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Single Policy Accept CTA */}
                      <div
                        style={{
                          marginTop: '1.1rem',
                          paddingTop: '0.85rem',
                          borderTop: '1px solid #f1f5f9',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '0.65rem',
                        }}
                      >
                        <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                          Need clarification? Reach out anytime via{' '}
                          <button
                            type="button"
                            onClick={() => navigate(isPatient ? '/help-support' : '/provider/help-support')}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              color: '#0284c7',
                              fontWeight: 700,
                              cursor: 'pointer',
                              textDecoration: 'underline',
                            }}
                          >
                            Help &amp; Support
                          </button>
                          .
                        </span>

                        {!isAccepted && (
                          <button
                            type="button"
                            data-testid={`policy-accept-${policy.slug}`}
                            disabled={acceptingId === policy._id}
                            onClick={() => handleAcceptSingle(policy._id)}
                            style={{
                              backgroundColor: '#0284c7',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              padding: '0.42rem 0.85rem',
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            {acceptingId === policy._id ? 'Accepting...' : `Accept v${policy.version}`}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
