import React, { useEffect, useMemo, useState } from 'react';
import adminApi from '../api/adminClient';
import {
  FileText,
  ShieldCheck,
  PlusCircle,
  Edit3,
  Eye,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  Sparkles,
  AlertTriangle,
  Calendar,
  ToggleLeft,
  ToggleRight,
  ChevronDown,
  ChevronUp,
  Users,
  BarChart2,
  ListOrdered,
  Layers,
  ArrowRight,
  Download,
} from 'lucide-react';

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
  // Navigation / Tab state: 'POLICIES' | 'AUDIT_REPORT'
  const [activeTab, setActiveTab] = useState<'POLICIES' | 'AUDIT_REPORT'>('POLICIES');

  // Policy List State
  const [policies, setPolicies] = useState<PolicyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [audienceFilter, setAudienceFilter] = useState<'ALL' | 'PATIENT' | 'PROVIDER' | 'LAB'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Edit / Create Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<PolicyRecord | null>(null);
  const [saving, setSaving] = useState(false);

  // Form Fields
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

  // Preview Modal
  const [previewPolicy, setPreviewPolicy] = useState<PolicyRecord | null>(null);

  // Audit Report State
  const [reportLoading, setReportLoading] = useState(false);
  const [reportSummary, setReportSummary] = useState<AcceptanceSummary | null>(null);
  const [policyStats, setPolicyStats] = useState<PolicyStat[]>([]);
  const [auditTrail, setAuditTrail] = useState<AuditRecord[]>([]);
  const [reportRoleFilter, setReportRoleFilter] = useState<string>('ALL');
  const [reportSearch, setReportSearch] = useState<string>('');
  const [reportPage, setReportPage] = useState<number>(1);
  const [reportTotalPages, setReportTotalPages] = useState<number>(1);

  const fetchPolicies = async () => {
    setLoading(true);
    try {
      const res = await adminApi.get('/policies/admin');
      if (res.data?.success) {
        setPolicies(res.data.policies || []);
      }
    } catch (err: any) {
      setToast({ message: err?.response?.data?.message || 'Failed to load policies', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const fetchAcceptanceReport = async () => {
    setReportLoading(true);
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
      setToast({
        message: err?.response?.data?.message || 'Failed to load policy acceptance report',
        type: 'error',
      });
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
    const missing: string[] = [];
    if (!formTitle.trim()) missing.push('Policy Title is required.');
    if (!formSlug.trim()) missing.push('Policy Slug is required.');
    if (!formSummary.trim()) missing.push('Policy Summary is required.');
    if (!formContent.trim()) missing.push('Full Policy Content is required.');
    if (missing.length > 0) {
      const msg = missing.join('\n• ');
      setToast({ message: missing.join(' '), type: 'error' });
      alert(`Please fill in all required policy fields:\n\n• ${msg}`);
      return;
    }
    setSaving(true);
    try {
      const bulletList = formBulletPoints
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      const payload = {
        audience: formAudience,
        title: formTitle,
        slug: formSlug,
        category: formCategory,
        icon: formIcon,
        summary: formSummary,
        content: formContent,
        bulletPoints: bulletList,
        order: Number(formOrder) || 1,
        version: formVersion,
        effectiveDate: formEffectiveDate
          ? new Date(formEffectiveDate).toISOString()
          : new Date().toISOString(),
        isActive: formIsActive,
        requiresReacceptance: formRequiresReacceptance,
      };

      if (editingPolicy) {
        const res = await adminApi.put(`/policies/admin/${editingPolicy._id}`, payload);
        if (res.data?.success) {
          setToast({
            message: res.data.message || 'Policy updated successfully.',
            type: 'success',
          });
          setIsModalOpen(false);
          await fetchPolicies();
        }
      } else {
        const res = await adminApi.post('/policies/admin', payload);
        if (res.data?.success) {
          setToast({
            message: res.data.message || 'Policy created and published.',
            type: 'success',
          });
          setIsModalOpen(false);
          await fetchPolicies();
        }
      }
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || 'Failed to save policy.';
      setToast({
        message: errMsg,
        type: 'error',
      });
      alert(errMsg);
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 4000);
    }
  };

  const handleToggleStatus = async (policy: PolicyRecord) => {
    try {
      const res = await adminApi.patch(`/policies/admin/${policy._id}/status`, {
        isActive: !policy.isActive,
      });
      if (res.data?.success) {
        setToast({ message: res.data.message, type: 'success' });
        await fetchPolicies();
      }
    } catch (err: any) {
      setToast({ message: err?.response?.data?.message || 'Status toggle failed.', type: 'error' });
    } finally {
      setTimeout(() => setToast(null), 3000);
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

  return (
    <div className="admin-page-container">
      {/* Toast Alert */}
      {toast && (
        <div
          data-testid="admin-policy-toast"
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            backgroundColor: toast.type === 'success' ? '#059669' : '#dc2626',
            color: '#ffffff',
            padding: '0.85rem 1.25rem',
            borderRadius: '10px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontWeight: 700,
            fontSize: '0.9rem',
          }}
        >
          {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          {toast.message}
        </div>
      )}

      {/* Header Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 900, color: '#0f172a' }}>
              Policy Management Console
            </h1>
            <span
              style={{
                fontSize: '0.72rem',
                backgroundColor: '#e0f2fe',
                color: '#0369a1',
                fontWeight: 800,
                padding: '0.2rem 0.55rem',
                borderRadius: '999px',
              }}
            >
              Live DB Config
            </span>
          </div>
          <p style={{ margin: '0.25rem 0 0', color: '#64748b', fontSize: '0.88rem' }}>
            Manage role-isolated policies for Patients (13), Healthcare Providers (17), and Diagnostic Labs (17).
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          {activeTab === 'POLICIES' ? (
            <>
              <button
                type="button"
                onClick={fetchPolicies}
                className="btn btn-outline"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}
              >
                <RefreshCw size={14} /> Refresh
              </button>
              <button
                type="button"
                data-testid="admin-add-policy-btn"
                onClick={openCreateModal}
                className="btn btn-primary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                }}
              >
                <PlusCircle size={16} /> New Policy
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={fetchAcceptanceReport}
              className="btn btn-outline"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}
            >
              <RefreshCw size={14} /> Refresh Audit Trail
            </button>
          )}
        </div>
      </div>

      {/* Main Tab Navigation */}
      <div
        style={{
          display: 'flex',
          gap: '0.5rem',
          borderBottom: '2px solid #e2e8f0',
          marginBottom: '1.25rem',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('POLICIES')}
          style={{
            padding: '0.65rem 1.25rem',
            border: 'none',
            background: 'none',
            fontWeight: 800,
            fontSize: '0.92rem',
            cursor: 'pointer',
            borderBottom: activeTab === 'POLICIES' ? '3px solid #0284c7' : '3px solid transparent',
            color: activeTab === 'POLICIES' ? '#0284c7' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
          }}
        >
          <Layers size={17} /> Policies List & Editor
        </button>

        <button
          type="button"
          data-testid="admin-audit-report-tab"
          onClick={() => setActiveTab('AUDIT_REPORT')}
          style={{
            padding: '0.65rem 1.25rem',
            border: 'none',
            background: 'none',
            fontWeight: 800,
            fontSize: '0.92rem',
            cursor: 'pointer',
            borderBottom: activeTab === 'AUDIT_REPORT' ? '3px solid #0284c7' : '3px solid transparent',
            color: activeTab === 'AUDIT_REPORT' ? '#0284c7' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
          }}
        >
          <BarChart2 size={17} /> Acceptance Audit Report
        </button>
      </div>

      {/* ===================== TAB 1: POLICIES LIST & EDITOR ===================== */}
      {activeTab === 'POLICIES' && (
        <>
          {/* Summary Stat Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '0.85rem',
              marginBottom: '1.25rem',
            }}
          >
            <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #0284c7' }}>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>Total Policies</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#0f172a', marginTop: '0.2rem' }}>
                {policies.length}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#059669', marginTop: '0.15rem' }}>
                {activeCount} active in system
              </div>
            </div>

            <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #2563eb' }}>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>Customer Policies</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#2563eb', marginTop: '0.2rem' }}>
                {patientCount}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>
                Patient isolation active
              </div>
            </div>

            <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #7c3aed' }}>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>Provider Policies</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#7c3aed', marginTop: '0.2rem' }}>
                {providerCount}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>
                Clinician standards
              </div>
            </div>

            <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #059669' }}>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>Lab Owner Policies</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#059669', marginTop: '0.2rem' }}>
                {labCount}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>
                Pathology & fleet guidelines
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div
            className="card"
            style={{
              padding: '0.9rem',
              marginBottom: '1.25rem',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.75rem',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            {/* Audience Tabs */}
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {(['ALL', 'PATIENT', 'PROVIDER', 'LAB'] as const).map((aud) => (
                <button
                  key={aud}
                  type="button"
                  data-testid={`admin-filter-${aud.toLowerCase()}`}
                  onClick={() => setAudienceFilter(aud)}
                  style={{
                    padding: '0.45rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: audienceFilter === aud ? '#0284c7' : '#e2e8f0',
                    backgroundColor: audienceFilter === aud ? '#e0f2fe' : '#ffffff',
                    color: audienceFilter === aud ? '#0284c7' : '#475569',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {aud === 'ALL'
                    ? 'All Roles'
                    : aud === 'PATIENT'
                    ? 'Customer (Patient)'
                    : aud === 'PROVIDER'
                    ? 'Provider'
                    : 'Lab Owner'}
                </button>
              ))}
            </div>

            {/* Status and Search */}
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                style={{
                  padding: '0.45rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="INACTIVE">Inactive Only</option>
              </select>

              <div style={{ position: 'relative' }}>
                <Search
                  size={14}
                  color="#94a3b8"
                  style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  type="text"
                  placeholder="Search policies..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    padding: '0.45rem 0.75rem 0.45rem 2rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.82rem',
                    minWidth: '200px',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Policies Table */}
          {loading ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
              <RefreshCw className="spin" size={24} style={{ margin: '0 auto 0.5rem' }} />
              Loading policies...
            </div>
          ) : filtered.length === 0 ? (
            <div className="card" style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
              <FileText size={36} color="#cbd5e1" style={{ margin: '0 auto 0.5rem' }} />
              <div style={{ fontWeight: 800, fontSize: '1rem', color: '#334155' }}>No policies match your criteria</div>
              <p style={{ fontSize: '0.85rem', margin: '0.25rem 0 0' }}>Try adjusting your audience, status, or search query.</p>
            </div>
          ) : (
            <div className="card" style={{ overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                      <th style={{ padding: '0.75rem 1rem', width: '60px' }}>#</th>
                      <th style={{ padding: '0.75rem 1rem' }}>Title & Category</th>
                      <th style={{ padding: '0.75rem 1rem', width: '130px' }}>Audience</th>
                      <th style={{ padding: '0.75rem 1rem', width: '80px' }}>Ver</th>
                      <th style={{ padding: '0.75rem 1rem', width: '120px' }}>Acceptances</th>
                      <th style={{ padding: '0.75rem 1rem', width: '110px' }}>Status</th>
                      <th style={{ padding: '0.75rem 1rem', width: '130px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((p, idx) => (
                      <tr
                        key={p._id}
                        data-testid={`admin-policy-row-${p.slug}`}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa',
                        }}
                      >
                        <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: '#94a3b8' }}>
                          {p.order}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{p.title}</div>
                          <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                            <span style={{ fontWeight: 700, color: '#0284c7' }}>{p.category}</span> • {p.slug}
                          </div>
                          {p.requiresReacceptance && (
                            <span
                              style={{
                                display: 'inline-block',
                                marginTop: '0.2rem',
                                fontSize: '0.68rem',
                                backgroundColor: '#fef3c7',
                                color: '#b45309',
                                padding: '0.1rem 0.4rem',
                                borderRadius: '4px',
                                fontWeight: 800,
                              }}
                            >
                              Requires Re-acceptance
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              padding: '0.2rem 0.55rem',
                              borderRadius: '999px',
                              backgroundColor:
                                p.audience === 'PATIENT'
                                  ? '#eff6ff'
                                  : p.audience === 'PROVIDER'
                                  ? '#f5f3ff'
                                  : p.audience === 'LAB'
                                  ? '#ecfdf5'
                                  : '#f1f5f9',
                              color:
                                p.audience === 'PATIENT'
                                  ? '#1d4ed8'
                                  : p.audience === 'PROVIDER'
                                  ? '#6d28d9'
                                  : p.audience === 'LAB'
                                  ? '#047857'
                                  : '#475569',
                            }}
                          >
                            {p.audience === 'PATIENT' ? 'Customer' : p.audience === 'PROVIDER' ? 'Provider' : p.audience === 'LAB' ? 'Lab Owner' : 'All Roles'}
                          </span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: '#334155' }}>
                          v{p.version}
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <div style={{ fontWeight: 800, color: '#0f172a' }}>
                            {p.currentVersionAcceptances || 0}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                            {p.lastAcceptedAt
                              ? `Last: ${new Date(p.lastAcceptedAt).toLocaleDateString('en-IN')}`
                              : 'No logs yet'}
                          </div>
                        </td>
                        <td style={{ padding: '0.75rem 1rem' }}>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              padding: '0.2rem 0.5rem',
                              borderRadius: '999px',
                              backgroundColor: p.isActive ? '#dcfce7' : '#fee2e2',
                              color: p.isActive ? '#15803d' : '#b91c1c',
                            }}
                          >
                            {p.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              onClick={() => setPreviewPolicy(p)}
                              title="Preview formatted policy"
                              style={{
                                padding: '0.35rem 0.55rem',
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                borderRadius: '6px',
                                cursor: 'pointer',
                              }}
                            >
                              <Eye size={14} color="#0284c7" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              title="Edit policy"
                              style={{
                                padding: '0.35rem 0.55rem',
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                borderRadius: '6px',
                                cursor: 'pointer',
                              }}
                            >
                              <Edit3 size={14} color="#475569" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(p)}
                              title={p.isActive ? 'Deactivate policy' : 'Activate policy'}
                              style={{
                                padding: '0.35rem 0.55rem',
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                borderRadius: '6px',
                                cursor: 'pointer',
                              }}
                            >
                              {p.isActive ? (
                                <ToggleRight size={14} color="#059669" />
                              ) : (
                                <ToggleLeft size={14} color="#94a3b8" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ===================== TAB 2: ACCEPTANCE AUDIT REPORT ===================== */}
      {activeTab === 'AUDIT_REPORT' && (
        <div data-testid="admin-audit-report-container">
          {/* Summary Stat Cards */}
          {reportSummary && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '0.85rem',
                marginBottom: '1.25rem',
              }}
            >
              <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #0284c7' }}>
                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>
                  Total Acceptance Logs
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#0f172a', marginTop: '0.2rem' }}>
                  {reportSummary.totalAcceptances}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>
                  Across all 3 roles
                </div>
              </div>

              <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #2563eb' }}>
                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>
                  Customers Accepted
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#2563eb', marginTop: '0.2rem' }}>
                  {reportSummary.uniqueCustomersAccepted} / {reportSummary.totalRegisteredCustomers}
                </div>
                <div style={{ fontSize: '0.72rem', color: reportSummary.pendingCustomers > 0 ? '#b45309' : '#059669', marginTop: '0.15rem' }}>
                  {reportSummary.pendingCustomers} pending acceptance
                </div>
              </div>

              <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #7c3aed' }}>
                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>
                  Providers Accepted
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#7c3aed', marginTop: '0.2rem' }}>
                  {reportSummary.uniqueProvidersAccepted} / {reportSummary.totalRegisteredProviders}
                </div>
                <div style={{ fontSize: '0.72rem', color: reportSummary.pendingProviders > 0 ? '#b45309' : '#059669', marginTop: '0.15rem' }}>
                  {reportSummary.pendingProviders} pending acceptance
                </div>
              </div>

              <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #059669' }}>
                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>
                  Diagnostic Labs Accepted
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#059669', marginTop: '0.2rem' }}>
                  {reportSummary.uniqueLabsAccepted} / {reportSummary.totalRegisteredLabs}
                </div>
                <div style={{ fontSize: '0.72rem', color: reportSummary.pendingLabs > 0 ? '#b45309' : '#059669', marginTop: '0.15rem' }}>
                  {reportSummary.pendingLabs} pending acceptance
                </div>
              </div>
            </div>
          )}

          {/* Policy-wise & Version-wise Aggregated Breakdown */}
          <div className="card" style={{ padding: '1.25rem', marginBottom: '1.25rem' }}>
            <h3 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
              Policy & Version Breakdown
            </h3>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '0.6rem 0.85rem' }}>Policy Title</th>
                    <th style={{ padding: '0.6rem 0.85rem' }}>Audience</th>
                    <th style={{ padding: '0.6rem 0.85rem' }}>Version</th>
                    <th style={{ padding: '0.6rem 0.85rem' }}>Total Accepted</th>
                    <th style={{ padding: '0.6rem 0.85rem' }}>Last Accepted</th>
                  </tr>
                </thead>
                <tbody>
                  {policyStats.map((st, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.6rem 0.85rem', fontWeight: 700, color: '#0f172a' }}>
                        {st.policyTitle}
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px',
                            backgroundColor:
                              st.audience === 'PATIENT' ? '#eff6ff' : st.audience === 'PROVIDER' ? '#f5f3ff' : '#ecfdf5',
                            color:
                              st.audience === 'PATIENT' ? '#1d4ed8' : st.audience === 'PROVIDER' ? '#6d28d9' : '#047857',
                          }}
                        >
                          {st.audience}
                        </span>
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', fontWeight: 700 }}>v{st.policyVersion}</td>
                      <td style={{ padding: '0.6rem 0.85rem', fontWeight: 800, color: '#059669' }}>
                        {st.totalAccepted} users
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', color: '#64748b' }}>
                        {new Date(st.lastAcceptedAt).toLocaleDateString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* User Acceptance Audit Trail Table */}
          <div className="card" style={{ padding: '1.25rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem',
                marginBottom: '1rem',
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                  User Acceptance Audit Trail
                </h3>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                  Auditable log of individual user acceptances across mobile, web and registration.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  value={reportRoleFilter}
                  onChange={(e) => {
                    setReportRoleFilter(e.target.value);
                    setReportPage(1);
                  }}
                  style={{
                    padding: '0.4rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                  }}
                >
                  <option value="ALL">All Roles</option>
                  <option value="CUSTOMER">Customer</option>
                  <option value="PROVIDER">Provider</option>
                  <option value="LAB">Lab Owner</option>
                </select>

                <input
                  type="text"
                  placeholder="Search user or policy..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setReportPage(1);
                      fetchAcceptanceReport();
                    }
                  }}
                  style={{
                    padding: '0.4rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.8rem',
                    minWidth: '180px',
                  }}
                />
              </div>
            </div>

            {reportLoading ? (
              <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                <RefreshCw className="spin" size={20} style={{ margin: '0 auto 0.5rem' }} />
                Loading audit trail...
              </div>
            ) : auditTrail.length === 0 ? (
              <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                No audit logs found for the selected filter.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                      <th style={{ padding: '0.65rem 0.85rem' }}>User</th>
                      <th style={{ padding: '0.65rem 0.85rem' }}>Role</th>
                      <th style={{ padding: '0.65rem 0.85rem' }}>Policy Accepted</th>
                      <th style={{ padding: '0.65rem 0.85rem' }}>Version</th>
                      <th style={{ padding: '0.65rem 0.85rem' }}>Status</th>
                      <th style={{ padding: '0.65rem 0.85rem' }}>Accepted Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditTrail.map((rec) => (
                      <tr key={rec._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{rec.userFullName}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {rec.userPhone} • ID: {rec.userCarePulseId}
                          </div>
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              padding: '0.15rem 0.5rem',
                              borderRadius: '999px',
                              backgroundColor:
                                rec.role === 'CUSTOMER' ? '#eff6ff' : rec.role === 'PROVIDER' ? '#f5f3ff' : '#ecfdf5',
                              color:
                                rec.role === 'CUSTOMER' ? '#1d4ed8' : rec.role === 'PROVIDER' ? '#6d28d9' : '#047857',
                            }}
                          >
                            {rec.role}
                          </span>
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <div style={{ fontWeight: 700, color: '#1e293b' }}>{rec.policyTitle}</div>
                          <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{rec.policySlug}</div>
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem', fontWeight: 700 }}>v{rec.policyVersion}</td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              padding: '0.15rem 0.5rem',
                              borderRadius: '999px',
                              backgroundColor: '#dcfce7',
                              color: '#15803d',
                            }}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem', color: '#475569' }}>
                          {new Date(rec.acceptedAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Pagination Controls */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '1rem',
                    paddingTop: '0.75rem',
                    borderTop: '1px solid #f1f5f9',
                    fontSize: '0.8rem',
                  }}
                >
                  <span style={{ color: '#64748b' }}>
                    Page {reportPage} of {reportTotalPages}
                  </span>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      disabled={reportPage <= 1}
                      onClick={() => setReportPage((p) => Math.max(1, p - 1))}
                      className="btn btn-outline btn-sm"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={reportPage >= reportTotalPages}
                      onClick={() => setReportPage((p) => p + 1)}
                      className="btn btn-outline btn-sm"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== CREATE / EDIT MODAL ===================== */}
      {isModalOpen && (
        <div
          data-testid="admin-policy-modal"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '680px',
              width: '100%',
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: '1.75rem',
              boxShadow: '0 25px 50px rgba(0,0,0,0.25)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.25rem',
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, color: '#0f172a' }}>
                  {editingPolicy ? 'Edit Policy' : 'Create & Publish New Policy'}
                </h2>
                <p style={{ margin: '0.2rem 0 0', color: '#64748b', fontSize: '0.82rem' }}>
                  All updates take effect in real-time across Web and Mobile apps.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '1.35rem',
                  cursor: 'pointer',
                  color: '#64748b',
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePolicy}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label
                    style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                  >
                    Target Audience *
                  </label>
                  <select
                    value={formAudience}
                    onChange={(e) => setFormAudience(e.target.value as any)}
                    disabled={Boolean(editingPolicy)}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                    }}
                  >
                    <option value="PATIENT">CUSTOMER (Patient)</option>
                    <option value="PROVIDER">PROVIDER (Healthcare Professional)</option>
                    <option value="LAB">LAB (Diagnostic Centre Owner)</option>
                    <option value="ALL">ALL (Platform-wide)</option>
                  </select>
                </div>

                <div>
                  <label
                    style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                  >
                    Category *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value.toUpperCase())}
                    placeholder="e.g. CANCELLATION, REFUND, LEGAL"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                    }}
                  />
                </div>
              </div>

              <div style={{ marginTop: '0.85rem' }}>
                <label
                  style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                >
                  Policy Title *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Home Sample Collection Policy"
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                  }}
                />
              </div>

              {!editingPolicy && (
                <div style={{ marginTop: '0.85rem' }}>
                  <label
                    style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                  >
                    URL Slug (Optional — auto-generated from title)
                  </label>
                  <input
                    type="text"
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                    placeholder="e.g. home-sample-collection-policy"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                    }}
                  />
                </div>
              )}

              <div style={{ marginTop: '0.85rem' }}>
                <label
                  style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                >
                  Summary / Teaser * (Displayed on collapsed card)
                </label>
                <textarea
                  required
                  rows={2}
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                  placeholder="Short, clear 1-2 sentence overview of what this policy regulates."
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                  }}
                />
              </div>

              <div style={{ marginTop: '0.85rem' }}>
                <label
                  style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                >
                  Full Policy Content *
                </label>
                <textarea
                  required
                  rows={4}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="Detailed paragraph explaining terms, conditions, procedures and rights."
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    lineHeight: 1.5,
                  }}
                />
              </div>

              <div style={{ marginTop: '0.85rem' }}>
                <label
                  style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                >
                  Bullet Points (One bullet per line)
                </label>
                <textarea
                  rows={4}
                  value={formBulletPoints}
                  onChange={(e) => setFormBulletPoints(e.target.value)}
                  placeholder="Rule 1&#10;Rule 2&#10;Rule 3"
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                  }}
                />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                  gap: '0.85rem',
                  marginTop: '0.85rem',
                }}
              >
                <div>
                  <label
                    style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                  >
                    Version *
                  </label>
                  <input
                    type="text"
                    required
                    value={formVersion}
                    onChange={(e) => setFormVersion(e.target.value)}
                    placeholder="1.0"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                    }}
                  />
                </div>

                <div>
                  <label
                    style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                  >
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={formOrder}
                    onChange={(e) => setFormOrder(Number(e.target.value))}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                    }}
                  />
                </div>

                <div>
                  <label
                    style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                  >
                    Effective Date
                  </label>
                  <input
                    type="date"
                    value={formEffectiveDate}
                    onChange={(e) => setFormEffectiveDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.45rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>

                <div>
                  <label
                    style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}
                  >
                    Icon (Lucide name)
                  </label>
                  <input
                    type="text"
                    value={formIcon}
                    onChange={(e) => setFormIcon(e.target.value)}
                    placeholder="shield, lock, wallet"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                    }}
                  />
                </div>
              </div>

              {/* Toggles */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                  marginTop: '1rem',
                  padding: '0.85rem',
                  backgroundColor: '#f8fafc',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formIsActive}
                    onChange={(e) => setFormIsActive(e.target.checked)}
                    style={{ width: '16px', height: '16px' }}
                  />
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                    Active & Published (Visible to users)
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formRequiresReacceptance}
                    onChange={(e) => setFormRequiresReacceptance(e.target.checked)}
                    style={{ width: '16px', height: '16px' }}
                  />
                  <div>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#b45309' }}>
                      Requires Re-acceptance (Material Update)
                    </span>
                    <p style={{ margin: '0.1rem 0 0', fontSize: '0.74rem', color: '#64748b' }}>
                      Prompts users to re-accept this updated version and sends them an in-app update notification.
                    </p>
                  </div>
                </label>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '0.65rem',
                  marginTop: '1.25rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid #e2e8f0',
                }}
              >
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn btn-outline"
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-primary"
                  style={{ fontWeight: 800 }}
                >
                  {saving ? 'Publishing Changes...' : editingPolicy ? 'Save Changes' : 'Publish New Policy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live Preview Modal */}
      {previewPolicy && (
        <div
          data-testid="admin-policy-preview-modal"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '620px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '1.5rem',
              boxShadow: '0 25px 50px rgba(0,0,0,0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span
                  style={{
                    fontSize: '0.72rem',
                    backgroundColor: '#e0f2fe',
                    color: '#0369a1',
                    fontWeight: 800,
                    padding: '0.15rem 0.5rem',
                    borderRadius: '999px',
                  }}
                >
                  {previewPolicy.audience} PREVIEW
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    backgroundColor: '#dcfce7',
                    color: '#15803d',
                    fontWeight: 800,
                    padding: '0.15rem 0.5rem',
                    borderRadius: '999px',
                  }}
                >
                  v{previewPolicy.version}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPolicy(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            <div style={{ border: '1.5px solid #0284c7', borderRadius: '14px', padding: '1.2rem', backgroundColor: '#fcfdff' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>
                {previewPolicy.title}
              </h3>
              <p style={{ margin: '0.35rem 0 0.75rem', fontSize: '0.85rem', color: '#64748b' }}>
                {previewPolicy.summary}
              </p>

              <div
                style={{
                  fontSize: '0.75rem',
                  color: '#475569',
                  marginBottom: '0.75rem',
                  borderBottom: '1px dashed #cbd5e1',
                  paddingBottom: '0.5rem',
                }}
              >
                Effective Date: {new Date(previewPolicy.effectiveDate).toLocaleDateString('en-IN')} • Version: v{previewPolicy.version}
              </div>

              <p style={{ fontSize: '0.88rem', color: '#1e293b', lineHeight: 1.6, margin: '0 0 0.85rem' }}>
                {previewPolicy.content}
              </p>

              {previewPolicy.bulletPoints && previewPolicy.bulletPoints.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {previewPolicy.bulletPoints.map((pt, i) => (
                    <li key={i} style={{ fontSize: '0.84rem', color: '#334155' }}>
                      {pt}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button
                type="button"
                onClick={() => setPreviewPolicy(null)}
                className="btn btn-primary btn-sm"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
