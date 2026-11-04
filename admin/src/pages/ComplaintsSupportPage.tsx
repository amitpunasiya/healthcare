import React, { useEffect, useState } from 'react';
import adminApi from '../api/adminClient';
import {
  LifeBuoy,
  AlertTriangle,
  CheckCircle,
  Clock,
  ShieldAlert,
  Search,
  Filter,
  Eye,
  FileText,
  User,
  Calendar,
  X,
  MessageSquare,
  Check,
} from 'lucide-react';

export const ComplaintsSupportPage: React.FC = () => {
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // KPIs
  const [kpis, setKpis] = useState({
    totalAll: 0,
    open: 0,
    investigating: 0,
    resolved: 0,
    criticalSafety: 0,
  });

  // Modal State
  const [selectedComplaint, setSelectedComplaint] = useState<any | null>(null);
  const [actionStatus, setActionStatus] = useState<string>('');
  const [actionPriority, setActionPriority] = useState<string>('');
  const [actionAdminNotes, setActionAdminNotes] = useState<string>('');
  const [actionResolutionNotes, setActionResolutionNotes] = useState<string>('');
  const [updating, setUpdating] = useState(false);

  const fetchComplaints = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = {};
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (priorityFilter !== 'ALL') params.priority = priorityFilter;
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const res = await adminApi.get('/support/admin/complaints', { params });
      if (res.data.success) {
        setComplaints(res.data.complaints || []);
        if (res.data.kpis) {
          setKpis(res.data.kpis);
        }
      }
    } catch (err: any) {
      console.error('Failed to load complaints', err);
      setError(err.response?.data?.message || 'Failed to fetch complaints list');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, [statusFilter, priorityFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchComplaints();
  };

  const handleOpenModal = (complaint: any) => {
    setSelectedComplaint(complaint);
    setActionStatus(complaint.status || 'OPEN');
    setActionPriority(complaint.priority || 'MEDIUM');
    setActionAdminNotes(complaint.adminNotes || '');
    setActionResolutionNotes(complaint.resolutionNotes || '');
  };

  const handleUpdateComplaint = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedComplaint) return;

    setUpdating(true);
    try {
      const res = await adminApi.patch(`/support/admin/complaints/${selectedComplaint._id}`, {
        status: actionStatus,
        priority: actionPriority,
        adminNotes: actionAdminNotes,
        resolutionNotes: actionResolutionNotes,
      });

      if (res.data.success) {
        alert('Complaint updated successfully!');
        setSelectedComplaint(null);
        fetchComplaints();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update complaint');
    } finally {
      setUpdating(false);
    }
  };

  const getPriorityBadgeClass = (priority: string) => {
    switch (priority) {
      case 'CRITICAL':
        return 'badge-danger';
      case 'HIGH':
        return 'badge-warning';
      case 'LOW':
        return 'badge-secondary';
      default:
        return 'badge-info';
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'OPEN':
        return 'badge-warning';
      case 'INVESTIGATING':
      case 'UNDER_REVIEW':
        return 'badge-info';
      case 'RESOLVED':
        return 'badge-success';
      case 'REJECTED':
        return 'badge-danger';
      default:
        return 'badge-secondary';
    }
  };

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1400px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <LifeBuoy size={28} color="#0284c7" /> Complaints & Helpdesk Console
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.9rem', marginTop: '0.2rem' }}>
            Review, investigate, and resolve user complaints, provider grievances, and safety tickets
          </p>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '1.2rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Total Complaints</span>
            <FileText size={18} color="#0284c7" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0f172a', marginTop: '0.4rem' }}>
            {kpis.totalAll}
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '1.2rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Open & Pending</span>
            <Clock size={18} color="#d97706" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#d97706', marginTop: '0.4rem' }}>
            {kpis.open}
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '1.2rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Under Investigation</span>
            <AlertTriangle size={18} color="#7c3aed" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#7c3aed', marginTop: '0.4rem' }}>
            {kpis.investigating}
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '1.2rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Resolved</span>
            <CheckCircle size={18} color="#16a34a" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#16a34a', marginTop: '0.4rem' }}>
            {kpis.resolved}
          </div>
        </div>

        <div style={{ backgroundColor: '#fff1f2', borderRadius: '12px', padding: '1.2rem', border: '1px solid #fecdd3', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#be123c' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>Critical Safety Concerns</span>
            <ShieldAlert size={18} color="#e11d48" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#e11d48', marginTop: '0.4rem' }}>
            {kpis.criticalSafety}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div style={{ backgroundColor: '#ffffff', padding: '1rem 1.2rem', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '0.5rem', flex: '1', minWidth: '280px', maxWidth: '450px' }}>
          <div style={{ position: 'relative', width: '100%' }}>
            <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '12px' }} />
            <input
              type="text"
              placeholder="Search by ticket #, Vitlojas ID (CP-PRV-..., CP-CUS-...), name, phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: '100%', padding: '0.6rem 0.8rem 0.6rem 2.2rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
            />
          </div>
          <button type="submit" style={{ padding: '0.6rem 1rem', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}>
            Search
          </button>
        </form>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', backgroundColor: '#fff', fontWeight: 600, color: '#334155' }}
          >
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="INVESTIGATING">Investigating</option>
            <option value="RESOLVED">Resolved</option>
            <option value="REJECTED">Rejected</option>
          </select>

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            style={{ padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', backgroundColor: '#fff', fontWeight: 600, color: '#334155' }}
          >
            <option value="ALL">All Priorities</option>
            <option value="CRITICAL">Critical (Safety)</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        {loading ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
            Loading complaints & support queue...
          </div>
        ) : error ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#ef4444' }}>
            {error}
          </div>
        ) : complaints.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
            <CheckCircle size={36} color="#16a34a" style={{ margin: '0 auto 0.5rem auto' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>No Complaints Found</h3>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>There are no reports matching the current filter criteria.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700 }}>
                  <th style={{ padding: '0.9rem 1rem' }}>Ticket #</th>
                  <th style={{ padding: '0.9rem 1rem' }}>Date</th>
                  <th style={{ padding: '0.9rem 1rem' }}>Reporter</th>
                  <th style={{ padding: '0.9rem 1rem' }}>Reported Counterparty</th>
                  <th style={{ padding: '0.9rem 1rem' }}>Category</th>
                  <th style={{ padding: '0.9rem 1rem' }}>Priority</th>
                  <th style={{ padding: '0.9rem 1rem' }}>Status</th>
                  <th style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {complaints.map((item) => {
                  const reporterName = item.reporterId?.fullName || 'User';
                  const reporterRole = item.reporterRole;
                  const reportedName = item.reportedUserId?.fullName || 'N/A';
                  const bookingNum = item.bookingId?.bookingNumber || 'General';

                  return (
                    <tr key={item._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.9rem 1rem', fontWeight: 800, color: '#0284c7' }}>
                        {item.complaintNumber}
                      </td>
                      <td style={{ padding: '0.9rem 1rem', color: '#64748b', fontSize: '0.8rem' }}>
                        {new Date(item.createdAt).toLocaleDateString()} {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td style={{ padding: '0.9rem 1rem' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{reporterName}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '2px' }}>
                          <span style={{ textTransform: 'uppercase', fontWeight: 700, color: reporterRole === 'CUSTOMER' ? '#0284c7' : '#059669' }}>
                            {reporterRole}
                          </span>
                          {(item.reporterCarePulseId || item.reporterId?.carePulseId) && (
                            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0284c7', backgroundColor: '#e0f2fe', padding: '1px 4px', borderRadius: '3px' }}>
                              {item.reporterCarePulseId || item.reporterId?.carePulseId}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{item.reporterId?.phone || ''}</div>
                      </td>
                      <td style={{ padding: '0.9rem 1rem' }}>
                        <div style={{ fontWeight: 600, color: '#334155' }}>{reportedName}</div>
                        {(item.reportedUserCarePulseId || item.reportedUserId?.carePulseId) && (
                          <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.75rem', color: '#059669', backgroundColor: '#ecfdf5', padding: '1px 4px', borderRadius: '3px', display: 'inline-block', marginTop: '2px' }}>
                            {item.reportedUserCarePulseId || item.reportedUserId?.carePulseId}
                          </div>
                        )}
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                          Ref: <span style={{ fontWeight: 600 }}>{bookingNum}</span>
                        </div>
                      </td>
                      <td style={{ padding: '0.9rem 1rem' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{item.category}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.description}
                        </div>
                      </td>
                      <td style={{ padding: '0.9rem 1rem' }}>
                        <span className={`badge ${getPriorityBadgeClass(item.priority)}`} style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700 }}>
                          {item.priority}
                        </span>
                      </td>
                      <td style={{ padding: '0.9rem 1rem' }}>
                        <span className={`badge ${getStatusBadgeClass(item.status)}`} style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700 }}>
                          {item.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>
                        <button
                          onClick={() => handleOpenModal(item)}
                          style={{
                            padding: '0.45rem 0.8rem',
                            backgroundColor: '#0f172a',
                            color: '#ffffff',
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
                          <Eye size={14} /> Review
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

      {/* Detailed Inspection & Action Modal */}
      {selectedComplaint && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', maxWidth: '750px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', marginBottom: '1.2rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                    Complaint #{selectedComplaint.complaintNumber}
                  </span>
                  <span className={`badge ${getPriorityBadgeClass(selectedComplaint.priority)}`} style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700 }}>
                    {selectedComplaint.priority}
                  </span>
                </div>
                <div style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '0.2rem' }}>
                  Category: <span style={{ fontWeight: 700, color: '#0f172a' }}>{selectedComplaint.category}</span> • Filed on {new Date(selectedComplaint.createdAt).toLocaleString()}
                </div>
              </div>
              <button
                onClick={() => setSelectedComplaint(null)}
                style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', padding: '0.3rem' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Parties Info Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.2rem' }}>
              <div style={{ backgroundColor: '#f8fafc', padding: '0.9rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Filing Reporter</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.2rem' }}>
                  {selectedComplaint.reporterId?.fullName} ({selectedComplaint.reporterRole})
                </div>
                <div style={{ fontSize: '0.8rem', color: '#0284c7', fontFamily: 'monospace', fontWeight: 700, marginTop: '2px' }}>
                  Vitlojas ID: {selectedComplaint.reporterCarePulseId || selectedComplaint.reporterId?.carePulseId || 'N/A'}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.1rem' }}>
                  Phone: {selectedComplaint.reporterId?.phone || 'N/A'} • Email: {selectedComplaint.reporterId?.email || 'N/A'}
                </div>
              </div>

              <div style={{ backgroundColor: '#f8fafc', padding: '0.9rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Reported Party</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.2rem' }}>
                  {selectedComplaint.reportedUserId?.fullName || 'Not specified'} ({selectedComplaint.reportedUserRole || 'PROVIDER'})
                </div>
                <div style={{ fontSize: '0.8rem', color: '#059669', fontFamily: 'monospace', fontWeight: 700, marginTop: '2px' }}>
                  Vitlojas ID: {selectedComplaint.reportedUserCarePulseId || selectedComplaint.reportedUserId?.carePulseId || 'N/A'}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.1rem' }}>
                  Booking ID: {selectedComplaint.bookingId?.bookingNumber || selectedComplaint.bookingId?._id || 'N/A'}
                </div>
              </div>
            </div>

            {/* Complaint Description */}
            <div style={{ marginBottom: '1.2rem' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '0.3rem' }}>
                Complaint Description
              </div>
              <div style={{ backgroundColor: '#f1f5f9', padding: '1rem', borderRadius: '10px', color: '#1e293b', fontSize: '0.9rem', lineHeight: '1.5', whiteSpace: 'pre-wrap' }}>
                {selectedComplaint.description}
              </div>
            </div>

            {/* Attachments if any */}
            {selectedComplaint.attachments && selectedComplaint.attachments.length > 0 && (
              <div style={{ marginBottom: '1.2rem' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>
                  Evidence & Uploaded Attachments ({selectedComplaint.attachments.length})
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {selectedComplaint.attachments.map((att: string, idx: number) => (
                    <a
                      key={idx}
                      href={att}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ padding: '0.4rem 0.8rem', backgroundColor: '#e0f2fe', color: '#0369a1', borderRadius: '6px', fontSize: '0.8rem', textDecoration: 'none', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                    >
                      <FileText size={14} /> Attachment {idx + 1}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Admin Action Form */}
            <form onSubmit={handleUpdateComplaint} style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1.2rem', marginTop: '1.2rem' }}>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.8rem' }}>
                Admin Action & Resolution Desk
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#475569', marginBottom: '0.3rem' }}>
                    Complaint Status
                  </label>
                  <select
                    value={actionStatus}
                    onChange={(e) => setActionStatus(e.target.value)}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontWeight: 600 }}
                  >
                    <option value="OPEN">OPEN (Awaiting Review)</option>
                    <option value="UNDER_REVIEW">UNDER REVIEW</option>
                    <option value="INVESTIGATING">INVESTIGATING (Contacting Parties)</option>
                    <option value="RESOLVED">RESOLVED (Action Taken)</option>
                    <option value="REJECTED">REJECTED (Unsubstantiated)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#475569', marginBottom: '0.3rem' }}>
                    Priority Level
                  </label>
                  <select
                    value={actionPriority}
                    onChange={(e) => setActionPriority(e.target.value)}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontWeight: 600 }}
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL (Immediate Safety)</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#475569', marginBottom: '0.3rem' }}>
                  Resolution Notes (Visible to Customer/Provider in their app)
                </label>
                <textarea
                  rows={3}
                  value={actionResolutionNotes}
                  onChange={(e) => setActionResolutionNotes(e.target.value)}
                  placeholder="e.g. Spoke with the specialist. Necessary corrective action taken. Refund processed where applicable."
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontFamily: 'inherit' }}
                />
              </div>

              <div style={{ marginBottom: '1.2rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#475569', marginBottom: '0.3rem' }}>
                  Internal Admin Investigation Notes (Confidential - Staff Only)
                </label>
                <textarea
                  rows={2}
                  value={actionAdminNotes}
                  onChange={(e) => setActionAdminNotes(e.target.value)}
                  placeholder="e.g. Provider phone logs checked. Provider had vehicle breakdown. Warned for lack of notification."
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontFamily: 'inherit' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setSelectedComplaint(null)}
                  style={{ padding: '0.6rem 1.2rem', backgroundColor: '#e2e8f0', color: '#475569', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  style={{ padding: '0.6rem 1.4rem', backgroundColor: '#0284c7', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Check size={16} /> {updating ? 'Saving Changes...' : 'Save & Update Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
