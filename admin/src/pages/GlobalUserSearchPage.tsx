import React, { useState, useEffect } from 'react';
import adminApi from '../api/adminClient';
import {
  Search,
  Filter,
  User,
  ShieldCheck,
  ShieldAlert,
  Phone,
  Mail,
  Calendar,
  CreditCard,
  LifeBuoy,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ExternalLink,
  ChevronRight,
  Eye,
  Lock,
  Unlock,
  RefreshCw,
  Copy,
  Check,
  X,
  Star,
  Activity,
  Stethoscope,
  Users,
  FlaskConical,
} from 'lucide-react';

export const GlobalUserSearchPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Detail Modal / Drawer state
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<any | null>(null);
  const [blockLoading, setBlockLoading] = useState(false);

  const fetchUsers = async (query = searchTerm, role = roleFilter, status = statusFilter) => {
    setLoading(true);
    try {
      const params: any = {};
      if (query.trim()) params.q = query.trim();
      if (role !== 'ALL') params.role = role;
      if (status !== 'ALL') params.status = status;

      const res = await adminApi.get('/users/search', { params });
      if (res.data.success) {
        setUsers(res.data.users || []);
        setTotal(res.data.total || 0);
      }
    } catch (err: any) {
      console.error('Failed to search users:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers(searchTerm, roleFilter, statusFilter);
  }, [roleFilter, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchUsers(searchTerm, roleFilter, statusFilter);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const openUserDetails = async (identifier: string) => {
    setDetailLoading(true);
    setSelectedUser(null);
    setDetailData(null);
    try {
      const res = await adminApi.get(`/users/${identifier}`);
      if (res.data.success) {
        setDetailData(res.data);
        setSelectedUser(res.data.user);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to fetch user details');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!selectedUser) return;
    const isCurrentlyActive = selectedUser.status === 'ACTIVE';
    const actionText = isCurrentlyActive ? 'BLOCK' : 'ACTIVATE';
    const newStatus = isCurrentlyActive ? 'BLOCKED' : 'ACTIVE';

    if (!window.confirm(`Are you sure you want to ${actionText} user ${selectedUser.fullName} (${selectedUser.carePulseId || selectedUser._id})?`)) {
      return;
    }

    setBlockLoading(true);
    try {
      const res = await adminApi.patch(`/users/${selectedUser.carePulseId || selectedUser._id}/status`, {
        status: newStatus,
        reason: `Admin manual status toggle via Global User Search Console`,
      });

      if (res.data.success) {
        alert(`User status successfully updated to ${newStatus}`);
        // Refresh detail and search list
        openUserDetails(selectedUser.carePulseId || selectedUser._id);
        fetchUsers();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update user status');
    } finally {
      setBlockLoading(false);
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'CUSTOMER':
        return { label: 'Customer', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' };
      case 'PROVIDER':
        return { label: 'Provider', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
      case 'LAB':
        return { label: 'Lab Partner', bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' };
      case 'CLINIC':
        return { label: 'Clinic Partner', bg: '#fff7ed', color: '#c2410c', border: '#fed7aa' };
      case 'ADMIN':
        return { label: 'Admin', bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' };
      default:
        return { label: role, bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
    }
  };

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1400px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Users size={28} color="#0284c7" />
            Global User Search Console
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.9rem', margin: '0.25rem 0 0 0' }}>
            Instant search across Vitlojas IDs, MongoDB _ids, names, phones, emails, and 360° profile inspection.
          </p>
        </div>
        <button
          onClick={() => fetchUsers()}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.5rem 0.9rem',
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '0.85rem',
            fontWeight: 600,
            color: '#334155',
          }}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {/* Search & Filters Bar */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem',
          marginBottom: '1.5rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        }}
      >
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '320px' }}>
            <Search size={18} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '12px' }} />
            <input
              type="text"
              placeholder="Search by Vitlojas ID (CP-CUS-000001, CP-PRV-...), Mongo ID, Name, Phone, Email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.65rem 1rem 0.65rem 2.4rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.9rem',
                outline: 'none',
              }}
            />
          </div>

          <button
            type="submit"
            style={{
              padding: '0.65rem 1.4rem',
              backgroundColor: '#0284c7',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Search size={16} /> Search
          </button>
        </form>

        {/* Filter Tabs */}
        <div style={{ display: 'flex', gap: '1.5rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Role:</span>
            {['ALL', 'CUSTOMER', 'PROVIDER', 'LAB', 'CLINIC'].map((role) => (
              <button
                key={role}
                onClick={() => setRoleFilter(role)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '6px',
                  border: roleFilter === role ? '1px solid #0284c7' : '1px solid #e2e8f0',
                  backgroundColor: roleFilter === role ? '#0284c7' : '#f8fafc',
                  color: roleFilter === role ? '#ffffff' : '#475569',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {role === 'ALL' ? 'All Roles' : role}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Status:</span>
            {['ALL', 'ACTIVE', 'BLOCKED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '6px',
                  border: statusFilter === st ? '1px solid #0f172a' : '1px solid #e2e8f0',
                  backgroundColor: statusFilter === st ? '#0f172a' : '#f8fafc',
                  color: statusFilter === st ? '#ffffff' : '#475569',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {st === 'ALL' ? 'All Status' : st}
              </button>
            ))}
          </div>

          <div style={{ marginLeft: 'auto', fontSize: '0.85rem', color: '#64748b', fontWeight: 600 }}>
            {total} user{total !== 1 ? 's' : ''} found
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        }}
      >
        {loading ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 0.75rem auto' }} />
            <div>Searching Vitlojas database...</div>
          </div>
        ) : users.length === 0 ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
            <Users size={36} color="#94a3b8" style={{ margin: '0 auto 0.75rem auto' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#1e293b' }}>No Users Found</h3>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Try searching by full Vitlojas ID (e.g. CP-CUS-000001), phone, or email.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700 }}>
                  <th style={{ padding: '0.85rem 1rem' }}>Vitlojas ID</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Name & Contact</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Role</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Status</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Verification</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Created</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const roleBadge = getRoleBadge(u.role);
                  return (
                    <tr key={u._id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s ease' }}>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 800,
                              fontSize: '0.9rem',
                              color: '#0284c7',
                              letterSpacing: '0.5px',
                              backgroundColor: '#f0f9ff',
                              padding: '0.2rem 0.5rem',
                              borderRadius: '4px',
                              border: '1px solid #bae6fd',
                            }}
                          >
                            {u.carePulseId || 'N/A'}
                          </span>
                          {u.carePulseId && (
                            <button
                              onClick={() => handleCopy(u.carePulseId)}
                              title="Copy Vitlojas ID"
                              style={{
                                border: 'none',
                                background: 'transparent',
                                cursor: 'pointer',
                                color: copiedId === u.carePulseId ? '#16a34a' : '#94a3b8',
                                padding: '2px',
                              }}
                            >
                              {copiedId === u.carePulseId ? <Check size={14} /> : <Copy size={14} />}
                            </button>
                          )}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px', fontFamily: 'monospace' }}>
                          ID: {u._id}
                        </div>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{u.fullName || 'Unnamed User'}</div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', display: 'flex', gap: '0.6rem', marginTop: '2px' }}>
                          <span>📞 {u.phone}</span>
                          {u.email && <span>✉️ {u.email}</span>}
                        </div>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span
                          style={{
                            padding: '0.2rem 0.55rem',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor: roleBadge.bg,
                            color: roleBadge.color,
                            border: `1px solid ${roleBadge.border}`,
                          }}
                        >
                          {roleBadge.label}
                        </span>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor: u.status === 'ACTIVE' ? '#ecfdf5' : '#fef2f2',
                            color: u.status === 'ACTIVE' ? '#047857' : '#b91c1c',
                          }}
                        >
                          {u.status === 'ACTIVE' ? <CheckCircle size={12} /> : <XCircle size={12} />}
                          {u.status}
                        </span>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span
                          style={{
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor:
                              u.verificationStatus === 'APPROVED' || u.verificationStatus === 'VERIFIED'
                                ? '#ecfdf5'
                                : u.verificationStatus === 'PENDING'
                                ? '#fffbeb'
                                : '#f8fafc',
                            color:
                              u.verificationStatus === 'APPROVED' || u.verificationStatus === 'VERIFIED'
                                ? '#047857'
                                : u.verificationStatus === 'PENDING'
                                ? '#b45309'
                                : '#64748b',
                          }}
                        >
                          {u.verificationStatus || 'N/A'}
                        </span>
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: '#64748b', fontSize: '0.8rem' }}>
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'N/A'}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                        <button
                          onClick={() => openUserDetails(u.carePulseId || u._id)}
                          style={{
                            padding: '0.45rem 0.85rem',
                            backgroundColor: '#0f172a',
                            color: 'white',
                            border: 'none',
                            borderRadius: '6px',
                            fontWeight: 600,
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                          }}
                        >
                          <Eye size={14} /> View 360°
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 360° USER DETAIL MODAL */}
      {(selectedUser || detailLoading) && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            backdropFilter: 'blur(3px)',
            padding: '1rem',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '900px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {detailLoading ? (
              <div style={{ padding: '4rem', textAlign: 'center', color: '#64748b' }}>
                <RefreshCw size={32} className="animate-spin" style={{ margin: '0 auto 1rem auto' }} />
                <h3>Loading User Profile & Activity Data...</h3>
              </div>
            ) : selectedUser && detailData ? (
              <>
                {/* Modal Header */}
                <div
                  style={{
                    padding: '1.25rem 1.5rem',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#f8fafc',
                    borderTopLeftRadius: '16px',
                    borderTopRightRadius: '16px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div
                      style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '50%',
                        backgroundColor: '#0284c7',
                        color: 'white',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '1.2rem',
                      }}
                    >
                      {selectedUser.fullName ? selectedUser.fullName.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                          {selectedUser.fullName}
                        </h2>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            fontSize: '0.85rem',
                            color: '#0284c7',
                            backgroundColor: '#e0f2fe',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                          }}
                        >
                          {selectedUser.carePulseId}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                        Role: <strong>{selectedUser.role}</strong> • Joined {new Date(selectedUser.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      onClick={handleToggleBlock}
                      disabled={blockLoading}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.5rem 0.9rem',
                        borderRadius: '8px',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: 'none',
                        backgroundColor: selectedUser.status === 'ACTIVE' ? '#fee2e2' : '#dcfce7',
                        color: selectedUser.status === 'ACTIVE' ? '#b91c1c' : '#15803d',
                      }}
                    >
                      {selectedUser.status === 'ACTIVE' ? <Lock size={14} /> : <Unlock size={14} />}
                      {selectedUser.status === 'ACTIVE' ? 'Block Account' : 'Activate Account'}
                    </button>
                    <button
                      onClick={() => {
                        setSelectedUser(null);
                        setDetailData(null);
                      }}
                      style={{
                        padding: '0.5rem',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        color: '#64748b',
                        borderRadius: '6px',
                      }}
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                {/* Modal Body */}
                <div style={{ padding: '1.5rem', overflowY: 'auto' }}>
                  {/* Top Stats Cards */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                      gap: '1rem',
                      marginBottom: '1.5rem',
                    }}
                  >
                    <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>TOTAL BOOKINGS</div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', marginTop: '0.3rem' }}>
                        {detailData.stats?.totalBookings || 0}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#10b981', marginTop: '2px' }}>
                        {detailData.stats?.completedBookings || 0} completed
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>CANCELLED</div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#ef4444', marginTop: '0.3rem' }}>
                        {detailData.stats?.cancelledBookings || 0}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>booking drop-offs</div>
                    </div>

                    <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>
                        {selectedUser.role === 'PROVIDER' ? 'TOTAL EARNINGS' : 'LIFETIME SPEND'}
                      </div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0284c7', marginTop: '0.3rem' }}>
                        ₹{detailData.stats?.totalSpendOrEarnings?.toLocaleString() || 0}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>verified settled volume</div>
                    </div>

                    <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>TOTAL COMPLAINTS</div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: detailData.stats?.totalComplaints > 0 ? '#b91c1c' : '#15803d', marginTop: '0.3rem' }}>
                        {detailData.stats?.totalComplaints || 0}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>reported incidents</div>
                    </div>
                  </div>

                  {/* Profile & Contact Details Section */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '1.5rem',
                      marginBottom: '1.5rem',
                    }}
                  >
                    <div style={{ backgroundColor: '#ffffff', padding: '1.2rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ margin: '0 0 0.8rem 0', fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
                        Account Credentials & Keys
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
                        <div>
                          <strong style={{ color: '#64748b' }}>Vitlojas ID:</strong>{' '}
                          <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0284c7' }}>
                            {selectedUser.carePulseId}
                          </span>
                        </div>
                        <div>
                          <strong style={{ color: '#64748b' }}>MongoDB _id:</strong>{' '}
                          <span style={{ fontFamily: 'monospace', color: '#475569' }}>{selectedUser._id}</span>
                        </div>
                        <div>
                          <strong style={{ color: '#64748b' }}>Phone:</strong> <span>{selectedUser.phone}</span>
                        </div>
                        <div>
                          <strong style={{ color: '#64748b' }}>Email:</strong> <span>{selectedUser.email || 'Not provided'}</span>
                        </div>
                        <div>
                          <strong style={{ color: '#64748b' }}>Status:</strong>{' '}
                          <span style={{ fontWeight: 700, color: selectedUser.status === 'ACTIVE' ? '#16a34a' : '#dc2626' }}>
                            {selectedUser.status}
                          </span>
                        </div>
                        <div>
                          <strong style={{ color: '#64748b' }}>Verification:</strong>{' '}
                          <span style={{ fontWeight: 700 }}>{selectedUser.verificationStatus || 'N/A'}</span>
                        </div>
                      </div>
                    </div>

                    <div style={{ backgroundColor: '#ffffff', padding: '1.2rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ margin: '0 0 0.8rem 0', fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
                        Role-Specific Profile
                      </h4>
                      {selectedUser.role === 'PROVIDER' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
                          <div>
                            <strong style={{ color: '#64748b' }}>Category:</strong>{' '}
                            <span>{detailData.profile?.category || 'General'}</span>
                          </div>
                          <div>
                            <strong style={{ color: '#64748b' }}>Experience:</strong>{' '}
                            <span>{detailData.profile?.experienceYears || 0} years</span>
                          </div>
                          <div>
                            <strong style={{ color: '#64748b' }}>Rating:</strong>{' '}
                            <span>⭐ {detailData.profile?.rating?.average || 5.0} ({detailData.profile?.rating?.count || 0} reviews)</span>
                          </div>
                          <div>
                            <strong style={{ color: '#64748b' }}>Service Area:</strong>{' '}
                            <span>{detailData.profile?.serviceArea || detailData.profile?.city || 'Default'}</span>
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
                          <div>
                            <strong style={{ color: '#64748b' }}>Customer Tier:</strong> <span>Standard Member</span>
                          </div>
                          <div>
                            <strong style={{ color: '#64748b' }}>Referral Source:</strong> <span>Organic</span>
                          </div>
                          <div>
                            <strong style={{ color: '#64748b' }}>Saved Addresses:</strong>{' '}
                            <span>{detailData.profile?.addresses?.length || 1} address(es)</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Recent Bookings List */}
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h4 style={{ margin: '0 0 0.8rem 0', fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
                      Recent Associated Bookings ({detailData.recentBookings?.length || 0})
                    </h4>
                    {detailData.recentBookings && detailData.recentBookings.length > 0 ? (
                      <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
                          <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <tr>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Booking #</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Customer</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Provider</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Service</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Status</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailData.recentBookings.map((b: any) => (
                              <tr key={b._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '0.6rem 0.8rem', fontWeight: 700, color: '#0284c7' }}>
                                  {b.bookingNumber}
                                </td>
                                <td style={{ padding: '0.6rem 0.8rem' }}>
                                  <div>{b.customerId?.fullName || 'N/A'}</div>
                                  <div style={{ fontFamily: 'monospace', fontSize: '0.7rem', color: '#0284c7' }}>
                                    {b.customerCarePulseId || b.customerId?.carePulseId}
                                  </div>
                                </td>
                                <td style={{ padding: '0.6rem 0.8rem' }}>
                                  <div>{b.providerId?.fullName || 'Unassigned'}</div>
                                  <div style={{ fontFamily: 'monospace', fontSize: '0.7rem', color: '#047857' }}>
                                    {b.providerCarePulseId || b.providerId?.carePulseId}
                                  </div>
                                </td>
                                <td style={{ padding: '0.6rem 0.8rem' }}>{b.serviceId?.title || b.serviceCategory}</td>
                                <td style={{ padding: '0.6rem 0.8rem', fontWeight: 600 }}>{b.status}</td>
                                <td style={{ padding: '0.6rem 0.8rem', fontWeight: 700 }}>₹{b.pricing?.totalAmount || 0}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div style={{ padding: '1rem', backgroundColor: '#f8fafc', borderRadius: '8px', color: '#64748b', fontSize: '0.85rem' }}>
                        No bookings associated with this user yet.
                      </div>
                    )}
                  </div>

                  {/* Complaints List */}
                  <div>
                    <h4 style={{ margin: '0 0 0.8rem 0', fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
                      Associated Complaints / Support Tickets ({detailData.complaints?.length || 0})
                    </h4>
                    {detailData.complaints && detailData.complaints.length > 0 ? (
                      <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
                          <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <tr>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Ticket #</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Reporter Vitlojas ID</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Reported Vitlojas ID</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Category</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Status</th>
                              <th style={{ padding: '0.6rem 0.8rem' }}>Created</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailData.complaints.map((c: any) => (
                              <tr key={c._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '0.6rem 0.8rem', fontWeight: 700, color: '#0284c7' }}>
                                  {c.complaintNumber}
                                </td>
                                <td style={{ padding: '0.6rem 0.8rem', fontFamily: 'monospace' }}>
                                  {c.reporterCarePulseId || c.reporterId?.carePulseId || 'N/A'}
                                </td>
                                <td style={{ padding: '0.6rem 0.8rem', fontFamily: 'monospace' }}>
                                  {c.reportedUserCarePulseId || c.reportedUserId?.carePulseId || 'N/A'}
                                </td>
                                <td style={{ padding: '0.6rem 0.8rem' }}>{c.category}</td>
                                <td style={{ padding: '0.6rem 0.8rem', fontWeight: 600 }}>{c.status}</td>
                                <td style={{ padding: '0.6rem 0.8rem', color: '#64748b' }}>
                                  {new Date(c.createdAt).toLocaleDateString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div style={{ padding: '1rem', backgroundColor: '#f8fafc', borderRadius: '8px', color: '#64748b', fontSize: '0.85rem' }}>
                        Zero complaints registered against or filed by this user.
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

export default GlobalUserSearchPage;
