import React, { useState, useEffect, useMemo } from 'react';
import adminApi from '../api/adminClient';
import {
  Bell,
  Users,
  Stethoscope,
  Send,
  Search,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Eye,
  X,
  ExternalLink,
  Smartphone,
  Radio,
  Clock,
  Layers,
  Shield,
  Activity,
  HeartHandshake,
  UserCheck,
  FlaskConical,
  CheckSquare,
  Square,
  HelpCircle,
  Info,
} from 'lucide-react';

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
  // Navigation Tabs: 'PATIENTS' | 'PROVIDERS' | 'HISTORY'
  const [activeTab, setActiveTab] = useState<'PATIENTS' | 'PROVIDERS' | 'HISTORY'>('PATIENTS');

  // -------------------------------------------------------------
  // RECIPIENT SELECTION STATE
  // -------------------------------------------------------------
  // For Patients Tab
  const [patientSelectionType, setPatientSelectionType] = useState<'ALL' | 'CUSTOM'>('ALL');
  const [patientSearch, setPatientSearch] = useState('');
  const [patients, setPatients] = useState<Recipient[]>([]);
  const [totalPatientsCount, setTotalPatientsCount] = useState<number>(0);
  const [selectedPatientIds, setSelectedPatientIds] = useState<Set<string>>(new Set());
  const [loadingPatients, setLoadingPatients] = useState(false);

  // For Providers Tab
  const [providerSelectionType, setProviderSelectionType] = useState<'ALL' | 'CATEGORY' | 'CUSTOM'>('ALL');
  const [providerCategory, setProviderCategory] = useState<string>('all');
  const [providerSearch, setProviderSearch] = useState('');
  const [providers, setProviders] = useState<Recipient[]>([]);
  const [totalProvidersCount, setTotalProvidersCount] = useState<number>(0);
  const [selectedProviderIds, setSelectedProviderIds] = useState<Set<string>>(new Set());
  const [loadingProviders, setLoadingProviders] = useState(false);

  // -------------------------------------------------------------
  // MESSAGE COMPOSER STATE
  // -------------------------------------------------------------
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [actionLabel, setActionLabel] = useState('');
  const [actionUrl, setActionUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [sendSuccessMessage, setSendSuccessMessage] = useState<string | null>(null);
  const [sendErrorMessage, setSendErrorMessage] = useState<string | null>(null);

  // Confirmation Modal
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // -------------------------------------------------------------
  // NOTIFICATION HISTORY STATE
  // -------------------------------------------------------------
  const [historyItems, setHistoryItems] = useState<BroadcastHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyAudienceFilter, setHistoryAudienceFilter] = useState<'ALL' | 'PATIENTS' | 'PROVIDERS'>('ALL');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('ALL');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<any | null>(null);
  const [loadingHistoryDetail, setLoadingHistoryDetail] = useState(false);

  // -------------------------------------------------------------
  // FETCH RECIPIENTS: PATIENTS
  // -------------------------------------------------------------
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

  // -------------------------------------------------------------
  // FETCH RECIPIENTS: PROVIDERS
  // -------------------------------------------------------------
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

  // -------------------------------------------------------------
  // FETCH NOTIFICATION HISTORY
  // -------------------------------------------------------------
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

  // Debounced search on patients
  useEffect(() => {
    if (activeTab === 'PATIENTS') {
      const timer = setTimeout(fetchPatients, 300);
      return () => clearTimeout(timer);
    }
  }, [activeTab, patientSearch]);

  // Debounced search on providers
  useEffect(() => {
    if (activeTab === 'PROVIDERS') {
      const timer = setTimeout(fetchProviders, 300);
      return () => clearTimeout(timer);
    }
  }, [activeTab, providerSearch, providerSelectionType, providerCategory]);

  // Fetch history when history tab or filters change
  useEffect(() => {
    if (activeTab === 'HISTORY') {
      fetchHistory();
    }
  }, [activeTab, historyAudienceFilter, historyStatusFilter]);

  // Calculate actual recipient count for current selection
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

  // Quick Preset Handlers
  const handleApplyPreset = (preset: { title: string; message: string; actionLabel?: string; actionUrl?: string }) => {
    setTitle(preset.title);
    setMessage(preset.message);
    if (preset.actionLabel) setActionLabel(preset.actionLabel);
    if (preset.actionUrl) setActionUrl(preset.actionUrl);
  };

  // Select all currently visible patients
  const handleToggleSelectAllPatients = () => {
    if (selectedPatientIds.size === patients.length && patients.length > 0) {
      setSelectedPatientIds(new Set());
    } else {
      setSelectedPatientIds(new Set(patients.map((p) => p.userId)));
    }
  };

  // Select all currently visible providers
  const handleToggleSelectAllProviders = () => {
    if (selectedProviderIds.size === providers.length && providers.length > 0) {
      setSelectedProviderIds(new Set());
    } else {
      setSelectedProviderIds(new Set(providers.map((p) => p.userId)));
    }
  };

  // Toggle single patient selection
  const handleTogglePatient = (userId: string) => {
    setSelectedPatientIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  // Toggle single provider selection
  const handleToggleProvider = (userId: string) => {
    setSelectedProviderIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  // Initiate Send: Validation & Trigger Confirmation Modal
  const handleInitiateSend = (e: React.FormEvent) => {
    e.preventDefault();
    setSendErrorMessage(null);
    setSendSuccessMessage(null);

    if (!title.trim()) {
      const msg = 'Please enter a notification title.';
      setSendErrorMessage(msg);
      alert(msg);
      return;
    }
    if (!message.trim()) {
      const msg = 'Please enter notification message content.';
      setSendErrorMessage(msg);
      alert(msg);
      return;
    }
    if (estimatedRecipientCount === 0) {
      const msg = 'Please select at least one eligible recipient before sending.';
      setSendErrorMessage(msg);
      alert(msg);
      return;
    }

    setShowConfirmModal(true);
  };

  // Execute Send Dispatch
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
        setSendSuccessMessage(res.data.message || 'Notification dispatched successfully!');
        // Reset composer inputs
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
      setSendErrorMessage(err.response?.data?.message || err.message || 'Error sending notification.');
    } finally {
      setSending(false);
    }
  };

  // Inspect History Detail Modal
  const handleOpenHistoryDetail = async (broadcastId: string) => {
    setLoadingHistoryDetail(true);
    try {
      const res = await adminApi.get(`/admin/notifications/history/${broadcastId}`);
      if (res.data?.success) {
        setSelectedHistoryItem(res.data.broadcast);
      }
    } catch (err) {
      console.error('Failed to load history details:', err);
    } finally {
      setLoadingHistoryDetail(false);
    }
  };

  return (
    <div style={{ padding: '1.25rem', maxWidth: '1360px', margin: '0 auto' }}>
      {/* 1. PAGE HEADER & STATS BAR */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: '#0284c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white',
                boxShadow: '0 4px 10px rgba(2, 132, 199, 0.25)',
              }}
            >
              <Bell size={22} />
            </div>
            <div>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 900, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
                Notification Management
              </h1>
              <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '2px 0 0' }}>
                Broadcast targeted alerts to patients and healthcare specialists across Web and Mobile
              </p>
            </div>
          </div>
        </div>

        {/* Tab Selector Buttons */}
        <div
          style={{
            display: 'flex',
            backgroundColor: '#e2e8f0',
            borderRadius: '12px',
            padding: '4px',
            gap: '4px',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setActiveTab('PATIENTS');
              setSendErrorMessage(null);
              setSendSuccessMessage(null);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '8px',
              fontSize: '0.85rem',
              fontWeight: 800,
              border: 'none',
              cursor: 'pointer',
              backgroundColor: activeTab === 'PATIENTS' ? '#ffffff' : 'transparent',
              color: activeTab === 'PATIENTS' ? '#0284c7' : '#475569',
              boxShadow: activeTab === 'PATIENTS' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              transition: 'all 0.15s ease',
            }}
          >
            <Users size={16} /> Patient Notifications
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('PROVIDERS');
              setSendErrorMessage(null);
              setSendSuccessMessage(null);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '8px',
              fontSize: '0.85rem',
              fontWeight: 800,
              border: 'none',
              cursor: 'pointer',
              backgroundColor: activeTab === 'PROVIDERS' ? '#ffffff' : 'transparent',
              color: activeTab === 'PROVIDERS' ? '#0284c7' : '#475569',
              boxShadow: activeTab === 'PROVIDERS' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              transition: 'all 0.15s ease',
            }}
          >
            <Stethoscope size={16} /> Provider Notifications
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('HISTORY');
              setSendErrorMessage(null);
              setSendSuccessMessage(null);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '8px',
              fontSize: '0.85rem',
              fontWeight: 800,
              border: 'none',
              cursor: 'pointer',
              backgroundColor: activeTab === 'HISTORY' ? '#ffffff' : 'transparent',
              color: activeTab === 'HISTORY' ? '#0284c7' : '#475569',
              boxShadow: activeTab === 'HISTORY' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              transition: 'all 0.15s ease',
            }}
          >
            <Clock size={16} /> History & Audits
          </button>
        </div>
      </div>

      {/* FEEDBACK BANNERS */}
      {sendSuccessMessage && (
        <div
          style={{
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#15803d',
            padding: '12px 16px',
            borderRadius: '12px',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.85rem',
            fontWeight: 700,
          }}
        >
          <CheckCircle size={18} color="#16a34a" /> {sendSuccessMessage}
        </div>
      )}

      {sendErrorMessage && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecdd3',
            color: '#991b1b',
            padding: '12px 16px',
            borderRadius: '12px',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.85rem',
            fontWeight: 700,
          }}
        >
          <AlertTriangle size={18} color="#dc2626" /> {sendErrorMessage}
        </div>
      )}

      {/* ==============================================================
          TAB 1: PATIENT NOTIFICATIONS & TAB 2: PROVIDER NOTIFICATIONS
          ============================================================== */}
      {activeTab !== 'HISTORY' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1.25rem', alignItems: 'start' }}>
          {/* LEFT COLUMN: RECIPIENT SELECTION */}
          <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', backgroundColor: '#ffffff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                  Step 1: Select {activeTab === 'PATIENTS' ? 'Patients' : 'Providers'}
                </h2>
                <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '2px 0 0' }}>
                  Target eligible registered users in the database
                </p>
              </div>
              <span
                style={{
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                }}
              >
                Targeting: {estimatedRecipientCount} {activeTab === 'PATIENTS' ? 'Patients' : 'Providers'}
              </span>
            </div>

            {/* SELECTION SCOPE RADIO BUTTONS */}
            {activeTab === 'PATIENTS' ? (
              <div style={{ display: 'flex', gap: '0.8rem', marginBottom: '1rem' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    backgroundColor: patientSelectionType === 'ALL' ? '#f0f9ff' : '#f8fafc',
                    border: patientSelectionType === 'ALL' ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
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
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    backgroundColor: patientSelectionType === 'CUSTOM' ? '#f0f9ff' : '#f8fafc',
                    border: patientSelectionType === 'CUSTOM' ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                  }}
                >
                  <input
                    type="radio"
                    name="patientScope"
                    checked={patientSelectionType === 'CUSTOM'}
                    onChange={() => setPatientSelectionType('CUSTOM')}
                  />
                  <span>Select Specific Patients ({selectedPatientIds.size})</span>
                </label>
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '1rem' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    backgroundColor: providerSelectionType === 'ALL' ? '#f0f9ff' : '#f8fafc',
                    border: providerSelectionType === 'ALL' ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                  }}
                >
                  <input
                    type="radio"
                    name="providerScope"
                    checked={providerSelectionType === 'ALL'}
                    onChange={() => setProviderSelectionType('ALL')}
                  />
                  <span>All Active Providers ({totalProvidersCount})</span>
                </label>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    backgroundColor: providerSelectionType === 'CATEGORY' ? '#f0f9ff' : '#f8fafc',
                    border: providerSelectionType === 'CATEGORY' ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                  }}
                >
                  <input
                    type="radio"
                    name="providerScope"
                    checked={providerSelectionType === 'CATEGORY'}
                    onChange={() => setProviderSelectionType('CATEGORY')}
                  />
                  <span>Filter by Service Category</span>
                </label>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    backgroundColor: providerSelectionType === 'CUSTOM' ? '#f0f9ff' : '#f8fafc',
                    border: providerSelectionType === 'CUSTOM' ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                  }}
                >
                  <input
                    type="radio"
                    name="providerScope"
                    checked={providerSelectionType === 'CUSTOM'}
                    onChange={() => setProviderSelectionType('CUSTOM')}
                  />
                  <span>Select Specific Providers ({selectedProviderIds.size})</span>
                </label>
              </div>
            )}

            {/* PROVIDER CATEGORY FILTER PILLS */}
            {activeTab === 'PROVIDERS' && providerSelectionType === 'CATEGORY' && (
              <div style={{ backgroundColor: '#f8fafc', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#475569', display: 'block', marginBottom: '6px' }}>
                  Select Healthcare Category:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {[
                    { id: 'all', label: 'All Categories', icon: <Layers size={13} /> },
                    { id: 'physiotherapy', label: 'Physiotherapy', icon: <Activity size={13} /> },
                    { id: 'occupational-therapy', label: 'Occupational Therapy', icon: <HeartHandshake size={13} /> },
                    { id: 'elder-care', label: 'Elder Care', icon: <UserCheck size={13} /> },
                    { id: 'lab-test', label: 'Laboratory Test', icon: <FlaskConical size={13} /> },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setProviderCategory(cat.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        border: providerCategory === cat.id ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                        backgroundColor: providerCategory === cat.id ? '#e0f2fe' : '#ffffff',
                        color: providerCategory === cat.id ? '#0369a1' : '#475569',
                        cursor: 'pointer',
                      }}
                    >
                      {cat.icon} {cat.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* SEARCH AND SELECT ALL HEADER */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '10px' }} />
                <input
                  type="text"
                  placeholder={
                    activeTab === 'PATIENTS'
                      ? 'Search patient name, Vitlojas ID, phone...'
                      : 'Search provider name, Vitlojas ID, phone...'
                  }
                  value={activeTab === 'PATIENTS' ? patientSearch : providerSearch}
                  onChange={(e) => (activeTab === 'PATIENTS' ? setPatientSearch(e.target.value) : setProviderSearch(e.target.value))}
                  className="form-input"
                  style={{ paddingLeft: '32px', fontSize: '0.8rem', height: '34px', borderRadius: '8px' }}
                />
              </div>

              {(activeTab === 'PATIENTS' ? patientSelectionType === 'CUSTOM' : providerSelectionType === 'CUSTOM') && (
                <button
                  type="button"
                  onClick={activeTab === 'PATIENTS' ? handleToggleSelectAllPatients : handleToggleSelectAllProviders}
                  className="btn btn-outline btn-sm"
                  style={{ height: '34px', fontSize: '0.75rem', fontWeight: 700, borderRadius: '8px', whiteSpace: 'nowrap' }}
                >
                  <CheckSquare size={13} /> Select All
                </button>
              )}
            </div>

            {/* RECIPIENT TABLE / LIST */}
            <div
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                overflow: 'hidden',
                maxHeight: '340px',
                overflowY: 'auto',
              }}
            >
              {activeTab === 'PATIENTS' ? (
                loadingPatients ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                    <RefreshCw size={20} className="spin" style={{ margin: '0 auto 6px' }} />
                    <span style={{ fontSize: '0.8rem' }}>Loading active patients...</span>
                  </div>
                ) : patients.length === 0 ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>
                    No matching patient records found.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                        {patientSelectionType === 'CUSTOM' && <th style={{ padding: '8px 10px', width: '32px' }}></th>}
                        <th style={{ padding: '8px 10px' }}>Patient Name</th>
                        <th style={{ padding: '8px 10px' }}>Vitlojas ID</th>
                        <th style={{ padding: '8px 10px' }}>Phone</th>
                        <th style={{ padding: '8px 10px' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {patients.map((p) => {
                        const isSelected = selectedPatientIds.has(p.userId);
                        return (
                          <tr
                            key={p.userId}
                            onClick={() => patientSelectionType === 'CUSTOM' && handleTogglePatient(p.userId)}
                            style={{
                              borderBottom: '1px solid #f1f5f9',
                              backgroundColor: isSelected && patientSelectionType === 'CUSTOM' ? '#f0f9ff' : 'transparent',
                              cursor: patientSelectionType === 'CUSTOM' ? 'pointer' : 'default',
                            }}
                          >
                            {patientSelectionType === 'CUSTOM' && (
                              <td style={{ padding: '8px 10px' }}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleTogglePatient(p.userId)}
                                />
                              </td>
                            )}
                            <td style={{ padding: '8px 10px', fontWeight: 700, color: '#0f172a' }}>{p.name}</td>
                            <td style={{ padding: '8px 10px', color: '#0284c7', fontWeight: 600 }}>{p.carePulseId}</td>
                            <td style={{ padding: '8px 10px', color: '#64748b' }}>{p.phone}</td>
                            <td style={{ padding: '8px 10px' }}>
                              <span
                                style={{
                                  backgroundColor: '#dcfce7',
                                  color: '#15803d',
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  padding: '2px 6px',
                                  borderRadius: '999px',
                                }}
                              >
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              ) : (
                /* PROVIDERS TABLE */
                loadingProviders ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                    <RefreshCw size={20} className="spin" style={{ margin: '0 auto 6px' }} />
                    <span style={{ fontSize: '0.8rem' }}>Loading active providers...</span>
                  </div>
                ) : providers.length === 0 ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>
                    No matching provider records found.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                        {providerSelectionType === 'CUSTOM' && <th style={{ padding: '8px 10px', width: '32px' }}></th>}
                        <th style={{ padding: '8px 10px' }}>Provider Name</th>
                        <th style={{ padding: '8px 10px' }}>Vitlojas ID</th>
                        <th style={{ padding: '8px 10px' }}>Category</th>
                        <th style={{ padding: '8px 10px' }}>Verification</th>
                      </tr>
                    </thead>
                    <tbody>
                      {providers.map((p) => {
                        const isSelected = selectedProviderIds.has(p.userId);
                        return (
                          <tr
                            key={p.userId}
                            onClick={() => providerSelectionType === 'CUSTOM' && handleToggleProvider(p.userId)}
                            style={{
                              borderBottom: '1px solid #f1f5f9',
                              backgroundColor: isSelected && providerSelectionType === 'CUSTOM' ? '#f0f9ff' : 'transparent',
                              cursor: providerSelectionType === 'CUSTOM' ? 'pointer' : 'default',
                            }}
                          >
                            {providerSelectionType === 'CUSTOM' && (
                              <td style={{ padding: '8px 10px' }}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleToggleProvider(p.userId)}
                                />
                              </td>
                            )}
                            <td style={{ padding: '8px 10px', fontWeight: 700, color: '#0f172a' }}>{p.name}</td>
                            <td style={{ padding: '8px 10px', color: '#0284c7', fontWeight: 600 }}>{p.carePulseId}</td>
                            <td style={{ padding: '8px 10px', color: '#475569' }}>{p.categoryName}</td>
                            <td style={{ padding: '8px 10px' }}>
                              <span
                                style={{
                                  backgroundColor: p.verificationStatus === 'VERIFIED' ? '#dcfce7' : '#fef3c7',
                                  color: p.verificationStatus === 'VERIFIED' ? '#15803d' : '#b45309',
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  padding: '2px 6px',
                                  borderRadius: '999px',
                                }}
                              >
                                {p.verificationStatus}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: MESSAGE COMPOSER & LIVE PREVIEW */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* COMPOSER CARD */}
            <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', backgroundColor: '#ffffff' }}>
              <div style={{ marginBottom: '1rem' }}>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                  Step 2: Compose Notification
                </h2>
                <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '2px 0 0' }}>
                  Compose announcement text, button label, and destination URL
                </p>
              </div>

              {/* QUICK PRESETS */}
              <div style={{ marginBottom: '1rem' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b', display: 'block', marginBottom: '4px' }}>
                  Quick Preset Templates:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {activeTab === 'PATIENTS' ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          handleApplyPreset({
                            title: 'New Booking Feature Available',
                            message: 'You can now book verified healthcare professionals for home visits through Vitlojas with zero advance payment.',
                            actionLabel: 'Book a Specialist',
                            actionUrl: '/services',
                          })
                        }
                        style={{ padding: '4px 8px', borderRadius: '6px', fontSize: '0.7rem', backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', cursor: 'pointer' }}
                      >
                        Feature Launch
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleApplyPreset({
                            title: 'Health Check Reminder',
                            message: 'Stay ahead of your health goals. Schedule your regular physiotherapy or senior wellness check today.',
                            actionLabel: 'View Services',
                            actionUrl: '/services',
                          })
                        }
                        style={{ padding: '4px 8px', borderRadius: '6px', fontSize: '0.7rem', backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', cursor: 'pointer' }}
                      >
                        Health Reminder
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          handleApplyPreset({
                            title: 'High Demand for Home Visits',
                            message: 'A surge in home healthcare visits has been detected in your area. Turn on "Ready to Work" to receive eligible requests.',
                            actionLabel: 'Open Dashboard',
                            actionUrl: '/provider/dashboard',
                          })
                        }
                        style={{ padding: '4px 8px', borderRadius: '6px', fontSize: '0.7rem', backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', cursor: 'pointer' }}
                      >
                        Surge Demand Alert
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleApplyPreset({
                            title: 'Platform Payout Update',
                            message: 'Weekly earnings settlement cycle has been initiated. Check your earnings summary in your Vitlojas dashboard.',
                            actionLabel: 'View Earnings',
                            actionUrl: '/provider/earnings',
                          })
                        }
                        style={{ padding: '4px 8px', borderRadius: '6px', fontSize: '0.7rem', backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', cursor: 'pointer' }}
                      >
                        Payout Notice
                      </button>
                    </>
                  )}
                </div>
              </div>

              <form onSubmit={handleInitiateSend}>
                {/* TITLE INPUT */}
                <div style={{ marginBottom: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: 800, color: '#334155' }}>
                      Notification Title <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <span style={{ fontSize: '0.7rem', color: title.length > 100 ? '#ef4444' : '#94a3b8' }}>
                      {title.length} / 120
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="e.g. New Booking Feature Available"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="form-input"
                    style={{ fontSize: '0.85rem', borderRadius: '8px' }}
                  />
                </div>

                {/* MESSAGE TEXTAREA */}
                <div style={{ marginBottom: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: 800, color: '#334155' }}>
                      Message Body <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <span style={{ fontSize: '0.7rem', color: message.length > 500 ? '#ef4444' : '#94a3b8' }}>
                      {message.length} / 600
                    </span>
                  </div>
                  <textarea
                    required
                    maxLength={600}
                    rows={4}
                    placeholder="Enter the full notification message text..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="form-input"
                    style={{ fontSize: '0.82rem', borderRadius: '8px', resize: 'vertical' }}
                  />
                </div>

                {/* OPTIONAL ACTION BUTTON & URL ROW */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', display: 'block', marginBottom: '3px' }}>
                      Action Button Label (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={50}
                      placeholder="e.g. Book Specialist"
                      value={actionLabel}
                      onChange={(e) => setActionLabel(e.target.value)}
                      className="form-input"
                      style={{ fontSize: '0.8rem', borderRadius: '8px' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', display: 'block', marginBottom: '3px' }}>
                      Destination Route (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={150}
                      placeholder="e.g. /services"
                      value={actionUrl}
                      onChange={(e) => setActionUrl(e.target.value)}
                      className="form-input"
                      style={{ fontSize: '0.8rem', borderRadius: '8px' }}
                    />
                  </div>
                </div>

                {/* SEND BUTTON */}
                <button
                  type="submit"
                  disabled={sending || estimatedRecipientCount === 0}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '0.9rem',
                    padding: '10px 16px',
                    borderRadius: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  {sending ? (
                    <>
                      <RefreshCw size={16} className="spin" /> Sending Broadcast...
                    </>
                  ) : (
                    <>
                      <Send size={16} /> Broadcast to {estimatedRecipientCount} {activeTab === 'PATIENTS' ? 'Patients' : 'Providers'}
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* LIVE PREVIEW CARD */}
            <div className="card" style={{ padding: '1rem', borderRadius: '16px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                <Smartphone size={16} color="#0284c7" />
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f172a' }}>
                  Live Notification Preview ({activeTab === 'PATIENTS' ? 'Patient Screen' : 'Provider Screen'})
                </span>
              </div>

              {/* Notification Box Mockup */}
              <div
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '12px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '6px',
                        backgroundColor: '#0284c7',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                      }}
                    >
                      <Bell size={13} />
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0284c7' }}>Vitlojas</span>
                  </div>
                  <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Just now</span>
                </div>

                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', marginBottom: '3px' }}>
                  {title.trim() || 'Notification Title Preview'}
                </div>

                <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: 1.4, marginBottom: actionLabel.trim() ? '8px' : 0 }}>
                  {message.trim() || 'Your composed message text will display here to users upon delivery.'}
                </div>

                {actionLabel.trim() && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '4px 10px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 800 }}>
                    {actionLabel} &rarr;
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 3: NOTIFICATION HISTORY & AUDIT SECTION
          ============================================================== */}
      {activeTab === 'HISTORY' && (
        <div className="card" style={{ padding: '1.25rem', borderRadius: '16px', backgroundColor: '#ffffff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>
                Notification History & Delivery Logs
              </h2>
              <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '2px 0 0' }}>
                Complete audit trail of all administrative broadcast alerts
              </p>
            </div>

            {/* Filter Row */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                value={historyAudienceFilter}
                onChange={(e: any) => setHistoryAudienceFilter(e.target.value)}
                className="form-input"
                style={{ fontSize: '0.78rem', padding: '6px 10px', borderRadius: '8px' }}
              >
                <option value="ALL">All Audiences</option>
                <option value="PATIENTS">Patients Only</option>
                <option value="PROVIDERS">Providers Only</option>
              </select>

              <select
                value={historyStatusFilter}
                onChange={(e) => setHistoryStatusFilter(e.target.value)}
                className="form-input"
                style={{ fontSize: '0.78rem', padding: '6px 10px', borderRadius: '8px' }}
              >
                <option value="ALL">All Statuses</option>
                <option value="SENT">Sent</option>
                <option value="PARTIALLY_FAILED">Partially Failed</option>
                <option value="FAILED">Failed</option>
              </select>

              <button
                type="button"
                onClick={fetchHistory}
                className="btn btn-outline btn-sm"
                style={{ borderRadius: '8px' }}
              >
                <RefreshCw size={13} className={loadingHistory ? 'spin' : ''} /> Refresh
              </button>
            </div>
          </div>

          {/* HISTORY TABLE */}
          {loadingHistory ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
              <RefreshCw size={24} className="spin" style={{ margin: '0 auto 8px' }} />
              <span style={{ fontSize: '0.85rem' }}>Loading notification history...</span>
            </div>
          ) : historyItems.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
              No notification broadcast logs found matching filters.
            </div>
          ) : (
            <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                    <th style={{ padding: '10px 14px' }}>Title & Message</th>
                    <th style={{ padding: '10px 14px' }}>Audience</th>
                    <th style={{ padding: '10px 14px' }}>Recipients</th>
                    <th style={{ padding: '10px 14px' }}>Delivery Status</th>
                    <th style={{ padding: '10px 14px' }}>Channel Breakdown</th>
                    <th style={{ padding: '10px 14px' }}>Sent Date/Time</th>
                    <th style={{ padding: '10px 14px' }}>Created By</th>
                    <th style={{ padding: '10px 14px', textAlign: 'center' }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {historyItems.map((item) => (
                    <tr key={item._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 14px', maxWidth: '280px' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>{item.title}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.message}
                        </div>
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: '999px',
                            backgroundColor: item.targetAudience === 'PATIENTS' ? '#e0f2fe' : '#fef3c7',
                            color: item.targetAudience === 'PATIENTS' ? '#0369a1' : '#b45309',
                          }}
                        >
                          {item.targetAudience}
                        </span>
                        {item.categoryName && (
                          <div style={{ fontSize: '0.65rem', color: '#64748b', marginTop: '2px' }}>
                            ({item.categoryName})
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '10px 14px', fontWeight: 800, color: '#0f172a' }}>
                        {item.recipientCount}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: '999px',
                            backgroundColor:
                              item.deliveryStatus === 'SENT'
                                ? '#dcfce7'
                                : item.deliveryStatus === 'PARTIALLY_FAILED'
                                ? '#fef3c7'
                                : '#fee2e2',
                            color:
                              item.deliveryStatus === 'SENT'
                                ? '#15803d'
                                : item.deliveryStatus === 'PARTIALLY_FAILED'
                                ? '#b45309'
                                : '#b91c1c',
                          }}
                        >
                          {item.deliveryStatus}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: '0.72rem' }}>
                        <div>In-App: <strong style={{ color: '#16a34a' }}>{item.channels?.inApp?.sent || item.successfulSends}</strong></div>
                        <div style={{ color: '#64748b' }}>Socket: <strong>{item.channels?.socket?.sent || 0}</strong></div>
                        <div style={{ color: '#94a3b8' }}>Push: <em>Unconfigured</em></div>
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: '0.72rem', color: '#64748b' }}>
                        {new Date(item.createdAt).toLocaleString()}
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: '0.75rem', fontWeight: 600, color: '#334155' }}>
                        {item.createdBy?.name || 'Admin'}
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleOpenHistoryDetail(item._id)}
                          className="btn btn-outline btn-sm"
                          style={{ padding: '4px 8px', borderRadius: '6px' }}
                          title="Inspect delivery summary"
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==============================================================
          CONFIRMATION MODAL BEFORE SENDING
          ============================================================== */}
      {showConfirmModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              maxWidth: '460px',
              width: '100%',
              padding: '24px',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)',
            }}
          >
            <div style={{ textAlign: 'center', marginBottom: '16px' }}>
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '26px',
                  backgroundColor: '#e0f2fe',
                  color: '#0284c7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 10px',
                }}
              >
                <Send size={24} />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: '0 0 4px' }}>
                Confirm Broadcast Notification
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                Send this notification to{' '}
                <strong style={{ color: '#0284c7' }}>
                  {estimatedRecipientCount} {activeTab === 'PATIENTS' ? 'Patients' : 'Providers'}
                </strong>
                ?
              </p>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '16px', fontSize: '0.8rem' }}>
              <div style={{ marginBottom: '6px' }}>
                <span style={{ color: '#64748b' }}>Title: </span>
                <strong style={{ color: '#0f172a' }}>{title}</strong>
              </div>
              <div style={{ marginBottom: '6px' }}>
                <span style={{ color: '#64748b' }}>Audience: </span>
                <strong style={{ color: '#0f172a' }}>{activeTab === 'PATIENTS' ? 'Patients / Customers' : 'Healthcare Specialists'}</strong>
              </div>
              {actionLabel && (
                <div>
                  <span style={{ color: '#64748b' }}>Action: </span>
                  <strong style={{ color: '#0284c7' }}>{actionLabel} ({actionUrl || 'Default'})</strong>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="btn btn-outline"
                style={{ flex: 1, justifyContent: 'center', borderRadius: '10px', fontWeight: 700 }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSend}
                className="btn btn-primary"
                style={{ flex: 1, justifyContent: 'center', borderRadius: '10px', fontWeight: 800 }}
              >
                Confirm & Send
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          HISTORY DETAIL INSPECTION MODAL
          ============================================================== */}
      {selectedHistoryItem && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              maxWidth: '600px',
              width: '100%',
              padding: '24px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#0284c7', textTransform: 'uppercase' }}>
                  Broadcast Delivery Audit
                </span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: '2px 0 0' }}>
                  {selectedHistoryItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHistoryItem(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '14px', fontSize: '0.82rem' }}>
              <div style={{ color: '#475569', lineHeight: 1.5 }}>
                {selectedHistoryItem.message}
              </div>
              {selectedHistoryItem.actionLabel && (
                <div style={{ marginTop: '8px', fontSize: '0.75rem', color: '#0369a1', fontWeight: 700 }}>
                  Button: {selectedHistoryItem.actionLabel} &rarr; Destination: {selectedHistoryItem.actionUrl || 'N/A'}
                </div>
              )}
            </div>

            {/* CHANNEL BREAKDOWN TILES */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '14px' }}>
              <div style={{ backgroundColor: '#f0fdf4', padding: '10px', borderRadius: '10px', border: '1px solid #bbf7d0', textAlign: 'center' }}>
                <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#166534', textTransform: 'uppercase' }}>In-App DB</span>
                <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#15803d', marginTop: '2px' }}>
                  {selectedHistoryItem.channels?.inApp?.sent ?? selectedHistoryItem.successfulSends}
                </div>
              </div>

              <div style={{ backgroundColor: '#eff6ff', padding: '10px', borderRadius: '10px', border: '1px solid #bfdbfe', textAlign: 'center' }}>
                <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#1e40af', textTransform: 'uppercase' }}>Real-Time Socket</span>
                <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#1d4ed8', marginTop: '2px' }}>
                  {selectedHistoryItem.channels?.socket?.sent ?? 0}
                </div>
              </div>

              <div style={{ backgroundColor: '#f1f5f9', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Native Push</span>
                <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#475569', marginTop: '2px' }}>
                  0
                </div>
                <span style={{ fontSize: '0.6rem', color: '#94a3b8' }}>Unconfigured</span>
              </div>
            </div>

            {/* AUDIT METADATA */}
            <div style={{ fontSize: '0.78rem', color: '#64748b', borderTop: '1px solid #e2e8f0', paddingTop: '10px', display: 'flex', justifyContent: 'space-between' }}>
              <div>
                Target: <strong>{selectedHistoryItem.targetAudience}</strong> ({selectedHistoryItem.recipientCount} recipients)
              </div>
              <div>
                By: <strong>{selectedHistoryItem.createdBy?.name || 'Admin'}</strong> at {new Date(selectedHistoryItem.createdAt).toLocaleString()}
              </div>
            </div>

            {/* RECIPIENT LOG SAMPLE (IF RECORDED) */}
            {selectedHistoryItem.recipientsSummary && selectedHistoryItem.recipientsSummary.length > 0 && (
              <div style={{ marginTop: '14px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#334155', display: 'block', marginBottom: '6px' }}>
                  Sample Recipient Delivery Audit (First {selectedHistoryItem.recipientsSummary.length}):
                </span>
                <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.72rem' }}>
                    <tbody>
                      {selectedHistoryItem.recipientsSummary.map((r: any, idx: number) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '6px 8px', fontWeight: 700 }}>{r.name}</td>
                          <td style={{ padding: '6px 8px', color: '#0284c7' }}>{r.carePulseId || 'N/A'}</td>
                          <td style={{ padding: '6px 8px', color: '#16a34a', fontWeight: 700 }}>{r.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setSelectedHistoryItem(null)}
                className="btn btn-primary btn-sm"
                style={{ borderRadius: '8px' }}
              >
                Close Summary
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationManagementPage;
