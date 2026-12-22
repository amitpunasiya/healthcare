import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import {
  User,
  Briefcase,
  FileCheck2,
  Building2,
  ArrowLeft,
  ShieldCheck,
  Clock,
  XCircle,
  CheckCircle2,
  Eye,
  Save,
  Phone,
  Mail,
  Calendar,
} from 'lucide-react';

export const EmployeeProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [personalInfo, setPersonalInfo] = useState<any>(null);
  const [professionalInfo, setProfessionalInfo] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [employmentInfo, setEmploymentInfo] = useState<any>(null);

  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editAvailable, setEditAvailable] = useState(true);
  const [viewerDoc, setViewerDoc] = useState<{ docId: string; docType: string; originalName: string; mimeType?: string } | null>(null);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const res = await api.get('/employee/profile');
      if (res.data?.success) {
        setPersonalInfo(res.data.personalInfo);
        setProfessionalInfo(res.data.professionalInfo);
        setDocuments(res.data.documents || []);
        setEmploymentInfo(res.data.employmentInfo);

        setEditName(res.data.personalInfo?.fullName || '');
        setEditEmail(res.data.personalInfo?.email || '');
        setEditDob(res.data.personalInfo?.dob || '');
        setEditAvailable(res.data.employee?.isAvailable !== false);
      }
    } catch (err) {
      console.error('Failed to load employee profile', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/employee/profile', {
        fullName: editName.trim(),
        email: editEmail.trim(),
        dob: editDob.trim(),
        isAvailable: editAvailable,
      });
      if (res.data?.success) {
        setBanner({ type: 'success', text: 'Personal details updated successfully.' });
        await loadProfile();
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to update profile.' });
    } finally {
      setSaving(false);
    }
  };

  const renderBadge = (status: string) => {
    if (status === 'VERIFIED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.74rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
          <CheckCircle2 size={13} /> VERIFIED
        </span>
      );
    }
    if (status === 'REJECTED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#fee2e2', color: '#b91c1c', fontSize: '0.74rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
          <XCircle size={13} /> REJECTED
        </span>
      );
    }
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#fef3c7', color: '#b45309', fontSize: '0.74rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
        <Clock size={13} /> {status || 'PENDING VERIFICATION'}
      </span>
    );
  };

  if (loading) {
    return <div className="container" style={{ padding: '4rem 1.5rem', textAlign: 'center', color: '#64748b' }}>Loading employee profile...</div>;
  }

  const photoUrl = getProviderPhotoUrl(personalInfo?.photo);

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 64px)', padding: '1.5rem 1rem 4rem' }}>
      <div className="container" style={{ maxWidth: '940px', padding: 0 }}>
        <button
          type="button"
          onClick={() => navigate('/employee/portal')}
          className="btn btn-outline btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', borderRadius: '10px', marginBottom: '1rem', backgroundColor: '#ffffff' }}
        >
          <ArrowLeft size={15} /> Back to Employee Dashboard
        </button>

        {banner && (
          <div
            style={{
              padding: '0.85rem 1.15rem',
              borderRadius: '12px',
              marginBottom: '1rem',
              fontWeight: 700,
              fontSize: '0.85rem',
              backgroundColor: banner.type === 'success' ? '#dcfce7' : '#fee2e2',
              color: banner.type === 'success' ? '#166534' : '#b91c1c',
            }}
          >
            {banner.text}
          </div>
        )}

        {/* Header */}
        <div style={{ backgroundColor: '#ffffff', borderRadius: '18px', border: '1px solid #e2e8f0', padding: '1.5rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '1.1rem', flexWrap: 'wrap' }}>
          <div style={{ width: '78px', height: '78px', borderRadius: '50%', overflow: 'hidden', border: '3px solid #0284c7', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {photoUrl ? (
              <img src={photoUrl} alt={personalInfo?.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <strong style={{ fontSize: '1.8rem', color: '#0369a1' }}>{(personalInfo?.fullName || 'E').charAt(0)}</strong>
            )}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 900, color: '#0f172a' }}>{personalInfo?.fullName}</h1>
              {renderBadge(employmentInfo?.verificationStatus)}
            </div>
            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0284c7', marginTop: '0.2rem' }}>
              Employee ID: {personalInfo?.employeeId} • {professionalInfo?.professionalCategory}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.25rem' }}>
              <Phone size={12} style={{ verticalAlign: 'middle' }} /> +91 {personalInfo?.phone}
              {personalInfo?.email ? <> • <Mail size={12} style={{ verticalAlign: 'middle' }} /> {personalInfo.email}</> : null}
            </div>
          </div>
        </div>

        {/* 1. Personal Information */}
        <section style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.35rem', marginBottom: '1rem' }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 900, margin: '0 0 1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <User size={18} color="#0284c7" /> Personal Information
          </h2>
          <form onSubmit={handleSavePersonal}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.9rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>Full Name</label>
                <input className="form-input" value={editName} onChange={(e) => setEditName(e.target.value)} required />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>Email (Optional)</label>
                <input className="form-input" type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>Date of Birth</label>
                <input className="form-input" type="date" value={editDob} onChange={(e) => setEditDob(e.target.value)} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', paddingTop: '1.2rem' }}>
                <input id="emp-avail" type="checkbox" checked={editAvailable} onChange={(e) => setEditAvailable(e.target.checked)} />
                <label htmlFor="emp-avail" style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>Available for Home Sample Assignments</label>
              </div>
            </div>
            <button type="submit" disabled={saving} className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 800 }}>
              <Save size={14} /> {saving ? 'Saving...' : 'Save Personal Details'}
            </button>
          </form>
        </section>

        {/* 2. Professional Information */}
        <section style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.35rem', marginBottom: '1rem' }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 900, margin: '0 0 0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Briefcase size={18} color="#0284c7" /> Professional Information
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.8rem', fontSize: '0.86rem' }}>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}><strong>Category:</strong> {professionalInfo?.professionalCategory}</div>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}><strong>Qualification:</strong> {professionalInfo?.qualification}</div>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}><strong>Experience:</strong> {professionalInfo?.experienceYears} Years</div>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}><strong>Specialization:</strong> {professionalInfo?.specialization}</div>
          </div>
        </section>

        {/* 3. Documents & Verification */}
        <section style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.35rem', marginBottom: '1rem' }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 900, margin: '0 0 0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FileCheck2 size={18} color="#0284c7" /> Documents &amp; Verification
          </h2>
          {documents.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>No verification documents on file yet. Contact your Lab Owner to upload certificates.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {documents.map((d) => (
                <div key={d.docId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{d.documentType.replace(/_/g, ' ')} — {d.originalName}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Status: {d.status}</div>
                    {d.rejectionReason && <div style={{ fontSize: '0.75rem', color: '#b91c1c', fontWeight: 700 }}>Reason: {d.rejectionReason}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewerDoc({ docId: d.docId, docType: d.documentType, originalName: d.originalName, mimeType: d.mimeType })}
                    className="btn btn-outline btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#ffffff' }}
                  >
                    <Eye size={14} /> View
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Employment Information (Read-only Lab Association) */}
        <section style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.35rem' }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 900, margin: '0 0 0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Building2 size={18} color="#0284c7" /> Employment Information
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.8rem', fontSize: '0.86rem' }}>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}><strong>Laboratory:</strong> {employmentInfo?.labName}</div>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}><strong>Lab Owner:</strong> {employmentInfo?.labOwnerName}</div>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}>
              <Calendar size={12} style={{ verticalAlign: 'middle' }} /> <strong>Joining Date:</strong>{' '}
              {employmentInfo?.joiningDate ? new Date(employmentInfo.joiningDate).toLocaleDateString('en-IN') : '—'}
            </div>
            <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '10px' }}>
              <ShieldCheck size={12} style={{ verticalAlign: 'middle' }} /> <strong>Status:</strong>{' '}
              {employmentInfo?.isActive && !employmentInfo?.isSuspended ? 'Active' : 'Inactive / Suspended'}
            </div>
          </div>
          <p style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.75rem', marginBottom: 0 }}>
            Laboratory association is managed exclusively by your Lab Owner and Vitlojas Admin.
          </p>
        </section>
      </div>

      {viewerDoc && (
        <DocumentViewerModal
          docId={viewerDoc.docId}
          docType={viewerDoc.docType}
          originalName={viewerDoc.originalName}
          mimeTypeHint={viewerDoc.mimeType}
          onClose={() => setViewerDoc(null)}
        />
      )}
    </div>
  );
};
