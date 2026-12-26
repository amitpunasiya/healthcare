import React, { useEffect, useMemo, useRef, useState } from 'react';
import adminApi from '../api/adminClient';
import {
  FileText,
  PlusCircle,
  Edit3,
  Eye,
  Search,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
  BarChart2,
  Layers,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  Table,
  TableColumn,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import { tokens } from '../theme/tokens';

interface PolicyRecord {
  _id: string;
  audience: 'PATIENT' | 'PROVIDER' | 'LAB' | 'ALL';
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
  currentVersionAcceptances?: number;
  lastAcceptedAt?: string | null;
}

interface AcceptanceSummary {
  totalAcceptances: number;
  customerAcceptanceRecords: number;
  providerAcceptanceRecords: number;
  labAcceptanceRecords: number;
  uniqueCustomersAccepted: number;
  uniqueProvidersAccepted: number;
  uniqueLabsAccepted: number;
  totalRegisteredCustomers: number;
  totalRegisteredProviders: number;
  totalRegisteredLabs: number;
  pendingCustomers: number;
  pendingProviders: number;
  pendingLabs: number;
}

interface PolicyStat {
  policyId: string;
  policyTitle: string;
  policySlug: string;
  policyVersion: string;
  audience: string;
  totalAccepted: number;
  lastAcceptedAt: string;
}

interface AuditRecord {
  _id: string;
  userId: string;
  userFullName: string;
  userPhone: string;
  userEmail: string;
  userCarePulseId: string;
  role: string;
  audience: string;
  policyId: string;
  policyTitle: string;
  policySlug: string;
  policyVersion: string;
  status: string;
  effectiveDate: string;
  acceptedAt: string;
}

export const PolicyManagementPage: React.FC = () => {
  const toast = useToast();
  const policyFormRef = useRef<HTMLFormElement>(null);

  const [activeTab, setActiveTab] = useState<'POLICIES' | 'AUDIT_REPORT'>('POLICIES');
  const [policies, setPolicies] = useState<PolicyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [audienceFilter, setAudienceFilter] = useState<'ALL' | 'PATIENT' | 'PROVIDER' | 'LAB'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<PolicyRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [formAudience, setFormAudience] = useState<'PATIENT' | 'PROVIDER' | 'LAB' | 'ALL'>('PATIENT');
  const [formTitle, setFormTitle] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formCategory, setFormCategory] = useState('GENERAL');
  const [formIcon, setFormIcon] = useState('file-text');
  const [formSummary, setFormSummary] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formBulletPoints, setFormBulletPoints] = useState('');
  const [formOrder, setFormOrder] = useState<number>(1);
  const [formVersion, setFormVersion] = useState('1.0');
  const [formEffectiveDate, setFormEffectiveDate] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [formRequiresReacceptance, setFormRequiresReacceptance] = useState(false);

  const [previewPolicy, setPreviewPolicy] = useState<PolicyRecord | null>(null);

  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSummary, setReportSummary] = useState<AcceptanceSummary | null>(null);
  const [policyStats, setPolicyStats] = useState<PolicyStat[]>([]);
  const [auditTrail, setAuditTrail] = useState<AuditRecord[]>([]);
  const [reportRoleFilter, setReportRoleFilter] = useState<string>('ALL');
  const [reportSearch, setReportSearch] = useState<string>('');
  const [reportPage, setReportPage] = useState<number>(1);
  const [reportTotalPages, setReportTotalPages] = useState<number>(1);

  const fetchPolicies = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.get('/policies/admin');
      if (res.data?.success) {
        setPolicies(res.data.policies || []);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to load policies.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const fetchAcceptanceReport = async () => {
    setReportLoading(true);
    setReportError(null);
    try {
      const params: any = {
        page: reportPage,
        limit: 25,
      };
      if (reportRoleFilter !== 'ALL') params.role = reportRoleFilter;
      if (reportSearch.trim()) params.search = reportSearch.trim();

      const res = await adminApi.get('/policies/admin/acceptance-report', { params });
      if (res.data?.success) {
        setReportSummary(res.data.summary);
        setPolicyStats(res.data.policyStats || []);
        setAuditTrail(res.data.auditTrail || []);
        setReportTotalPages(res.data.pagination?.totalPages || 1);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to load policy acceptance report.';
      setReportError(msg);
      toast.error(msg);
    } finally {
      setReportLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  useEffect(() => {
    if (activeTab === 'AUDIT_REPORT') {
      fetchAcceptanceReport();
    }
  }, [activeTab, reportRoleFilter, reportPage]);

  const openCreateModal = () => {
    setEditingPolicy(null);
    setFormErrors({});
    setFormAudience(
      audienceFilter === 'PROVIDER' ? 'PROVIDER' : audienceFilter === 'LAB' ? 'LAB' : 'PATIENT'
    );
    setFormTitle('');
    setFormSlug('');
    setFormCategory('GENERAL');
    setFormIcon('file-text');
    setFormSummary('');
    setFormContent('');
    setFormBulletPoints('');
    setFormOrder(policies.length + 1);
    setFormVersion('1.0');
    setFormEffectiveDate(new Date().toISOString().split('T')[0]);
    setFormIsActive(true);
    setFormRequiresReacceptance(false);
    setIsModalOpen(true);
  };

  const openEditModal = (p: PolicyRecord) => {
    setEditingPolicy(p);
    setFormErrors({});
    setFormAudience(p.audience);
    setFormTitle(p.title);
    setFormSlug(p.slug);
    setFormCategory(p.category || 'GENERAL');
    setFormIcon(p.icon || 'file-text');
    setFormSummary(p.summary || '');
    setFormContent(p.content || '');
    setFormBulletPoints((p.bulletPoints || []).join('\n'));
    setFormOrder(p.order || 1);
    setFormVersion(p.version || '1.0');
    setFormEffectiveDate(
      p.effectiveDate
        ? new Date(p.effectiveDate).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0]
    );
    setFormIsActive(p.isActive);
    setFormRequiresReacceptance(p.requiresReacceptance || false);
    setIsModalOpen(true);
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrs: Record<string, string> = {};
    if (!formCategory.trim()) nextErrs.formCategory = 'Category is required.';
    if (!formTitle.trim()) nextErrs.formTitle = 'Policy Title is required.';
    if (!formSlug.trim() && editingPolicy) nextErrs.formSlug = 'Policy Slug is required.';
    if (!formSummary.trim()) nextErrs.formSummary = 'Policy Summary is required.';
    if (!formContent.trim()) nextErrs.formContent = 'Full Policy Content is required.';
    if (!formVersion.trim()) nextErrs.formVersion = 'Version is required.';
    setFormErrors(nextErrs);

    if (Object.keys(nextErrs).length > 0) {
      window.setTimeout(
        () =>
          focusFirstInvalidField(policyFormRef.current, [
            'formCategory',
            'formTitle',
            'formSummary',
            'formContent',
            'formVersion',
          ]),
        0
      );
      return;
    }

    setSaving(true);
    try {
      const bulletList = formBulletPoints
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      const resolvedSlug =
        formSlug.trim() ||
        formTitle
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');

      const payload = {
        audience: formAudience,
        title: formTitle.trim(),
        slug: resolvedSlug,
        category: formCategory.trim(),
        icon: formIcon,
        summary: formSummary.trim(),
        content: formContent.trim(),
        bulletPoints: bulletList,
        order: Number(formOrder) || 1,
        version: formVersion.trim(),
        effectiveDate: formEffectiveDate
          ? new Date(formEffectiveDate).toISOString()
          : new Date().toISOString(),
        isActive: formIsActive,
        requiresReacceptance: formRequiresReacceptance,
      };

      if (editingPolicy) {
        const res = await adminApi.put(`/policies/admin/${editingPolicy._id}`, payload);
        if (res.data?.success) {
          toast.success(res.data.message || 'Policy updated successfully.');
          setIsModalOpen(false);
          await fetchPolicies();
        }
      } else {
        const res = await adminApi.post('/policies/admin', payload);
        if (res.data?.success) {
          toast.success(res.data.message || 'Policy created and published.');
          setIsModalOpen(false);
          await fetchPolicies();
        }
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save policy.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (policy: PolicyRecord) => {
    try {
      const res = await adminApi.patch(`/policies/admin/${policy._id}/status`, {
        isActive: !policy.isActive,
      });
      if (res.data?.success) {
        toast.success(res.data.message || 'Policy status updated.');
        await fetchPolicies();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Status toggle failed.');
    }
  };

  const filtered = useMemo(() => {
    return policies.filter((p) => {
      if (audienceFilter !== 'ALL' && p.audience !== audienceFilter) return false;
      if (statusFilter === 'ACTIVE' && !p.isActive) return false;
      if (statusFilter === 'INACTIVE' && p.isActive) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = p.title.toLowerCase().includes(q);
        const matchesSummary = p.summary.toLowerCase().includes(q);
        const matchesContent = p.content.toLowerCase().includes(q);
        const matchesSlug = p.slug.toLowerCase().includes(q);
        if (!matchesTitle && !matchesSummary && !matchesContent && !matchesSlug) return false;
      }
      return true;
    });
  }, [policies, audienceFilter, statusFilter, searchQuery]);

  const patientCount = policies.filter((p) => p.audience === 'PATIENT').length;
  const providerCount = policies.filter((p) => p.audience === 'PROVIDER').length;
  const labCount = policies.filter((p) => p.audience === 'LAB').length;
  const activeCount = policies.filter((p) => p.isActive).length;

  const getAudienceBadgeVariant = (audience: string): BadgeVariant => {
    if (audience === 'PATIENT' || audience === 'CUSTOMER') return 'info';
    if (audience === 'PROVIDER') return 'warning';
    if (audience === 'LAB') return 'success';
    return 'neutral';
  };

  const policyColumns: TableColumn<PolicyRecord>[] = [
    { key: 'order', header: '#', render: (p) => <span style={{ color: tokens.colors.textMuted, fontWeight: 700 }}>{p.order}</span> },
    {
      key: 'title',
      header: 'Title & Category',
      render: (p) => (
        <div data-testid={`admin-policy-row-${p.slug}`}>
          <div style={{ fontWeight: 700, color: tokens.colors.text }}>{p.title}</div>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            <strong style={{ color: tokens.colors.primary }}>{p.category}</strong> &middot; {p.slug}
          </div>
          {p.requiresReacceptance ? (
            <div style={{ marginTop: '4px' }}>
              <Badge variant="warning" hideIcon>Requires Re-acceptance</Badge>
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: 'audience',
      header: 'Audience',
      render: (p) => (
        <Badge variant={getAudienceBadgeVariant(p.audience)} hideIcon>
          {p.audience === 'PATIENT'
            ? 'Customer'
            : p.audience === 'PROVIDER'
            ? 'Provider'
            : p.audience === 'LAB'
            ? 'Lab Owner'
            : 'All Roles'}
        </Badge>
      ),
    },
    { key: 'version', header: 'Ver', render: (p) => <strong>v{p.version}</strong> },
    {
      key: 'acceptances',
      header: 'Acceptances',
      hideOnMobile: true,
      render: (p) => (
        <div>
          <strong>{p.currentVersionAcceptances || 0}</strong>
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle }}>
            {p.lastAcceptedAt ? `Last: ${new Date(p.lastAcceptedAt).toLocaleDateString('en-IN')}` : 'No logs yet'}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => <Badge variant={p.isActive ? 'success' : 'danger'}>{p.isActive ? 'Active' : 'Inactive'}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div style={{ display: 'flex', gap: tokens.spacing[2], justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setPreviewPolicy(p)}
            aria-label={`Preview ${p.title}`}
            title="Preview formatted policy"
          >
            <Eye size={14} strokeWidth={2} />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => openEditModal(p)}
            aria-label={`Edit ${p.title}`}
            title="Edit policy"
          >
            <Edit3 size={14} strokeWidth={2} />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleToggleStatus(p)}
            aria-label={p.isActive ? `Deactivate ${p.title}` : `Activate ${p.title}`}
            title={p.isActive ? 'Deactivate policy' : 'Activate policy'}
          >
            {p.isActive ? (
              <ToggleRight size={16} strokeWidth={2} color={tokens.colors.success} />
            ) : (
              <ToggleLeft size={16} strokeWidth={2} color={tokens.colors.textMuted} />
            )}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
            <h1 className="admin-page-title">Policy Management Console</h1>
            <Badge variant="info" hideIcon>Live DB Config</Badge>
          </div>
          <p className="admin-page-subtitle">
            Manage role-isolated policies across Patients, Healthcare Providers, and Diagnostic Labs.
          </p>
        </div>

        <div className="admin-page-actions">
          {activeTab === 'POLICIES' ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={fetchPolicies}
                loading={loading}
                leftIcon={<RefreshCw size={14} strokeWidth={2} />}
              >
                Refresh
              </Button>
              <Button
                type="button"
                data-testid="admin-add-policy-btn"
                variant="primary"
                onClick={openCreateModal}
                leftIcon={<PlusCircle size={16} strokeWidth={2} />}
              >
                New Policy
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={fetchAcceptanceReport}
              loading={reportLoading}
              leftIcon={<RefreshCw size={14} strokeWidth={2} />}
            >
              Refresh Audit Trail
            </Button>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="Policy workspace" className="admin-tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'POLICIES'}
          onClick={() => setActiveTab('POLICIES')}
          className={`admin-tab ${activeTab === 'POLICIES' ? 'admin-tab--active' : ''}`}
        >
          <Layers size={16} strokeWidth={2} aria-hidden="true" />
          Policies List &amp; Editor
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'AUDIT_REPORT'}
          data-testid="admin-audit-report-tab"
          onClick={() => setActiveTab('AUDIT_REPORT')}
          className={`admin-tab ${activeTab === 'AUDIT_REPORT' ? 'admin-tab--active' : ''}`}
        >
          <BarChart2 size={16} strokeWidth={2} aria-hidden="true" />
          Acceptance Audit Report
        </button>
      </div>

      {activeTab === 'POLICIES' ? (
        <>
          <div className="kpi-grid">
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.primary}` }}>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>TOTAL POLICIES</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: '4px' }}>{policies.length}</div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.successText, marginTop: '4px' }}>
                {activeCount} active in system
              </div>
            </Card>
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.info}` }}>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>CUSTOMER POLICIES</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.info, marginTop: '4px' }}>
                {patientCount}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px' }}>Patient isolation</div>
            </Card>
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.warning}` }}>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>PROVIDER POLICIES</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.warning, marginTop: '4px' }}>
                {providerCount}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px' }}>Clinician standards</div>
            </Card>
            <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.success}` }}>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>LAB OWNER POLICIES</div>
              <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.success, marginTop: '4px' }}>
                {labCount}
              </div>
              <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '4px' }}>Pathology &amp; fleet rules</div>
            </Card>
          </div>

          <Card>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[3], alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                {(['ALL', 'PATIENT', 'PROVIDER', 'LAB'] as const).map((aud) => (
                  <Button
                    key={aud}
                    type="button"
                    size="sm"
                    variant={audienceFilter === aud ? 'primary' : 'secondary'}
                    data-testid={`admin-filter-${aud.toLowerCase()}`}
                    onClick={() => setAudienceFilter(aud)}
                  >
                    {aud === 'ALL'
                      ? 'All Roles'
                      : aud === 'PATIENT'
                      ? 'Customer (Patient)'
                      : aud === 'PROVIDER'
                      ? 'Provider'
                      : 'Lab Owner'}
                  </Button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: tokens.spacing[3], alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ minWidth: '160px' }}>
                  <Select
                    label="Status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'ACTIVE', label: 'Active Only' },
                      { value: 'INACTIVE', label: 'Inactive Only' },
                    ]}
                  />
                </div>
                <div style={{ minWidth: '220px' }}>
                  <Input
                    label="Search policies"
                    type="text"
                    placeholder="Title, summary, or slug"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    leftAdornment={<Search size={16} strokeWidth={2} aria-hidden="true" />}
                  />
                </div>
              </div>
            </div>
          </Card>

          {error ? (
            <EmptyState variant="error" title="Unable to load policies" description={error} actionLabel="Retry" onAction={fetchPolicies} />
          ) : (
            <Table
              caption="Policies list"
              columns={policyColumns}
              data={filtered}
              rowKey={(p) => p._id}
              loading={loading}
              emptyState={
                <EmptyState
                  icon={<FileText size={24} strokeWidth={2} />}
                  title="No policies match your criteria"
                  description="Try adjusting your audience, status filter, or search query."
                />
              }
            />
          )}
        </>
      ) : (
        <div data-testid="admin-audit-report-container" style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          {reportSummary ? (
            <div className="kpi-grid">
              <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.primary}` }}>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>TOTAL ACCEPTANCE LOGS</div>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, marginTop: '4px' }}>{reportSummary.totalAcceptances}</div>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Across all 3 roles</div>
              </Card>
              <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.info}` }}>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>CUSTOMERS ACCEPTED</div>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.info, marginTop: '4px' }}>
                  {reportSummary.uniqueCustomersAccepted} / {reportSummary.totalRegisteredCustomers}
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: reportSummary.pendingCustomers > 0 ? tokens.colors.warningText : tokens.colors.successText }}>
                  {reportSummary.pendingCustomers} pending acceptance
                </div>
              </Card>
              <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.warning}` }}>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>PROVIDERS ACCEPTED</div>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.warning, marginTop: '4px' }}>
                  {reportSummary.uniqueProvidersAccepted} / {reportSummary.totalRegisteredProviders}
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: reportSummary.pendingProviders > 0 ? tokens.colors.warningText : tokens.colors.successText }}>
                  {reportSummary.pendingProviders} pending acceptance
                </div>
              </Card>
              <Card padding="md" style={{ borderLeft: `4px solid ${tokens.colors.success}` }}>
                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, fontWeight: 700 }}>DIAGNOSTIC LABS ACCEPTED</div>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.success, marginTop: '4px' }}>
                  {reportSummary.uniqueLabsAccepted} / {reportSummary.totalRegisteredLabs}
                </div>
                <div style={{ fontSize: tokens.fontSize.xs, color: reportSummary.pendingLabs > 0 ? tokens.colors.warningText : tokens.colors.successText }}>
                  {reportSummary.pendingLabs} pending acceptance
                </div>
              </Card>
            </div>
          ) : null}

          <Card padding="md">
            <h2 style={{ margin: `0 0 ${tokens.spacing[3]} 0`, fontSize: tokens.fontSize.base, fontWeight: 700 }}>
              Policy &amp; Version Breakdown
            </h2>
            <Table
              caption="Policy version breakdown"
              data={policyStats}
              rowKey={(st) => `${st.policyId}-${st.policyVersion}`}
              emptyState={<EmptyState title="No policy stats yet" />}
              columns={[
                { key: 'title', header: 'Policy Title', render: (st) => <strong>{st.policyTitle}</strong> },
                { key: 'aud', header: 'Audience', render: (st) => <Badge variant={getAudienceBadgeVariant(st.audience)} hideIcon>{st.audience}</Badge> },
                { key: 'ver', header: 'Version', render: (st) => <strong>v{st.policyVersion}</strong> },
                { key: 'total', header: 'Total Accepted', render: (st) => <strong style={{ color: tokens.colors.successText }}>{st.totalAccepted} users</strong> },
                { key: 'last', header: 'Last Accepted', render: (st) => new Date(st.lastAcceptedAt).toLocaleDateString('en-IN') },
              ]}
            />
          </Card>

          <Card padding="md">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: tokens.spacing[3], marginBottom: tokens.spacing[4] }}>
              <div>
                <h2 style={{ margin: 0, fontSize: tokens.fontSize.base, fontWeight: 700 }}>User Acceptance Audit Trail</h2>
                <p style={{ margin: '4px 0 0', fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                  Auditable log of individual user acceptances across mobile, web, and registration.
                </p>
              </div>

              <div style={{ display: 'flex', gap: tokens.spacing[3], alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ minWidth: '160px' }}>
                  <Select
                    label="Role"
                    value={reportRoleFilter}
                    onChange={(e) => {
                      setReportRoleFilter(e.target.value);
                      setReportPage(1);
                    }}
                    options={[
                      { value: 'ALL', label: 'All Roles' },
                      { value: 'CUSTOMER', label: 'Customer' },
                      { value: 'PROVIDER', label: 'Provider' },
                      { value: 'LAB', label: 'Lab Owner' },
                    ]}
                  />
                </div>
                <div style={{ minWidth: '200px' }}>
                  <Input
                    label="Search audit log"
                    type="text"
                    placeholder="Search user or policy"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setReportPage(1);
                        fetchAcceptanceReport();
                      }
                    }}
                  />
                </div>
              </div>
            </div>

            {reportLoading ? (
              <SkeletonCard lines={4} />
            ) : reportError ? (
              <EmptyState variant="error" title="Unable to load audit trail" description={reportError} actionLabel="Retry" onAction={fetchAcceptanceReport} />
            ) : (
              <>
                <Table
                  caption="User acceptance audit trail"
                  data={auditTrail}
                  rowKey={(rec) => rec._id}
                  emptyState={<EmptyState title="No audit logs found" description="No audit logs match your selected filter." />}
                  columns={[
                    {
                      key: 'user',
                      header: 'User',
                      render: (rec) => (
                        <div>
                          <strong>{rec.userFullName}</strong>
                          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                            {rec.userPhone} &middot; ID: {rec.userCarePulseId}
                          </div>
                        </div>
                      ),
                    },
                    { key: 'role', header: 'Role', render: (rec) => <Badge variant={getAudienceBadgeVariant(rec.role)} hideIcon>{rec.role}</Badge> },
                    {
                      key: 'policy',
                      header: 'Policy Accepted',
                      render: (rec) => (
                        <div>
                          <strong>{rec.policyTitle}</strong>
                          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle }}>{rec.policySlug}</div>
                        </div>
                      ),
                    },
                    { key: 'ver', header: 'Version', render: (rec) => <strong>v{rec.policyVersion}</strong> },
                    { key: 'status', header: 'Status', render: (rec) => <Badge variant="success">{rec.status}</Badge> },
                    {
                      key: 'at',
                      header: 'Accepted Timestamp',
                      render: (rec) =>
                        new Date(rec.acceptedAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                    },
                  ]}
                />

                {auditTrail.length > 0 ? (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginTop: tokens.spacing[4],
                      paddingTop: tokens.spacing[3],
                      borderTop: `1px solid ${tokens.colors.border}`,
                      fontSize: tokens.fontSize.sm,
                    }}
                  >
                    <span style={{ color: tokens.colors.textMuted }}>
                      Page {reportPage} of {reportTotalPages}
                    </span>
                    <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={reportPage <= 1}
                        onClick={() => setReportPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={reportPage >= reportTotalPages}
                        onClick={() => setReportPage((p) => p + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={isModalOpen}
        onClose={() => {
          if (!saving) setIsModalOpen(false);
        }}
        title={editingPolicy ? 'Edit Policy' : 'Create & Publish New Policy'}
        description="Updates take effect across Web and Mobile apps."
        size="lg"
      >
        <div data-testid="admin-policy-modal">
          <form
            ref={policyFormRef}
            onSubmit={handleSavePolicy}
            noValidate
            style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[3] }}>
              <Select
                label="Target Audience"
                required
                value={formAudience}
                disabled={Boolean(editingPolicy)}
                onChange={(e) => setFormAudience(e.target.value as any)}
                options={[
                  { value: 'PATIENT', label: 'CUSTOMER (Patient)' },
                  { value: 'PROVIDER', label: 'PROVIDER (Healthcare Professional)' },
                  { value: 'LAB', label: 'LAB (Diagnostic Centre Owner)' },
                  { value: 'ALL', label: 'ALL (Platform-wide)' },
                ]}
              />

              <Input
                name="formCategory"
                label="Category"
                type="text"
                required
                value={formCategory}
                onChange={(e) => {
                  setFormCategory(e.target.value.toUpperCase());
                  if (formErrors.formCategory && e.target.value.trim()) setFormErrors((prev) => ({ ...prev, formCategory: '' }));
                }}
                placeholder="e.g., CANCELLATION, REFUND, LEGAL"
                error={formErrors.formCategory}
              />
            </div>

            <Input
              name="formTitle"
              label="Policy Title"
              type="text"
              required
              value={formTitle}
              onChange={(e) => {
                setFormTitle(e.target.value);
                if (formErrors.formTitle && e.target.value.trim()) setFormErrors((prev) => ({ ...prev, formTitle: '' }));
              }}
              placeholder="e.g., Home Sample Collection Policy"
              error={formErrors.formTitle}
            />

            {!editingPolicy ? (
              <Input
                name="formSlug"
                label="URL Slug (Optional — auto-generated from title)"
                type="text"
                value={formSlug}
                onChange={(e) => setFormSlug(e.target.value)}
                placeholder="e.g., home-sample-collection-policy"
              />
            ) : null}

            <div>
              <label htmlFor="policySummaryInput" className="form-label">
                Summary / Teaser <span style={{ color: tokens.colors.danger }}>*</span>
              </label>
              <textarea
                id="policySummaryInput"
                name="formSummary"
                rows={2}
                required
                aria-invalid={Boolean(formErrors.formSummary) || undefined}
                value={formSummary}
                onChange={(e) => {
                  setFormSummary(e.target.value);
                  if (formErrors.formSummary && e.target.value.trim()) setFormErrors((prev) => ({ ...prev, formSummary: '' }));
                }}
                placeholder="Clear 1-2 sentence overview of what this policy covers."
                className="form-textarea"
              />
              {formErrors.formSummary ? <div role="alert" className="ui-field__error">{formErrors.formSummary}</div> : null}
            </div>

            <div>
              <label htmlFor="policyContentInput" className="form-label">
                Full Policy Content <span style={{ color: tokens.colors.danger }}>*</span>
              </label>
              <textarea
                id="policyContentInput"
                name="formContent"
                rows={4}
                required
                aria-invalid={Boolean(formErrors.formContent) || undefined}
                value={formContent}
                onChange={(e) => {
                  setFormContent(e.target.value);
                  if (formErrors.formContent && e.target.value.trim()) setFormErrors((prev) => ({ ...prev, formContent: '' }));
                }}
                placeholder="Detailed terms, conditions, procedures, and rights."
                className="form-textarea"
              />
              {formErrors.formContent ? <div role="alert" className="ui-field__error">{formErrors.formContent}</div> : null}
            </div>

            <div>
              <label htmlFor="policyBulletsInput" className="form-label">
                Bullet Points (One bullet per line)
              </label>
              <textarea
                id="policyBulletsInput"
                rows={4}
                value={formBulletPoints}
                onChange={(e) => setFormBulletPoints(e.target.value)}
                placeholder={'Rule 1\nRule 2\nRule 3'}
                className="form-textarea"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: tokens.spacing[3] }}>
              <Input
                name="formVersion"
                label="Version"
                type="text"
                required
                value={formVersion}
                onChange={(e) => {
                  setFormVersion(e.target.value);
                  if (formErrors.formVersion && e.target.value.trim()) setFormErrors((prev) => ({ ...prev, formVersion: '' }));
                }}
                placeholder="1.0"
                error={formErrors.formVersion}
              />
              <Input
                label="Display Order"
                type="number"
                value={formOrder}
                onChange={(e) => setFormOrder(Number(e.target.value))}
              />
              <Input
                label="Effective Date"
                type="date"
                value={formEffectiveDate}
                onChange={(e) => setFormEffectiveDate(e.target.value)}
              />
              <Input
                label="Icon Name"
                type="text"
                value={formIcon}
                onChange={(e) => setFormIcon(e.target.value)}
                placeholder="file-text, shield"
              />
            </div>

            <Card variant="subtle" padding="sm">
              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2] }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], cursor: 'pointer', minHeight: '36px' }}>
                  <input
                    type="checkbox"
                    checked={formIsActive}
                    onChange={(e) => setFormIsActive(e.target.checked)}
                    style={{ width: '16px', height: '16px' }}
                  />
                  <span style={{ fontSize: tokens.fontSize.sm, fontWeight: 700 }}>
                    Active &amp; Published (Visible to users)
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[2], cursor: 'pointer', minHeight: '36px' }}>
                  <input
                    type="checkbox"
                    checked={formRequiresReacceptance}
                    onChange={(e) => setFormRequiresReacceptance(e.target.checked)}
                    style={{ width: '16px', height: '16px', marginTop: '3px' }}
                  />
                  <div>
                    <span style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.warningText }}>
                      Requires Re-acceptance (Material Update)
                    </span>
                    <p style={{ margin: '2px 0 0', fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                      Prompts users to re-accept this updated version and sends them an update notification.
                    </p>
                  </div>
                </label>
              </div>
            </Card>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3], paddingTop: tokens.spacing[3], borderTop: `1px solid ${tokens.colors.border}` }}>
              <Button type="button" variant="secondary" disabled={saving} onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={saving} loadingText="Publishing...">
                {editingPolicy ? 'Save Changes' : 'Publish New Policy'}
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      <Modal
        open={Boolean(previewPolicy)}
        onClose={() => setPreviewPolicy(null)}
        title={previewPolicy ? previewPolicy.title : 'Policy Preview'}
        description={previewPolicy ? `${previewPolicy.audience} · v${previewPolicy.version}` : undefined}
        size="md"
        footer={
          <Button variant="primary" size="sm" onClick={() => setPreviewPolicy(null)}>
            Close Preview
          </Button>
        }
      >
        {previewPolicy ? (
          <div data-testid="admin-policy-preview-modal">
            <Card padding="md" style={{ borderColor: tokens.colors.primaryBorder }}>
              <div style={{ display: 'flex', gap: tokens.spacing[2], marginBottom: tokens.spacing[3] }}>
                <Badge variant="info" hideIcon>{previewPolicy.audience} PREVIEW</Badge>
                <Badge variant="success" hideIcon>v{previewPolicy.version}</Badge>
              </div>
              <p style={{ margin: `0 0 ${tokens.spacing[3]} 0`, fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted }}>
                {previewPolicy.summary}
              </p>
              <div
                style={{
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.textSubtle,
                  marginBottom: tokens.spacing[3],
                  paddingBottom: tokens.spacing[2],
                  borderBottom: `1px dashed ${tokens.colors.borderStrong}`,
                }}
              >
                Effective Date: {new Date(previewPolicy.effectiveDate).toLocaleDateString('en-IN')} &middot; Version: v{previewPolicy.version}
              </div>
              <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.text, lineHeight: 1.6, margin: `0 0 ${tokens.spacing[3]} 0` }}>
                {previewPolicy.content}
              </p>
              {previewPolicy.bulletPoints && previewPolicy.bulletPoints.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: tokens.spacing[1] }}>
                  {previewPolicy.bulletPoints.map((pt, i) => (
                    <li key={i} style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary }}>
                      {pt}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
