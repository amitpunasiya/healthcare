import React, { useEffect, useState } from 'react';
import adminApi, { getAdminApiBaseUrl } from '../api/adminClient';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import {
  Search,
  CheckCircle,
  XCircle,
  Ban,
  RefreshCw,
  Eye,
  X,
  FileText,
  Calendar,
  UserCheck,
} from 'lucide-react';

const resolveAdminPhotoUrl = (photo?: string | null): string | null => {
  if (!photo || typeof photo !== 'string') return null;
  const trimmed = photo.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) return trimmed;
  const origin = getAdminApiBaseUrl().replace(/\/api\/v1\/?$/, '');
  return `${origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};

export const LabEmployeeManagementPage: React.FC = () => {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<{ docId: string; docType: string; originalName: string } | null>(null);

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (search.trim()) q.set('search', search.trim());
      if (statusFilter !== 'ALL') q.set('verificationStatus', statusFilter);
      const res = await adminApi.get(`/admin/lab-employees?${q.toString()}`);
      if (res.data?.success) {
        setEmployees(res.data.employees || []);
      }
    } catch (err) {
      console.error('Failed to load lab employees', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, [statusFilter]);

  const openDetail = async (id: string) => {
    setSelectedId(id);
    setLoadingDetail(true);
    setDetail(null);
    try {
      const res = await adminApi.get(`/admin/lab-employees/${id}`);
      if (res.data?.success) {
        setDetail(res.data);
      }
    } catch (err) {
      console.error('Failed to load employee dossier', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleVerify = async (empId: string, status: 'VERIFIED' | 'REJECTED') => {
    let reason: string | undefined;
    if (status === 'REJECTED') {
      reason = window.prompt('Enter rejection reason for this Lab Employee:') || undefined;
      if (!reason) return;
    }
    try {
      await adminApi.patch(`/admin/lab-employees/${empId}/verify`, { status, rejectionReason: reason });
      await fetchEmployees();
      if (selectedId === empId) await openDetail(empId);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Verification action failed');
    }
  };

  const handleToggleSuspend = async (emp: any) => {
    try {
      await adminApi.patch(`/admin/lab-employees/${emp._id}/status`, { isSuspended: !emp.isSuspended });
      await fetchEmployees();
      if (selectedId === emp._id) await openDetail(emp._id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Status update failed');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 900, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <UserCheck size={24} color="#0284c7" /> Lab Employee &amp; Phlebotomist Management
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.88rem', margin: '0.25rem 0 0' }}>
            Review employee photos, DMLT/qualification certificates, verify credentials, suspend/activate staff, and audit assigned blood sample collections.
          </p>
        </div>

        <button type="button" onClick={fetchEmployees} className="btn btn-outline">
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '1rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchEmployees();
          }}
          style={{ display: 'flex', gap: '0.5rem', flex: 1, minWidth: '240px' }}
        >
          <input
            type="text"
            className="form-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Name, Employee ID (VIT-LAB-0001), Phone, or Lab Name..."
            style={{ flex: 1 }}
          />
          <button type="submit" className="btn btn-primary">
            <Search size={15} /> Search
          </button>
        </form>

        <select className="form-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ width: '210px' }}>
          <option value="ALL">All Verification Statuses</option>
          <option value="PENDING_VERIFICATION">Pending Verification</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="card" style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>Loading lab employees...</div>
      ) : employees.length === 0 ? (
        <div className="card" style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>No lab employees found matching your filters.</div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Employee ID</th>
              <th>Laboratory &amp; Owner</th>
              <th>Qualification</th>
              <th>Verification</th>
              <th>Status</th>
              <th>Bookings</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {employees.map((emp) => {
              const photoUrl = resolveAdminPhotoUrl(emp.photo);
              return (
                <tr key={emp._id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div style={{ width: '40px', height: '40px', borderRadius: '50%', overflow: 'hidden', backgroundColor: '#e0f2fe', border: '1.5px solid #0284c7', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {photoUrl ? (
                          <img src={photoUrl} alt={emp.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <strong>{emp.fullName?.charAt(0)}</strong>
                        )}
                      </div>
                      <div>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>{emp.fullName}</div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b' }}>📞 {emp.phone}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ fontWeight: 800, color: '#0284c7' }}>{emp.employeeId}</td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{emp.labName}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Owner: {emp.labOwnerName}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{emp.qualification || 'Phlebotomist'}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{emp.experienceYears ?? 1} yrs • {emp.professionalCategory || emp.role}</div>
                  </td>
                  <td>
                    <span className={`badge badge-${String(emp.verificationStatus || 'pending_verification').toLowerCase()}`}>
                      {emp.verificationStatus}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: emp.isActive && !emp.isSuspended ? '#15803d' : '#dc2626' }}>
                      {emp.isActive && !emp.isSuspended ? 'ACTIVE' : 'SUSPENDED'}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{emp.totalAssignedBookings || 0} Assigned</div>
                    <div style={{ fontSize: '0.73rem', color: '#15803d' }}>{emp.completedCollections || 0} Done</div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button type="button" onClick={() => openDetail(emp._id)} className="btn btn-outline btn-sm">
                        <Eye size={13} /> Dossier
                      </button>
                      {emp.verificationStatus !== 'VERIFIED' && (
                        <button type="button" onClick={() => handleVerify(emp._id, 'VERIFIED')} className="btn btn-success btn-sm">
                          <CheckCircle size={13} /> Approve
                        </button>
                      )}
                      {emp.verificationStatus !== 'REJECTED' && (
                        <button type="button" onClick={() => handleVerify(emp._id, 'REJECTED')} className="btn btn-danger btn-sm">
                          <XCircle size={13} /> Reject
                        </button>
                      )}
                      <button type="button" onClick={() => handleToggleSuspend(emp)} className="btn btn-outline btn-sm">
                        <Ban size={13} /> {emp.isSuspended || !emp.isActive ? 'Activate' : 'Suspend'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Employee Dossier Modal */}
      {selectedId && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.65)', zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={() => setSelectedId(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ backgroundColor: '#ffffff', borderRadius: '16px', width: '100%', maxWidth: '820px', maxHeight: '90vh', overflowY: 'auto', padding: '1.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.85rem', marginBottom: '1.25rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900 }}>Lab Employee Dossier</h2>
              <button type="button" onClick={() => setSelectedId(null)} className="btn btn-outline btn-sm"><X size={16} /></button>
            </div>

            {loadingDetail ? (
              <div style={{ padding: '2.5rem', textAlign: 'center' }}>Loading employee records...</div>
            ) : detail?.employee ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', backgroundColor: '#f8fafc', padding: '1.15rem', borderRadius: '12px', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                  <div style={{ width: '68px', height: '68px', borderRadius: '50%', overflow: 'hidden', border: '2px solid #0284c7', backgroundColor: '#e0f2fe', flexShrink: 0 }}>
                    {resolveAdminPhotoUrl(detail.employee.photo) && (
                      <img src={resolveAdminPhotoUrl(detail.employee.photo)!} alt={detail.employee.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <h3 style={{ margin: 0, fontWeight: 900 }}>{detail.employee.fullName} ({detail.employee.employeeId})</h3>
                    <div style={{ fontSize: '0.86rem', color: '#0284c7', fontWeight: 700 }}>
                      {detail.employee.professionalCategory || detail.employee.role} • {detail.employee.qualification} ({detail.employee.experienceYears} yrs)
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Lab: <strong>{detail.employee.labId?.labName}</strong> • Owner: {detail.employee.labId?.ownerFullName || detail.employee.labId?.contactPerson} • 📞 {detail.employee.phone}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    {detail.employee.verificationStatus !== 'VERIFIED' && (
                      <button type="button" onClick={() => handleVerify(detail.employee._id, 'VERIFIED')} className="btn btn-success btn-sm">Approve</button>
                    )}
                    {detail.employee.verificationStatus !== 'REJECTED' && (
                      <button type="button" onClick={() => handleVerify(detail.employee._id, 'REJECTED')} className="btn btn-danger btn-sm">Reject</button>
                    )}
                  </div>
                </div>

                {/* Documents */}
                <h4 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <FileText size={16} color="#0284c7" /> Verification Certificates &amp; Identity Documents
                </h4>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
                  {[
                    { doc: detail.employee.dmltCertDocId, label: 'DMLT Certificate' },
                    { doc: detail.employee.qualificationDocId, label: 'Qualification Certificate' },
                    { doc: detail.employee.idProofDocId, label: 'Identity Proof (Aadhaar/PAN)' },
                  ].map((item) =>
                    item.doc?._id ? (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => setViewingDoc({ docId: item.doc._id, docType: `${detail.employee.fullName} — ${item.label}`, originalName: item.doc.originalName || item.label })}
                        className="btn btn-outline btn-sm"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Eye size={13} /> View {item.label}
                      </button>
                    ) : (
                      <span key={item.label} style={{ fontSize: '0.78rem', color: '#94a3b8', padding: '0.35rem 0.6rem', backgroundColor: '#f8fafc', borderRadius: '8px' }}>
                        {item.label}: Not Uploaded
                      </span>
                    )
                  )}
                </div>

                {/* Booking History */}
                <h4 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Calendar size={16} color="#0284c7" /> Assigned Booking History ({detail.bookings?.length || 0})
                </h4>
                {!detail.bookings?.length ? (
                  <p style={{ color: '#64748b', fontSize: '0.84rem' }}>No bookings assigned to this employee yet.</p>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Booking #</th>
                        <th>Patient</th>
                        <th>Date &amp; Slot</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.bookings.map((b: any) => (
                        <tr key={b._id}>
                          <td style={{ fontWeight: 700 }}>#{b.bookingNumber}</td>
                          <td>{b.customerDetails?.name} ({b.customerDetails?.phone})</td>
                          <td>{b.bookingDate} • {b.timeSlot?.startTime}</td>
                          <td><span className={`badge badge-${String(b.status).toLowerCase()}`}>{b.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : (
              <p style={{ color: '#dc2626' }}>Could not load employee details.</p>
            )}
          </div>
        </div>
      )}

      {viewingDoc && (
        <DocumentViewerModal
          docId={viewingDoc.docId}
          docType={viewingDoc.docType}
          originalName={viewingDoc.originalName}
          onClose={() => setViewingDoc(null)}
        />
      )}
    </div>
  );
};
