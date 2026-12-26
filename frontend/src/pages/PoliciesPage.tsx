import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clipboard,
  Clock,
  CreditCard,
  FileCheck,
  FileText,
  Home,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import api from '../api/client';
import { tokens } from '../theme/tokens';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  SkeletonCard,
  useToast,
} from '../components/ui';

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

const renderPolicyIcon = (iconName: string, color: string) => {
  const props = { size: 19, color, 'aria-hidden': true as const };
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
  const globalToast = useToast();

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

  const loadPolicies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const endpoint = isPatient ? '/policies/patient' : isLab ? '/policies/lab' : '/policies/provider';
      const res = await api.get(endpoint);
      if (res.data?.success) {
        const list: PolicyItem[] = res.data.policies || [];
        setPolicies(list);
        setSummary(res.data.summary || null);
        setExpandedId((prev) => prev || (list.length > 0 ? list[0]._id : null));
      } else {
        setError('Unable to load policies right now.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load policies. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [isPatient, isLab]);

  useEffect(() => {
    loadPolicies();
  }, [loadPolicies]);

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
        const msg = res.data.message || 'Policy accepted.';
        setToast(msg);
        globalToast.success(msg);
        await loadPolicies();
        setTimeout(() => setToast(null), 3500);
      }
    } catch (err: any) {
      globalToast.error(err?.response?.data?.message || 'Failed to record policy acceptance.');
    } finally {
      setAcceptingId(null);
    }
  };

  const handleAcceptAll = async () => {
    setAcceptingAll(true);
    try {
      const res = await api.post('/policies/accept-all', { audience });
      if (res.data?.success) {
        const msg = res.data.message || 'All policies accepted.';
        setToast(msg);
        globalToast.success(msg);
        await loadPolicies();
        setTimeout(() => setToast(null), 3500);
      }
    } catch (err: any) {
      globalToast.error(err?.response?.data?.message || 'Failed to accept policies.');
    } finally {
      setAcceptingAll(false);
    }
  };

  const allAccepted = Boolean(summary && summary.totalPolicies > 0 && summary.unacceptedCount === 0);
  const audienceLabel = isPatient ? 'Patient' : isLab ? 'Lab owner' : 'Provider';

  return (
    <div className="vit-page" style={{ maxWidth: '880px' }}>
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: tokens.spacing[3],
          marginBottom: tokens.spacing[4],
        }}
      >
        <Button
          type="button"
          variant="secondary"
          size="sm"
          data-testid="policies-back-to-profile"
          onClick={() => navigate(backPath)}
          leftIcon={<ArrowLeft size={16} aria-hidden="true" />}
        >
          Back to profile
        </Button>

        <Badge variant="neutral">{audienceLabel} standards</Badge>
      </div>

      {/* Overview & Search Card */}
      <Card padding="lg" style={{ marginBottom: tokens.spacing[4] }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: tokens.spacing[4],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[3], flex: 1, minWidth: '240px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: tokens.radius.lg,
                backgroundColor: tokens.colors.primaryLight,
                color: tokens.colors.primary,
                border: `1px solid ${tokens.colors.primaryBorder}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={22} aria-hidden="true" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                <h1 className="vit-h1" data-testid="policies-page-heading">
                  {isPatient ? 'Patient Policies' : isLab ? 'Lab Owner Policies' : 'Provider Policies'}
                </h1>
                <Badge variant="info">
                  {policies.length} {policies.length === 1 ? 'policy' : 'policies'}
                </Badge>
              </div>
              <p className="vit-subtitle" style={{ marginTop: tokens.spacing[1] }}>
                {isPatient
                  ? 'Clear rules covering cancellations, refunds, rescheduling, home visits, safety, privacy, and dispute resolution.'
                  : isLab
                  ? 'Official diagnostic laboratory standards covering home sample collection, phlebotomist fleet management, cold chain protocols, pricing, digital reports, and settlements.'
                  : 'Official partner standards covering booking acceptance, cancellations, commissions, home visit safety, verification, completion, and cash settlements.'}
              </p>
            </div>
          </div>

          {summary && summary.totalPolicies > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: tokens.spacing[2] }}>
              {allAccepted ? (
                <div data-testid="policies-all-accepted-badge">
                  <Badge variant="success">
                    All {summary.totalPolicies} policies accepted
                  </Badge>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  data-testid="policies-accept-all-btn"
                  loading={acceptingAll}
                  loadingText="Saving acceptance..."
                  onClick={handleAcceptAll}
                  leftIcon={<CheckCircle2 size={16} aria-hidden="true" />}
                >
                  Accept all ({summary.acceptedCount}/{summary.totalPolicies})
                </Button>
              )}
            </div>
          )}
        </div>

        <div style={{ marginTop: tokens.spacing[4] }}>
          <Input
            label="Search policies"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${isPatient ? 'patient' : isLab ? 'lab owner' : 'provider'} policies (e.g., cancellation, refund, safety)`}
            leftAdornment={<Search size={16} aria-hidden="true" />}
            rightAdornment={
              searchQuery ? (
                <button
                  type="button"
                  aria-label="Clear policy search"
                  onClick={() => setSearchQuery('')}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: tokens.spacing[1],
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: tokens.colors.textSubtle,
                    cursor: 'pointer',
                  }}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              ) : undefined
            }
          />
        </div>
      </Card>

      {/* Inline Status Confirmation */}
      {toast && (
        <div
          data-testid="policies-toast"
          role="status"
          style={{
            backgroundColor: tokens.colors.successBg,
            border: `1px solid ${tokens.colors.successBorder}`,
            color: tokens.colors.successText,
            borderRadius: tokens.radius.md,
            padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
            marginBottom: tokens.spacing[4],
            fontSize: tokens.fontSize.sm,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: tokens.spacing[2],
          }}
        >
          <CheckCircle2 size={17} aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {/* Re-Acceptance Required Banner */}
      {summary?.needsReacceptance && (
        <div
          data-testid="policies-reacceptance-banner"
          role="region"
          aria-label="Updated policies require confirmation"
          style={{
            backgroundColor: tokens.colors.warningBg,
            border: `1.5px solid ${tokens.colors.warningBorder}`,
            borderRadius: tokens.radius.lg,
            padding: tokens.spacing[4],
            marginBottom: tokens.spacing[4],
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: tokens.spacing[3],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], flex: 1, minWidth: '220px' }}>
            <AlertTriangle size={20} color={tokens.colors.warningText} style={{ flexShrink: 0 }} aria-hidden="true" />
            <div>
              <div
                style={{
                  fontSize: tokens.fontSize.sm,
                  fontWeight: 700,
                  color: tokens.colors.warningText,
                }}
              >
                Updated Vitlojas policies require your confirmation
              </div>
              <div
                style={{
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.warningText,
                  marginTop: '2px',
                }}
              >
                {summary.pendingReacceptanceCount}{' '}
                {summary.pendingReacceptanceCount === 1 ? 'policy has' : 'policies have'} been updated. Review the changes and accept the updated terms.
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={acceptingAll}
            loadingText="Confirming..."
            onClick={handleAcceptAll}
          >
            Review and accept updates
          </Button>
        </div>
      )}

      {/* Content Area */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : error ? (
        <EmptyState
          variant="error"
          title="Could not load policies"
          description={error}
          actionLabel="Try again"
          onAction={loadPolicies}
        />
      ) : filteredPolicies.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<Search size={24} aria-hidden="true" />}
          title="No matching policies found"
          description={`No policies matched "${searchQuery}".`}
          actionLabel={searchQuery ? 'Clear search' : undefined}
          onAction={searchQuery ? () => setSearchQuery('') : undefined}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          {filteredPolicies.map((policy, index) => {
            const isExpanded = expandedId === policy._id;
            const isAccepted = Boolean(policy.acceptance?.isAccepted);
            const needsReaccept = Boolean(policy.acceptance?.needsReacceptance);
            const panelId = `policy-panel-${policy.slug}`;

            return (
              <Card
                key={policy._id}
                padding="sm"
                data-testid={`policy-card-${policy.slug}`}
                style={{
                  padding: 0,
                  overflow: 'hidden',
                  borderColor: needsReaccept
                    ? tokens.colors.warningBorder
                    : isExpanded
                    ? tokens.colors.primaryBorder
                    : tokens.colors.border,
                  borderWidth: needsReaccept || isExpanded ? '1.5px' : '1px',
                }}
              >
                {/* Accordion Trigger */}
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={panelId}
                  onClick={() => setExpandedId(isExpanded ? null : policy._id)}
                  style={{
                    width: '100%',
                    minHeight: '56px',
                    background: 'none',
                    border: 'none',
                    padding: `${tokens.spacing[4]} ${tokens.spacing[4]}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: tokens.spacing[3],
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: tokens.radius.md,
                        backgroundColor: isExpanded ? tokens.colors.primaryLight : tokens.colors.surfaceSubtle,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {renderPolicyIcon(
                        policy.icon,
                        isExpanded ? tokens.colors.primary : tokens.colors.textSecondary
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: tokens.fontSize.xs,
                            fontWeight: 700,
                            color: tokens.colors.textSubtle,
                          }}
                        >
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <h2
                          style={{
                            margin: 0,
                            fontSize: tokens.fontSize.base,
                            fontWeight: 700,
                            color: tokens.colors.text,
                          }}
                        >
                          {policy.title}
                        </h2>
                        <Badge variant="info">v{policy.version}</Badge>
                        {needsReaccept ? (
                          <Badge variant="warning">Update requires acceptance</Badge>
                        ) : isAccepted ? (
                          <Badge variant="success">Accepted</Badge>
                        ) : null}
                      </div>
                      <p
                        style={{
                          margin: `${tokens.spacing[1]} 0 0`,
                          fontSize: tokens.fontSize.sm,
                          color: tokens.colors.textMuted,
                          lineHeight: 1.45,
                        }}
                      >
                        {policy.summary}
                      </p>
                    </div>
                  </div>

                  <div style={{ flexShrink: 0, color: tokens.colors.textSubtle }}>
                    {isExpanded ? (
                      <ChevronUp size={20} color={tokens.colors.primary} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={20} aria-hidden="true" />
                    )}
                  </div>
                </button>

                {/* Expanded Panel */}
                {isExpanded && (
                  <div
                    id={panelId}
                    style={{
                      borderTop: `1px solid ${tokens.colors.border}`,
                      padding: tokens.spacing[4],
                      backgroundColor: tokens.colors.surfaceSubtle,
                    }}
                  >
                    {/* Metadata Strip */}
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: tokens.spacing[3],
                        marginBottom: tokens.spacing[4],
                        paddingBottom: tokens.spacing[3],
                        borderBottom: `1px dashed ${tokens.colors.borderStrong}`,
                        fontSize: tokens.fontSize.xs,
                        color: tokens.colors.textMuted,
                      }}
                    >
                      <span>
                        <strong>Effective:</strong> {formatDate(policy.effectiveDate)}
                      </span>
                      <span>
                        <strong>Updated:</strong> {formatDate(policy.lastUpdatedAt)}
                      </span>
                      <span>
                        <strong>Version:</strong> v{policy.version}
                      </span>
                      {policy.acceptance?.acceptedAt && isAccepted && (
                        <span
                          style={{
                            color: tokens.colors.successText,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: tokens.spacing[1],
                          }}
                        >
                          <CheckCircle2 size={13} aria-hidden="true" />
                          Accepted on {formatDate(policy.acceptance.acceptedAt)}
                        </span>
                      )}
                    </div>

                    {/* Plain-Language Explanation */}
                    <p
                      style={{
                        margin: `0 0 ${tokens.spacing[3]}`,
                        fontSize: tokens.fontSize.base,
                        color: tokens.colors.text,
                        lineHeight: 1.65,
                      }}
                    >
                      {policy.content}
                    </p>

                    {/* Key Policy Rules Bullet List */}
                    {policy.bulletPoints && policy.bulletPoints.length > 0 && (
                      <ul
                        style={{
                          margin: 0,
                          paddingLeft: '1.25rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: tokens.spacing[2],
                        }}
                      >
                        {policy.bulletPoints.map((point, idx) => (
                          <li
                            key={idx}
                            style={{
                              fontSize: tokens.fontSize.sm,
                              color: tokens.colors.textSecondary,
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
                        marginTop: tokens.spacing[4],
                        paddingTop: tokens.spacing[3],
                        borderTop: `1px solid ${tokens.colors.border}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: tokens.spacing[3],
                      }}
                    >
                      <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                        Need clarification? Reach out via{' '}
                        <button
                          type="button"
                          onClick={() => navigate(isPatient ? '/help-support' : '/provider/help-support')}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: tokens.colors.primary,
                            fontWeight: 700,
                            cursor: 'pointer',
                            textDecoration: 'underline',
                            fontSize: 'inherit',
                          }}
                        >
                          Help and support
                        </button>
                        .
                      </span>

                      {!isAccepted && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          data-testid={`policy-accept-${policy.slug}`}
                          loading={acceptingId === policy._id}
                          loadingText="Accepting..."
                          onClick={() => handleAcceptSingle(policy._id)}
                        >
                          Accept v{policy.version}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PoliciesPage;
