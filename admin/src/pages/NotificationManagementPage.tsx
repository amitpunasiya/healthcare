import React, { useState, useEffect, useMemo, useRef } from 'react';
import adminApi from '../api/adminClient';
import {
  Bell,
  Users,
  Stethoscope,
  Send,
  Search,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Eye,
  Smartphone,
  Clock,
  Layers,
  Activity,
  HeartHandshake,
  UserCheck,
  FlaskConical,
  CheckSquare,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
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

interface Recipient {
  userId: string;
  name: string;
  carePulseId: string;
  phone: string;
  rawPhone?: string;
  email: string;
  role: 'CUSTOMER' | 'PROVIDER';
  categoryName?: string;
  categorySlug?: string;
  verificationStatus?: string;
  status: string;
  isActive: boolean;
  isBlocked: boolean;
}

interface BroadcastHistoryItem {
  _id: string;
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
  targetAudience: 'PATIENTS' | 'PROVIDERS';
  selectionType: 'ALL' | 'CATEGORY' | 'CUSTOM';
  categorySlug?: string;
  categoryName?: string;
  recipientCount: number;
  successfulSends: number;
  failedSends: number;
  deliveryStatus: 'QUEUED' | 'SENT' | 'PARTIALLY_FAILED' | 'FAILED';
  channels: {
    inApp: { sent: number; failed: number };
    socket: { sent: number; failed: number };
    push: { sent: number; skipped: number; reason: string };
  };
  createdBy: {
    adminId: string;
    name: string;
    email: string;
  };
  createdAt: string;
}

export const NotificationManagementPage: React.FC = () => {
  const toast = useToast();
  const composerFormRef = useRef<HTMLFormElement>(null);

  const [activeTab, setActiveTab] = useState<'PATIENTS' | 'PROVIDERS' | 'HISTORY'>('PATIENTS');

  const [patientSelectionType, setPatientSelectionType] = useState<'ALL' | 'CUSTOM'>('ALL');
  const [patientSearch, setPatientSearch] = useState('');
  const [patients, setPatients] = useState<Recipient[]>([]);
  const [totalPatientsCount, setTotalPatientsCount] = useState<number>(0);
  const [selectedPatientIds, setSelectedPatientIds] = useState<Set<string>>(new Set());
  const [loadingPatients, setLoadingPatients] = useState(false);

  const [providerSelectionType, setProviderSelectionType] = useState<'ALL' | 'CATEGORY' | 'CUSTOM'>('ALL');
  const [providerCategory, setProviderCategory] = useState<string>('all');
  const [providerSearch, setProviderSearch] = useState('');
  const [providers, setProviders] = useState<Recipient[]>([]);
  const [totalProvidersCount, setTotalProvidersCount] = useState<number>(0);
  const [selectedProviderIds, setSelectedProviderIds] = useState<Set<string>>(new Set());
  const [loadingProviders, setLoadingProviders] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [actionLabel, setActionLabel] = useState('');
  const [actionUrl, setActionUrl] = useState('');
  const [titleError, setTitleError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [sending, setSending] = useState(false);
  const [sendSuccessMessage, setSendSuccessMessage] = useState<string | null>(null);
  const [sendErrorMessage, setSendErrorMessage] = useState<string | null>(null);

  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const [historyItems, setHistoryItems] = useState<BroadcastHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyAudienceFilter, setHistoryAudienceFilter] = useState<'ALL' | 'PATIENTS' | 'PROVIDERS'>('ALL');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('ALL');
  const [historySearch] = useState('');
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<any | null>(null);
  const [loadingHistoryDetail, setLoadingHistoryDetail] = useState(false);

  const fetchPatients = async () => {
    setLoadingPatients(true);
    try {
      const res = await adminApi.get('/admin/notifications/recipients', {
        params: {
          role: 'CUSTOMER',
          search: patientSearch.trim(),
          limit: 100,
        },
      });
      if (res.data?.success) {
        setPatients(res.data.recipients || []);
        setTotalPatientsCount(res.data.totalCount || 0);
      }
    } catch (err) {
      console.error('Failed to load patient recipients:', err);
    } finally {
      setLoadingPatients(false);
    }
  };

  const fetchProviders = async () => {
    setLoadingProviders(true);
    try {
      const res = await adminApi.get('/admin/notifications/recipients', {
        params: {
          role: 'PROVIDER',
          search: providerSearch.trim(),
          category: providerSelectionType === 'CATEGORY' ? providerCategory : undefined,
          limit: 100,
        },
      });
      if (res.data?.success) {
        setProviders(res.data.recipients || []);
        setTotalProvidersCount(res.data.totalCount || 0);
      }
    } catch (err) {
      console.error('Failed to load provider recipients:', err);
    } finally {
      setLoadingProviders(false);
    }
  };

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await adminApi.get('/admin/notifications/history', {
        params: {
          audience: historyAudienceFilter,
          status: historyStatusFilter,
          search: historySearch.trim(),
          limit: 50,
        },
      });
      if (res.data?.success) {
        setHistoryItems(res.data.broadcasts || res.data.history || []);
      }
    } catch (err) {
      console.error('Failed to load notification history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'PATIENTS') {
      const timer = setTimeout(fetchPatients, 300);
      return () => clearTimeout(timer);
    }
  }, [activeTab, patientSearch]);

  useEffect(() => {
    if (activeTab === 'PROVIDERS') {
      const timer = setTimeout(fetchProviders, 300);
      return () => clearTimeout(timer);
    }
  }, [activeTab, providerSearch, providerSelectionType, providerCategory]);

  useEffect(() => {
    if (activeTab === 'HISTORY') {
      fetchHistory();
    }
  }, [activeTab, historyAudienceFilter, historyStatusFilter]);

  const estimatedRecipientCount = useMemo(() => {
    if (activeTab === 'PATIENTS') {
      if (patientSelectionType === 'ALL') return totalPatientsCount;
      return selectedPatientIds.size;
    } else if (activeTab === 'PROVIDERS') {
      if (providerSelectionType === 'ALL') return totalProvidersCount;
      if (providerSelectionType === 'CATEGORY') return totalProvidersCount;
      return selectedProviderIds.size;
    }
    return 0;
  }, [
    activeTab,
    patientSelectionType,
    selectedPatientIds,
    totalPatientsCount,
    providerSelectionType,
    totalProvidersCount,
    selectedProviderIds,
  ]);

  const handleApplyPreset = (preset: { title: string; message: string; actionLabel?: string; actionUrl?: string }) => {
    setTitle(preset.title);
    setMessage(preset.message);
    setTitleError('');
    setMessageError('');
    if (preset.actionLabel) setActionLabel(preset.actionLabel);
    if (preset.actionUrl) setActionUrl(preset.actionUrl);
  };

  const handleToggleSelectAllPatients = () => {
    if (selectedPatientIds.size === patients.length && patients.length > 0) {
      setSelectedPatientIds(new Set());
    } else {
      setSelectedPatientIds(new Set(patients.map((p) => p.userId)));
    }
  };

  const handleToggleSelectAllProviders = () => {
    if (selectedProviderIds.size === providers.length && providers.length > 0) {
      setSelectedProviderIds(new Set());
    } else {
      setSelectedProviderIds(new Set(providers.map((p) => p.userId)));
    }
  };

  const handleTogglePatient = (userId: string) => {
    setSelectedPatientIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const handleToggleProvider = (userId: string) => {
    setSelectedProviderIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const handleInitiateSend = (e: React.FormEvent) => {
    e.preventDefault();
    setSendErrorMessage(null);
    setSendSuccessMessage(null);

    const tErr = !title.trim() ? 'Enter a notification title.' : '';
    const mErr = !message.trim() ? 'Enter notification message text.' : '';
    setTitleError(tErr);
    setMessageError(mErr);

    if (tErr || mErr) {
      window.setTimeout(() => focusFirstInvalidField(composerFormRef.current, ['notifTitle', 'notifMessage']), 0);
      return;
    }
    if (estimatedRecipientCount === 0) {
      const msg = 'Select at least one eligible recipient before sending.';
      setSendErrorMessage(msg);
      toast.warning(msg);
      return;
    }

    setShowConfirmModal(true);
  };

  const handleConfirmSend = async () => {
    setShowConfirmModal(false);
    setSending(true);
    setSendErrorMessage(null);
    setSendSuccessMessage(null);

    const idempotencyKey = `BROADCAST-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    try {
      const payload: any = {
        title: title.trim(),
        message: message.trim(),
        actionLabel: actionLabel.trim() || undefined,
        actionUrl: actionUrl.trim() || undefined,
        idempotencyKey,
      };

      if (activeTab === 'PATIENTS') {
        payload.targetAudience = 'PATIENTS';
        payload.selectionType = patientSelectionType;
        if (patientSelectionType === 'CUSTOM') {
          payload.selectedUserIds = Array.from(selectedPatientIds);
        }
      } else {
        payload.targetAudience = 'PROVIDERS';
        payload.selectionType = providerSelectionType;
        if (providerSelectionType === 'CATEGORY') {
          payload.categorySlug = providerCategory !== 'all' ? providerCategory : undefined;
        } else if (providerSelectionType === 'CUSTOM') {
          payload.selectedUserIds = Array.from(selectedProviderIds);
        }
      }

      const res = await adminApi.post('/admin/notifications/send', payload);
      if (res.data?.success) {
        const msg = res.data.message || 'Notification dispatched successfully.';
        setSendSuccessMessage(msg);
        toast.success(msg);
        setTitle('');
        setMessage('');
        setActionLabel('');
        setActionUrl('');
        setSelectedPatientIds(new Set());
        setSelectedProviderIds(new Set());
        fetchHistory();
      } else {
        throw new Error(res.data?.message || 'Failed to dispatch notification.');
      }
    } catch (err: any) {
      const errMsg = err.response?.data?.message || err.message || 'Error sending notification.';
      setSendErrorMessage(errMsg);
      toast.error(errMsg);
    } finally {
      setSending(false);
    }
  };

  const handleOpenHistoryDetail = async (broadcastId: string) => {
    setLoadingHistoryDetail(true);
    setSelectedHistoryItem({ _loading: true });
    try {
      const res = await adminApi.get(`/admin/notifications/history/${broadcastId}`);
      if (res.data?.success) {
        setSelectedHistoryItem(res.data.broadcast);
      }
    } catch (err) {
      console.error('Failed to load history details:', err);
      toast.error('Failed to load broadcast delivery audit.');
      setSelectedHistoryItem(null);
    } finally {
      setLoadingHistoryDetail(false);
    }
  };

  const getDeliveryBadgeVariant = (status: string): BadgeVariant => {
    if (status === 'SENT') return 'success';
    if (status === 'PARTIALLY_FAILED' || status === 'QUEUED') return 'warning';
    return 'danger';
  };

  const historyColumns: TableColumn<BroadcastHistoryItem>[] = [
    {
      key: 'title',
      header: 'Title & Message',
      render: (item) => (
        <div style={{ maxWidth: '280px' }}>
          <div style={{ fontWeight: 700, color: tokens.colors.text }}>{item.title}</div>
          <div
            style={{
              fontSize: tokens.fontSize.xs,
              color: tokens.colors.textMuted,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {item.message}
          </div>
        </div>
      ),
    },
    {
      key: 'audience',
      header: 'Audience',
      render: (item) => (
        <div>
          <Badge variant={item.targetAudience === 'PATIENTS' ? 'info' : 'warning'} hideIcon>
            {item.targetAudience}
          </Badge>
          {item.categoryName ? (
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, marginTop: '2px' }}>
              ({item.categoryName})
            </div>
          ) : null}
        </div>
      ),
    },
    { key: 'recipients', header: 'Recipients', render: (item) => <strong>{item.recipientCount}</strong> },
    {
      key: 'status',
      header: 'Delivery Status',
      render: (item) => <Badge variant={getDeliveryBadgeVariant(item.deliveryStatus)}>{item.deliveryStatus}</Badge>,
    },
    {
      key: 'channels',
      header: 'Channel Breakdown',
      hideOnMobile: true,
      render: (item) => (
        <div style={{ fontSize: tokens.fontSize.xs }}>
          <div>
            In-App: <strong style={{ color: tokens.colors.successText }}>{item.channels?.inApp?.sent || item.successfulSends}</strong>
          </div>
          <div style={{ color: tokens.colors.textMuted }}>
            Socket: <strong>{item.channels?.socket?.sent || 0}</strong>
          </div>
          <div style={{ color: tokens.colors.textSubtle }}>
            Push: {item.channels?.push?.sent ? <strong>{item.channels.push.sent}</strong> : 'Web/FCM ready'}
          </div>
        </div>
      ),
    },
    {
      key: 'sentAt',
      header: 'Sent Date/Time',
      hideOnMobile: true,
      render: (item) => (
        <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
          {new Date(item.createdAt).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'by',
      header: 'Created By',
      hideOnMobile: true,
      render: (item) => item.createdBy?.name || 'Admin',
    },
    {
      key: 'details',
      header: 'Details',
      align: 'right',
      render: (item) => (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => handleOpenHistoryDetail(item._id)}
          aria-label={`Inspect ${item.title}`}
          title="Inspect delivery summary"
        >
          <Eye size={14} strokeWidth={2} />
        </Button>
      ),
    },
  ];

  const categoryButtons = [
    { id: 'all', label: 'All Categories', icon: <Layers size={14} strokeWidth={2} aria-hidden="true" /> },
    { id: 'physiotherapy', label: 'Physiotherapy', icon: <Activity size={14} strokeWidth={2} aria-hidden="true" /> },
    { id: 'occupational-therapy', label: 'Occupational Therapy', icon: <HeartHandshake size={14} strokeWidth={2} aria-hidden="true" /> },
    { id: 'elder-care', label: 'Elder Care', icon: <UserCheck size={14} strokeWidth={2} aria-hidden="true" /> },
    { id: 'lab-test', label: 'Laboratory Test', icon: <FlaskConical size={14} strokeWidth={2} aria-hidden="true" /> },
  ];

  return (
    <div className="admin-page-container" style={{ maxWidth: '1360px' }}>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Notification Management</h1>
          <p className="admin-page-subtitle">
            Broadcast targeted alerts to patients and healthcare specialists across Web and Mobile.
          </p>
        </div>

        <div role="tablist" aria-label="Notification workspace tabs" className="admin-tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'PATIENTS'}
            onClick={() => {
              setActiveTab('PATIENTS');
              setSendErrorMessage(null);
              setSendSuccessMessage(null);
            }}
            className={`admin-tab ${activeTab === 'PATIENTS' ? 'admin-tab--active' : ''}`}
          >
            <Users size={16} strokeWidth={2} aria-hidden="true" />
            Patient Notifications
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'PROVIDERS'}
            onClick={() => {
              setActiveTab('PROVIDERS');
              setSendErrorMessage(null);
              setSendSuccessMessage(null);
            }}
            className={`admin-tab ${activeTab === 'PROVIDERS' ? 'admin-tab--active' : ''}`}
          >
            <Stethoscope size={16} strokeWidth={2} aria-hidden="true" />
            Provider Notifications
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'HISTORY'}
            onClick={() => {
              setActiveTab('HISTORY');
              setSendErrorMessage(null);
              setSendSuccessMessage(null);
            }}
            className={`admin-tab ${activeTab === 'HISTORY' ? 'admin-tab--active' : ''}`}
          >
            <Clock size={16} strokeWidth={2} aria-hidden="true" />
            History &amp; Audits
          </button>
        </div>
      </div>

      {sendSuccessMessage ? (
        <div
          role="status"
          style={{
            backgroundColor: tokens.colors.successBg,
            border: `1px solid ${tokens.colors.successBorder}`,
            color: tokens.colors.successText,
            padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
            borderRadius: tokens.radius.md,
            display: 'flex',
            alignItems: 'center',
            gap: tokens.spacing[2],
            fontSize: tokens.fontSize.sm,
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={18} strokeWidth={2} aria-hidden="true" />
          <span>{sendSuccessMessage}</span>
        </div>
      ) : null}

      {sendErrorMessage ? (
        <div
          role="alert"
          style={{
            backgroundColor: tokens.colors.dangerBg,
            border: `1px solid ${tokens.colors.dangerBorder}`,
            color: tokens.colors.dangerText,
            padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
            borderRadius: tokens.radius.md,
            display: 'flex',
            alignItems: 'center',
            gap: tokens.spacing[2],
            fontSize: tokens.fontSize.sm,
            fontWeight: 600,
          }}
        >
          <AlertTriangle size={18} strokeWidth={2} aria-hidden="true" />
          <span>{sendErrorMessage}</span>
        </div>
      ) : null}

      {activeTab !== 'HISTORY' ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
            gap: tokens.spacing[4],
            alignItems: 'start',
          }}
        >
          <Card padding="md">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: tokens.spacing[2],
                marginBottom: tokens.spacing[4],
              }}
            >
              <div>
                <h2 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, margin: 0 }}>
                  Step 1: Select {activeTab === 'PATIENTS' ? 'Patients' : 'Providers'}
                </h2>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, margin: '2px 0 0' }}>
                  Target eligible registered users
                </p>
              </div>
              <Badge variant="info" hideIcon>
                Targeting: {estimatedRecipientCount} {activeTab === 'PATIENTS' ? 'Patients' : 'Providers'}
              </Badge>
            </div>

            {activeTab === 'PATIENTS' ? (
              <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap', marginBottom: tokens.spacing[4] }}>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: tokens.spacing[2],
                    fontSize: tokens.fontSize.sm,
                    fontWeight: 600,
                    cursor: 'pointer',
                    minHeight: '44px',
                    padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                    borderRadius: tokens.radius.sm,
                    backgroundColor: patientSelectionType === 'ALL' ? tokens.colors.primaryLight : tokens.colors.surfaceSubtle,
                    border: `1px solid ${patientSelectionType === 'ALL' ? tokens.colors.primaryBorder : tokens.colors.border}`,
                  }}
                >
                  <input
                    type="radio"
                    name="patientScope"
                    checked={patientSelectionType === 'ALL'}
                    onChange={() => setPatientSelectionType('ALL')}
                  />
                  <span>All Active Patients ({totalPatientsCount})</span>
                </label>

                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: tokens.spacing[2],
                    fontSize: tokens.fontSize.sm,
                    fontWeight: 600,
                    cursor: 'pointer',
                    minHeight: '44px',
                    padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                    borderRadius: tokens.radius.sm,
                    backgroundColor: patientSelectionType === 'CUSTOM' ? tokens.colors.primaryLight : tokens.colors.surfaceSubtle,
                    border: `1px solid ${patientSelectionType === 'CUSTOM' ? tokens.colors.primaryBorder : tokens.colors.border}`,
                  }}
                >
                  <input
                    type="radio"
                    name="patientScope"
                    checked={patientSelectionType === 'CUSTOM'}
                    onChange={() => setPatientSelectionType('CUSTOM')}
                  />
                  <span>Specific Patients ({selectedPatientIds.size})</span>
                </label>
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2], marginBottom: tokens.spacing[4] }}>
                {[
                  { key: 'ALL', label: `All Active (${totalProvidersCount})` },
                  { key: 'CATEGORY', label: 'Filter by Category' },
                  { key: 'CUSTOM', label: `Specific Providers (${selectedProviderIds.size})` },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: tokens.spacing[2],
                      fontSize: tokens.fontSize.sm,
                      fontWeight: 600,
                      cursor: 'pointer',
                      minHeight: '44px',
                      padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                      borderRadius: tokens.radius.sm,
                      backgroundColor:
                        providerSelectionType === opt.key ? tokens.colors.primaryLight : tokens.colors.surfaceSubtle,
                      border: `1px solid ${
                        providerSelectionType === opt.key ? tokens.colors.primaryBorder : tokens.colors.border
                      }`,
                    }}
                  >
                    <input
                      type="radio"
                      name="providerScope"
                      checked={providerSelectionType === opt.key}
                      onChange={() => setProviderSelectionType(opt.key as any)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            )}

            {activeTab === 'PROVIDERS' && providerSelectionType === 'CATEGORY' ? (
              <Card variant="subtle" padding="sm" style={{ marginBottom: tokens.spacing[4] }}>
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted, display: 'block', marginBottom: tokens.spacing[2] }}>
                  Select Healthcare Category:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
                  {categoryButtons.map((cat) => (
                    <Button
                      key={cat.id}
                      type="button"
                      size="sm"
                      variant={providerCategory === cat.id ? 'primary' : 'secondary'}
                      leftIcon={cat.icon}
                      onClick={() => setProviderCategory(cat.id)}
                    >
                      {cat.label}
                    </Button>
                  ))}
                </div>
              </Card>
            ) : null}

            <div style={{ display: 'flex', gap: tokens.spacing[2], marginBottom: tokens.spacing[3], alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '200px' }}>
                <Input
                  label={activeTab === 'PATIENTS' ? 'Search patients' : 'Search providers'}
                  type="text"
                  placeholder={
                    activeTab === 'PATIENTS'
                      ? 'Patient name, Vitlojas ID, phone'
                      : 'Provider name, Vitlojas ID, phone'
                  }
                  value={activeTab === 'PATIENTS' ? patientSearch : providerSearch}
                  onChange={(e) =>
                    activeTab === 'PATIENTS' ? setPatientSearch(e.target.value) : setProviderSearch(e.target.value)
                  }
                  leftAdornment={<Search size={16} strokeWidth={2} aria-hidden="true" />}
                />
              </div>

              {(activeTab === 'PATIENTS' ? patientSelectionType === 'CUSTOM' : providerSelectionType === 'CUSTOM') ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={activeTab === 'PATIENTS' ? handleToggleSelectAllPatients : handleToggleSelectAllProviders}
                  leftIcon={<CheckSquare size={14} strokeWidth={2} />}
                >
                  Select All
                </Button>
              ) : null}
            </div>

            <div style={{ maxHeight: '360px', overflowY: 'auto' }}>
              {activeTab === 'PATIENTS' ? (
                <Table
                  caption="Eligible patient recipients"
                  loading={loadingPatients}
                  data={patients}
                  rowKey={(p) => p.userId}
                  onRowClick={patientSelectionType === 'CUSTOM' ? (p) => handleTogglePatient(p.userId) : undefined}
                  emptyState={<EmptyState title="No matching patient records" />}
                  columns={[
                    ...(patientSelectionType === 'CUSTOM'
                      ? [
                          {
                            key: 'sel',
                            header: 'Select',
                            render: (p: Recipient) => (
                              <input
                                type="checkbox"
                                aria-label={`Select ${p.name}`}
                                checked={selectedPatientIds.has(p.userId)}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  handleTogglePatient(p.userId);
                                }}
                                style={{ width: '18px', height: '18px' }}
                              />
                            ),
                          } as TableColumn<Recipient>,
                        ]
                      : []),
                    { key: 'name', header: 'Patient Name', render: (p) => <strong>{p.name}</strong> },
                    { key: 'id', header: 'Vitlojas ID', render: (p) => <span style={{ color: tokens.colors.primary, fontFamily: 'monospace' }}>{p.carePulseId}</span> },
                    { key: 'phone', header: 'Phone', hideOnMobile: true, render: (p) => p.phone },
                    { key: 'status', header: 'Status', render: (p) => <Badge variant="success">{p.status}</Badge> },
                  ]}
                />
              ) : (
                <Table
                  caption="Eligible provider recipients"
                  loading={loadingProviders}
                  data={providers}
                  rowKey={(p) => p.userId}
                  onRowClick={providerSelectionType === 'CUSTOM' ? (p) => handleToggleProvider(p.userId) : undefined}
                  emptyState={<EmptyState title="No matching provider records" />}
                  columns={[
                    ...(providerSelectionType === 'CUSTOM'
                      ? [
                          {
                            key: 'sel',
                            header: 'Select',
                            render: (p: Recipient) => (
                              <input
                                type="checkbox"
                                aria-label={`Select ${p.name}`}
                                checked={selectedProviderIds.has(p.userId)}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  handleToggleProvider(p.userId);
                                }}
                                style={{ width: '18px', height: '18px' }}
                              />
                            ),
                          } as TableColumn<Recipient>,
                        ]
                      : []),
                    { key: 'name', header: 'Provider Name', render: (p) => <strong>{p.name}</strong> },
                    { key: 'id', header: 'Vitlojas ID', render: (p) => <span style={{ color: tokens.colors.primary, fontFamily: 'monospace' }}>{p.carePulseId}</span> },
                    { key: 'cat', header: 'Category', hideOnMobile: true, render: (p) => p.categoryName },
                    {
                      key: 'ver',
                      header: 'Verification',
                      render: (p) => (
                        <Badge variant={p.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                          {p.verificationStatus}
                        </Badge>
                      ),
                    },
                  ]}
                />
              )}
            </div>
          </Card>

          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <Card padding="md">
              <div style={{ marginBottom: tokens.spacing[3] }}>
                <h2 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, margin: 0 }}>
                  Step 2: Compose Notification
                </h2>
                <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, margin: '2px 0 0' }}>
                  Enter announcement title, body copy, and optional deep link.
                </p>
              </div>

              <div style={{ marginBottom: tokens.spacing[4] }}>
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted, display: 'block', marginBottom: tokens.spacing[2] }}>
                  Quick Preset Templates:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
                  {activeTab === 'PATIENTS' ? (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          handleApplyPreset({
                            title: 'New Booking Feature Available',
                            message:
                              'You can now book verified healthcare professionals for home visits through Vitlojas with zero advance payment.',
                            actionLabel: 'Book a Specialist',
                            actionUrl: '/services',
                          })
                        }
                      >
                        Feature Launch
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          handleApplyPreset({
                            title: 'Health Check Reminder',
                            message:
                              'Stay ahead of your health goals. Schedule your regular physiotherapy or senior wellness check today.',
                            actionLabel: 'View Services',
                            actionUrl: '/services',
                          })
                        }
                      >
                        Health Reminder
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          handleApplyPreset({
                            title: 'High Demand for Home Visits',
                            message:
                              'A surge in home healthcare visits has been detected in your area. Turn on "Ready to Work" to receive eligible requests.',
                            actionLabel: 'Open Dashboard',
                            actionUrl: '/provider/dashboard',
                          })
                        }
                      >
                        Surge Demand Alert
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          handleApplyPreset({
                            title: 'Platform Payout Update',
                            message:
                              'Weekly earnings settlement cycle has been initiated. Check your earnings summary in your Vitlojas dashboard.',
                            actionLabel: 'View Earnings',
                            actionUrl: '/provider/earnings',
                          })
                        }
                      >
                        Payout Notice
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <form
                ref={composerFormRef}
                onSubmit={handleInitiateSend}
                noValidate
                style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
              >
                <Input
                  name="notifTitle"
                  label="Notification Title"
                  required
                  maxLength={120}
                  placeholder="e.g., New Booking Feature Available"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (titleError && e.target.value.trim()) setTitleError('');
                  }}
                  onBlur={() => setTitleError(!title.trim() ? 'Enter a notification title.' : '')}
                  error={titleError}
                  helperText={`${title.length} / 120 characters`}
                />

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: tokens.spacing[1] }}>
                    <label htmlFor="notifMessageBody" className="form-label" style={{ marginBottom: 0 }}>
                      Message Body <span style={{ color: tokens.colors.danger }}>*</span>
                    </label>
                    <span style={{ fontSize: tokens.fontSize.xs, color: message.length > 500 ? tokens.colors.danger : tokens.colors.textMuted }}>
                      {message.length} / 600
                    </span>
                  </div>
                  <textarea
                    id="notifMessageBody"
                    name="notifMessage"
                    required
                    maxLength={600}
                    rows={4}
                    aria-invalid={Boolean(messageError) || undefined}
                    placeholder="Enter the full notification message text..."
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (messageError && e.target.value.trim()) setMessageError('');
                    }}
                    onBlur={() => setMessageError(!message.trim() ? 'Enter notification message text.' : '')}
                    className="form-textarea"
                  />
                  {messageError ? <div role="alert" className="ui-field__error">{messageError}</div> : null}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: tokens.spacing[3] }}>
                  <Input
                    label="Action Button Label (Optional)"
                    type="text"
                    maxLength={50}
                    placeholder="e.g., Book Specialist"
                    value={actionLabel}
                    onChange={(e) => setActionLabel(e.target.value)}
                  />
                  <Input
                    label="Destination Route (Optional)"
                    type="text"
                    maxLength={150}
                    placeholder="e.g., /services"
                    value={actionUrl}
                    onChange={(e) => setActionUrl(e.target.value)}
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={sending}
                  disabled={estimatedRecipientCount === 0}
                  leftIcon={<Send size={16} strokeWidth={2} />}
                >
                  Broadcast to {estimatedRecipientCount} {activeTab === 'PATIENTS' ? 'Patients' : 'Providers'}
                </Button>
              </form>
            </Card>

            <Card variant="subtle" padding="md">
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], marginBottom: tokens.spacing[2] }}>
                <Smartphone size={16} strokeWidth={2} color={tokens.colors.primary} aria-hidden="true" />
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.text }}>
                  Live Notification Preview ({activeTab === 'PATIENTS' ? 'Patient Screen' : 'Provider Screen'})
                </span>
              </div>

              <Card padding="sm">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: tokens.spacing[2] }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                    <div
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: tokens.radius.xs,
                        backgroundColor: tokens.colors.primary,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: tokens.colors.textInverse,
                      }}
                    >
                      <Bell size={13} strokeWidth={2} aria-hidden="true" />
                    </div>
                    <strong style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary }}>Vitlojas</strong>
                  </div>
                  <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle }}>Just now</span>
                </div>

                <div style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, color: tokens.colors.text, marginBottom: '4px' }}>
                  {title.trim() || 'Notification Title Preview'}
                </div>

                <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary, lineHeight: 1.5, marginBottom: actionLabel.trim() ? tokens.spacing[2] : 0 }}>
                  {message.trim() || 'Your composed message text will display here to users upon delivery.'}
                </div>

                {actionLabel.trim() ? (
                  <Badge variant="info" hideIcon>{actionLabel} &rarr;</Badge>
                ) : null}
              </Card>
            </Card>
          </div>
        </div>
      ) : (
        <Card padding="md">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              flexWrap: 'wrap',
              gap: tokens.spacing[3],
              marginBottom: tokens.spacing[4],
            }}
          >
            <div>
              <h2 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, margin: 0 }}>
                Notification History &amp; Delivery Logs
              </h2>
              <p style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, margin: '2px 0 0' }}>
                Audit trail of administrative broadcast alerts
              </p>
            </div>

            <div style={{ display: 'flex', gap: tokens.spacing[3], flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ minWidth: '170px' }}>
                <Select
                  label="Audience"
                  value={historyAudienceFilter}
                  onChange={(e: any) => setHistoryAudienceFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All Audiences' },
                    { value: 'PATIENTS', label: 'Patients Only' },
                    { value: 'PROVIDERS', label: 'Providers Only' },
                  ]}
                />
              </div>

              <div style={{ minWidth: '170px' }}>
                <Select
                  label="Delivery Status"
                  value={historyStatusFilter}
                  onChange={(e) => setHistoryStatusFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All Statuses' },
                    { value: 'SENT', label: 'Sent' },
                    { value: 'PARTIALLY_FAILED', label: 'Partially Failed' },
                    { value: 'FAILED', label: 'Failed' },
                  ]}
                />
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={loadingHistory}
                onClick={fetchHistory}
                leftIcon={<RefreshCw size={14} strokeWidth={2} />}
              >
                Refresh
              </Button>
            </div>
          </div>

          <Table
            caption="Broadcast notification history"
            columns={historyColumns}
            data={historyItems}
            rowKey={(item) => item._id}
            loading={loadingHistory}
            emptyState={
              <EmptyState
                icon={<Bell size={24} strokeWidth={2} />}
                title="No broadcast logs found"
                description="No notification broadcast logs match your selected filters."
              />
            }
          />
        </Card>
      )}

      <ConfirmDialog
        open={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={handleConfirmSend}
        confirmVariant="primary"
        confirmLabel="Confirm & Send"
        title="Confirm Broadcast Notification"
        message={`Send "${title.trim()}" to ${estimatedRecipientCount} ${
          activeTab === 'PATIENTS' ? 'Patients' : 'Providers'
        }?`}
      >
        {actionLabel ? (
          <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
            Action: <strong style={{ color: tokens.colors.primary }}>{actionLabel} ({actionUrl || 'Default'})</strong>
          </div>
        ) : null}
      </ConfirmDialog>

      <Modal
        open={Boolean(selectedHistoryItem)}
        onClose={() => setSelectedHistoryItem(null)}
        title={selectedHistoryItem?.title || 'Broadcast Delivery Audit'}
        size="md"
        footer={
          <Button variant="primary" size="sm" onClick={() => setSelectedHistoryItem(null)}>
            Close Summary
          </Button>
        }
      >
        {loadingHistoryDetail || selectedHistoryItem?._loading ? (
          <SkeletonCard lines={4} />
        ) : selectedHistoryItem ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
            <Card variant="subtle" padding="sm">
              <p style={{ margin: 0, fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, lineHeight: 1.5 }}>
                {selectedHistoryItem.message}
              </p>
              {selectedHistoryItem.actionLabel ? (
                <div style={{ marginTop: tokens.spacing[2], fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontWeight: 700 }}>
                  Button: {selectedHistoryItem.actionLabel} &rarr; Destination: {selectedHistoryItem.actionUrl || 'N/A'}
                </div>
              ) : null}
            </Card>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: tokens.spacing[3] }}>
              <Card variant="subtle" padding="sm" style={{ textAlign: 'center' }}>
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.successText, textTransform: 'uppercase' }}>
                  In-App DB
                </span>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.success, marginTop: '4px' }}>
                  {selectedHistoryItem.channels?.inApp?.sent ?? selectedHistoryItem.successfulSends}
                </div>
              </Card>

              <Card variant="subtle" padding="sm" style={{ textAlign: 'center' }}>
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.infoText, textTransform: 'uppercase' }}>
                  Real-Time Socket
                </span>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.info, marginTop: '4px' }}>
                  {selectedHistoryItem.channels?.socket?.sent ?? 0}
                </div>
              </Card>

              <Card variant="subtle" padding="sm" style={{ textAlign: 'center' }}>
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted, textTransform: 'uppercase' }}>
                  Push Channel
                </span>
                <div style={{ fontSize: tokens.fontSize.xl, fontWeight: 700, color: tokens.colors.text, marginTop: '4px' }}>
                  {selectedHistoryItem.channels?.push?.sent ?? 0}
                </div>
              </Card>
            </div>

            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted, borderTop: `1px solid ${tokens.colors.border}`, paddingTop: tokens.spacing[3], display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
              <div>
                Target: <strong>{selectedHistoryItem.targetAudience}</strong> ({selectedHistoryItem.recipientCount} recipients)
              </div>
              <div>
                By: <strong>{selectedHistoryItem.createdBy?.name || 'Admin'}</strong> at{' '}
                {new Date(selectedHistoryItem.createdAt).toLocaleString('en-IN')}
              </div>
            </div>

            {selectedHistoryItem.recipientsSummary && selectedHistoryItem.recipientsSummary.length > 0 ? (
              <div>
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.text, display: 'block', marginBottom: tokens.spacing[2] }}>
                  Sample Recipient Delivery Audit ({selectedHistoryItem.recipientsSummary.length}):
                </span>
                <Table
                  caption="Sample recipient delivery audit"
                  data={selectedHistoryItem.recipientsSummary}
                  rowKey={(r: any) => `${r.carePulseId || ''}-${r.name || ''}-${r.phone || r.status || ''}`}
                  columns={[
                    { key: 'name', header: 'Name', render: (r: any) => <strong>{r.name}</strong> },
                    { key: 'id', header: 'Vitlojas ID', render: (r: any) => r.carePulseId || 'N/A' },
                    { key: 'status', header: 'Status', render: (r: any) => <Badge variant="success">{r.status}</Badge> },
                  ]}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default NotificationManagementPage;
