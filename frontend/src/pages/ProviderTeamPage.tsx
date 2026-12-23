import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { showValidationAlert } from '../utils/formValidationAlert';
import {
  Users,
  PlusCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  XCircle,
  Award,
  Phone,
  Eye,
  X,
  ShieldCheck,
} from 'lucide-react';

export const ProviderTeamPage: React.FC = () => {
  const navigate = useNavigate();
  const [members, setMembers] = useState<any[]>([]);
  const [summary, setSummary] = useState({ totalMembers: 0, activeMembers: 0, verifiedMembers: 0, pendingMembers: 0, maxLimit: 10, canAddMore: true });
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [viewerDoc, setViewerDoc] = useState<{ docId: string; docType: string; originalName: string; mimeType?: string } | null>(null);

  // Add member modal state
  const [showModal, setShowModal] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [category, setCategory] = useState('Physiotherapy');
  const [qualification, setQualification] = useState('');
  const [experienceYears, setExperienceYears] = useState('2');
  const [specialization, setSpecialization] = useState('');
  const [photoDocId, setPhotoDocId] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [qualDocId, setQualDocId] = useState('');
  const [idProofDocId, setIdProofDocId] = useState('');
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadTeam = async () => {
    setLoading(true);
    try {
      const res = await api.get('/providers/team');
      if (res.data?.success) {
        setMembers(res.data.members || []);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch (err) {
      console.error('Failed to load provider team', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeam();
  }, []);

  const flash = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 5000);
  };

  const handleUploadAsset = async (file: File, docType: 'TEAM_PHOTO' | 'TEAM_QUALIFICATION' | 'TEAM_ID_PROOF') => {
    setUploadingField(docType);
    try {
      const fd = new FormData();
      fd.append('document', file);
      fd.append('documentType', docType);
      const res = await api.post('/documents/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const doc = res.data?.document;
      const docId = doc?.docId || doc?.id || doc?._id;
      if (docId) {
        if (docType === 'TEAM_PHOTO') {
          setPhotoDocId(docId);
          setPhotoUrl(doc.photoUrl || `/api/v1/documents/profile-photo/${docId}`);
        } else if (docType === 'TEAM_QUALIFICATION') {
          setQualDocId(docId);
        } else {
          setIdProofDocId(docId);
        }
      } else {
        const msg = 'Document upload completed without a valid document ID.';
        flash('error', msg);
        showValidationAlert([msg]);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'File upload failed.';
      flash('error', msg);
      showValidationAlert([msg]);
    } finally {
      setUploadingField(null);
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const issues: string[] = [];
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!fullName.trim()) issues.push('Full Name is required.');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) issues.push('Mobile Number must be a valid 10-digit Indian phone number.');
    if (!qualification.trim()) issues.push('Qualification is required.');
    if (!photoDocId) issues.push('Individual real photograph is mandatory.');
    if (issues.length > 0) {
      const msg = `Please fill in the mandatory team member fields:\n\n• ${issues.join('\n• ')}`;
      flash('error', issues.join(' '));
      alert(msg);
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/providers/team', {
        fullName: fullName.trim(),
        phone: phone.trim(),
        gender,
        category,
        qualification: qualification.trim(),
        experienceYears: Number(experienceYears) || 0,
        specialization: specialization.trim(),
        photoDocId,
        qualificationDocIds: qualDocId ? [qualDocId] : [],
        idProofDocId: idProofDocId || undefined,
      });
      if (res.data?.success) {
        setShowModal(false);
        setFullName('');
        setPhone('');
        setQualification('');
        setSpecialization('');
        setPhotoDocId('');
        setPhotoUrl('');
        setQualDocId('');
        setIdProofDocId('');
        await loadTeam();
        flash('success', res.data.message);
      }
    } catch (err: any) {
      flash('error', err?.response?.data?.message || 'Could not add team member.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (memberId: string, nextActive: boolean) => {
    try {
      const res = await api.patch(`/providers/team/${memberId}/status`, { isActive: nextActive });
      if (res.data?.success) {
        await loadTeam();
        flash('success', res.data.message);
      }
    } catch (err: any) {
      flash('error', err?.response?.data?.message || 'Could not update member status.');
    }
  };

  const renderBadge = (status: string) => {
    if (status === 'VERIFIED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
          <CheckCircle2 size={12} /> VERIFIED
        </span>
      );
    }
    if (status === 'REJECTED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#fee2e2', color: '#b91c1c', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
          <XCircle size={12} /> REJECTED
        </span>
      );
    }
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#fef3c7', color: '#b45309', fontSize: '0.72rem', fontWeight: 800, padding: '0.2rem 0.55rem', borderRadius: '999px' }}>
        <Clock size={12} /> PENDING VERIFICATION
      </span>
    );
  };

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 64px)', padding: '1.5rem 1rem 4rem' }}>
      <div className="container" style={{ maxWidth: '1040px', padding: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={() => navigate('/provider/menu')}
            className="btn btn-outline btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', borderRadius: '10px', backgroundColor: '#ffffff' }}
          >
            <ArrowLeft size={15} /> Back to Profile Menu
          </button>

          <button
            type="button"
            data-testid="add-team-member-btn"
            disabled={!summary.canAddMore}
            onClick={() => setShowModal(true)}
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 800 }}
          >
            <PlusCircle size={16} /> Add Team Member ({summary.activeMembers}/{summary.maxLimit})
          </button>
        </div>

        {banner && (
          <div
            style={{
              padding: '0.85rem 1.15rem',
              borderRadius: '12px',
              marginBottom: '1rem',
              fontWeight: 700,
              fontSize: '0.86rem',
              backgroundColor: banner.type === 'success' ? '#dcfce7' : '#fee2e2',
              color: banner.type === 'success' ? '#166534' : '#b91c1c',
            }}
          >
            {banner.text}
          </div>
        )}

        <div style={{ backgroundColor: '#ffffff', borderRadius: '18px', border: '1px solid #e2e8f0', padding: '1.5rem', marginBottom: '1.25rem' }}>
          <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={22} color="#0284c7" /> Healthcare Team Management (Max {summary.maxLimit} Professionals)
          </h1>
          <p style={{ margin: '0.3rem 0 1rem', fontSize: '0.85rem', color: '#64748b' }}>
            Add verified physiotherapists, occupational therapists, or elder care professionals with their individual photographs and certificates. Once Admin verifies a team member, you can assign them directly to patient bookings so the patient always sees who is visiting.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
            <div style={{ backgroundColor: '#eff6ff', borderRadius: '12px', padding: '0.85rem', border: '1px solid #bfdbfe' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#1d4ed8' }}>TOTAL TEAM</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#1e3a8a' }}>{summary.totalMembers}</div>
            </div>
            <div style={{ backgroundColor: '#f0fdf4', borderRadius: '12px', padding: '0.85rem', border: '1px solid #bbf7d0' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#15803d' }}>VERIFIED &amp; ASSIGNABLE</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#14532d' }}>{summary.verifiedMembers}</div>
            </div>
            <div style={{ backgroundColor: '#fffbeb', borderRadius: '12px', padding: '0.85rem', border: '1px solid #fde68a' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#b45309' }}>PENDING APPROVAL</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#78350f' }}>{summary.pendingMembers}</div>
            </div>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>Loading your team...</div>
        ) : members.length === 0 ? (
          <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px dashed #cbd5e1', padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
            No team members added yet. Add up to 10 verified healthcare specialists under your practice.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1rem' }}>
            {members.map((m) => {
              const pUrl = getProviderPhotoUrl(m.photo);
              return (
                <div
                  key={m._id}
                  data-testid="team-member-card"
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '16px',
                    border: '1px solid #e2e8f0',
                    padding: '1.15rem',
                    opacity: m.isActive ? 1 : 0.72,
                  }}
                >
                  <div style={{ display: 'flex', gap: '0.9rem', alignItems: 'center' }}>
                    <div
                      style={{
                        width: '62px',
                        height: '62px',
                        borderRadius: '50%',
                        overflow: 'hidden',
                        backgroundColor: '#e0f2fe',
                        border: '2px solid #0284c7',
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {pUrl ? (
                        <img src={pUrl} alt={m.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <strong style={{ color: '#0369a1', fontSize: '1.3rem' }}>{m.fullName?.charAt(0)}</strong>
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 900, fontSize: '1rem', color: '#0f172a' }}>{m.fullName}</div>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0284c7' }}>{m.category}</div>
                      <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '2px' }}>
                        <Award size={12} style={{ verticalAlign: 'middle' }} /> {m.qualification} | {m.experienceYears} Yrs Exp
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        <Phone size={11} style={{ verticalAlign: 'middle' }} /> +91 {m.phone} • {m.gender}
                      </div>
                    </div>
                  </div>

                  {m.specialization && (
                    <div style={{ fontSize: '0.77rem', color: '#334155', marginTop: '0.6rem', backgroundColor: '#f8fafc', padding: '0.4rem 0.65rem', borderRadius: '8px' }}>
                      Specialization: <strong>{m.specialization}</strong>
                    </div>
                  )}

                  {m.rejectionReason && (
                    <div style={{ fontSize: '0.75rem', color: '#b91c1c', fontWeight: 700, marginTop: '0.5rem', backgroundColor: '#fee2e2', padding: '0.4rem 0.65rem', borderRadius: '8px' }}>
                      Rejection Reason: {m.rejectionReason}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.8rem', paddingTop: '0.7rem', borderTop: '1px solid #f1f5f9', flexWrap: 'wrap', gap: '0.4rem' }}>
                    {renderBadge(m.verificationStatus)}

                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      {Array.isArray(m.qualificationDocIds) && m.qualificationDocIds[0]?._id && (
                        <button
                          type="button"
                          onClick={() =>
                            setViewerDoc({
                              docId: m.qualificationDocIds[0]._id,
                              docType: `${m.fullName} — Qualification Certificate`,
                              originalName: m.qualificationDocIds[0].originalName || 'certificate',
                              mimeType: m.qualificationDocIds[0].mimeType,
                            })
                          }
                          className="btn btn-outline btn-sm"
                          style={{ fontSize: '0.72rem', padding: '0.25rem 0.5rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        >
                          <Eye size={12} /> Cert
                        </button>
                      )}
                      {m.idProofDocId?._id && (
                        <button
                          type="button"
                          onClick={() =>
                            setViewerDoc({
                              docId: m.idProofDocId._id,
                              docType: `${m.fullName} — ID Proof`,
                              originalName: m.idProofDocId.originalName || 'id-proof',
                              mimeType: m.idProofDocId.mimeType,
                            })
                          }
                          className="btn btn-outline btn-sm"
                          style={{ fontSize: '0.72rem', padding: '0.25rem 0.5rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        >
                          <ShieldCheck size={12} /> ID
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(m._id, !m.isActive)}
                        className="btn btn-outline btn-sm"
                        style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }}
                      >
                        {m.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Team Member Modal */}
      {showModal && (
        <div
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.6)', zIndex: 2200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
          onClick={() => setShowModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: '#ffffff', borderRadius: '18px', padding: '1.5rem', width: '100%', maxWidth: '540px', maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 900 }}>Add Healthcare Professional</h3>
              <button type="button" onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateMember} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.25rem' }}>
                  Individual Real Profile Photograph (Mandatory)*
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  {photoUrl && (
                    <img src={getProviderPhotoUrl(photoUrl)!} alt="Preview" style={{ width: '50px', height: '50px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #0284c7' }} />
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={(e) => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'TEAM_PHOTO')}
                  />
                  {uploadingField === 'TEAM_PHOTO' && <span style={{ fontSize: '0.74rem', color: '#0284c7' }}>Uploading...</span>}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Full Name*</label>
                  <input className="form-input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Rahul Sharma" required />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Mobile Number*</label>
                  <input className="form-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" required />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Gender</label>
                  <select className="form-input" value={gender} onChange={(e: any) => setGender(e.target.value)}>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Professional Category*</label>
                  <select className="form-input" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="Physiotherapy">Physiotherapy</option>
                    <option value="Occupational Therapy">Occupational Therapy</option>
                    <option value="Elder Care">Elder Care</option>
                    <option value="Nursing Care">Nursing Care</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Qualification*</label>
                  <input className="form-input" value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="e.g. BPT / MPT / BOT" required />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Experience (Years)*</label>
                  <input className="form-input" type="number" min={0} value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} required />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>Specialization</label>
                <input className="form-input" value={specialization} onChange={(e) => setSpecialization(e.target.value)} placeholder="e.g. Orthopedic Rehab, Stroke Recovery" />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block' }}>Qualification Certificate (PDF/Image)</label>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
                  onChange={(e) => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'TEAM_QUALIFICATION')}
                />
                {qualDocId && <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 700 }}>✓ Qualification certificate attached</span>}
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block' }}>Identity Verification Document (Aadhaar / PAN)</label>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/jpg,image/png,image/webp"
                  onChange={(e) => e.target.files?.[0] && handleUploadAsset(e.target.files[0], 'TEAM_ID_PROOF')}
                />
                {idProofDocId && <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 700 }}>✓ ID Proof attached</span>}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-outline btn-sm">Cancel</button>
                <button type="submit" disabled={submitting || !photoDocId} className="btn btn-primary btn-sm" style={{ fontWeight: 800 }}>
                  {submitting ? 'Submitting...' : 'Submit for Verification'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
