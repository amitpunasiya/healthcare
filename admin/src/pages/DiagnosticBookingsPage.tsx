import React, { useState, useEffect } from 'react';
import {
  FlaskConical,
  Calendar,
  Clock,
  User,
  Phone,
  MapPin,
  CheckCircle,
  Clock3,
  FileText,
  Download,
  AlertCircle,
  Eye,
} from 'lucide-react';
import adminApi from '../api/adminClient';

export const DiagnosticBookingsPage: React.FC = () => {
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [selectedBooking, setSelectedBooking] = useState<any>(null);

  useEffect(() => {
    loadBookings();
  }, [filterStatus]);

  const loadBookings = async () => {
    setLoading(true);
    try {
      const url =
        filterStatus === 'ALL'
          ? '/bookings?serviceMode=HOME_VISIT&limit=50'
          : `/bookings?serviceMode=HOME_VISIT&status=${filterStatus}&limit=50`;
      const res = await adminApi.get(url);
      if (res.data?.success) {
        // Filter for diagnostic bookings (with items or labId)
        const diag = res.data.bookings.filter(
          (b: any) =>
            b.items?.length > 0 ||
            b.labId ||
            b.serviceCategoryId?.slug === 'lab-test' ||
            b.serviceCategoryId?.name?.toLowerCase().includes('lab')
        );
        setBookings(diag);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string, collectionStatus?: string) => {
    if (status === 'COMPLETED') {
      return (
        <span style={{ padding: '3px 8px', borderRadius: 12, background: '#dcfce7', color: '#166534', fontSize: '0.75rem', fontWeight: 700 }}>
          ✓ Completed
        </span>
      );
    }
    if (collectionStatus === 'SAMPLE_COLLECTED') {
      return (
        <span style={{ padding: '3px 8px', borderRadius: 12, background: '#e0f2fe', color: '#0369a1', fontSize: '0.75rem', fontWeight: 700 }}>
          Sample Collected (Reports Pending)
        </span>
      );
    }
    if (collectionStatus === 'ON_THE_WAY') {
      return (
        <span style={{ padding: '3px 8px', borderRadius: 12, background: '#fef3c7', color: '#92400e', fontSize: '0.75rem', fontWeight: 700 }}>
          Phlebotomist On The Way
        </span>
      );
    }
    if (status === 'ASSIGNED') {
      return (
        <span style={{ padding: '3px 8px', borderRadius: 12, background: '#ede9fe', color: '#5b21b6', fontSize: '0.75rem', fontWeight: 700 }}>
          Phlebotomist Assigned
        </span>
      );
    }
    return (
      <span style={{ padding: '3px 8px', borderRadius: 12, background: '#f1f5f9', color: '#475569', fontSize: '0.75rem', fontWeight: 700 }}>
        {status}
      </span>
    );
  };

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1200px', margin: '0 auto' }}>
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FlaskConical size={26} color="#0284c7" /> Diagnostic Multi-Test Bookings & Reports
          </h1>
          <p style={{ color: '#64748b', margin: '0.25rem 0 0 0', fontSize: '0.9rem' }}>
            Monitor multi-test home sample collections, assigned phlebotomists, collection progress and digital reports
          </p>
        </div>

        {/* Filter */}
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontWeight: 600 }}
        >
          <option value="ALL">All Diagnostic Orders</option>
          <option value="REQUESTED">Requested / Pending Assignment</option>
          <option value="ASSIGNED">Phlebotomist Assigned</option>
          <option value="ON_THE_WAY">On The Way</option>
          <option value="SAMPLE_COLLECTED">Sample Collected</option>
          <option value="COMPLETED">Completed (Reports Ready)</option>
        </select>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>Loading orders...</div>
      ) : bookings.length === 0 ? (
        <div style={{ background: '#ffffff', borderRadius: 12, padding: '3rem', textAlign: 'center', color: '#94a3b8', border: '1px solid #e2e8f0' }}>
          <FlaskConical size={40} style={{ margin: '0 auto 0.5rem auto', opacity: 0.5 }} />
          <p style={{ margin: 0, fontSize: '0.95rem' }}>No diagnostic test orders match this filter.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
          {bookings.map((b) => (
            <div
              key={b._id}
              style={{
                background: '#ffffff',
                borderRadius: '12px',
                padding: '1.25rem',
                border: '1px solid #e2e8f0',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 800, fontSize: '1rem', color: '#0f172a' }}>
                      #{b.bookingNumber}
                    </span>
                    {getStatusBadge(b.status, b.sampleCollectionStatus)}
                  </div>
                  <div style={{ display: 'flex', gap: '1rem', marginTop: '0.35rem', fontSize: '0.8rem', color: '#64748b' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                      <Calendar size={13} /> {b.bookingDate}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                      <Clock size={13} /> {b.timeSlot?.startTime} - {b.timeSlot?.endTime}
                    </span>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0284c7' }}>
                    ₹{b.pricing?.totalAmount || 0}
                  </div>
                  <span style={{ fontSize: '0.75rem', color: b.pricing?.visitCharges === 0 ? '#16a34a' : '#64748b', fontWeight: 600 }}>
                    {b.pricing?.visitCharges === 0 ? '✓ Visit Charges FREE' : `Visit Charges: ₹${b.pricing?.visitCharges}`}
                  </span>
                </div>
              </div>

              {/* Patient and Address Info */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', padding: '0.75rem', background: '#f8fafc', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 600 }}>PATIENT</span>
                  <strong>{b.customerDetails?.name || 'Patient'}</strong> ({b.customerDetails?.phone})
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem', fontWeight: 600 }}>COLLECTION ADDRESS</span>
                  <span style={{ color: '#334155' }}>
                    {b.serviceAddress?.addressLine1 || b.serviceAddress?.city || 'Home Address'}
                  </span>
                </div>
              </div>

              {/* Ordered Test Items */}
              {b.items && b.items.length > 0 && (
                <div style={{ marginBottom: '0.75rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                    Ordered Tests ({b.items.length}):
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '4px' }}>
                    {b.items.map((it: any, idx: number) => (
                      <span
                        key={idx}
                        style={{
                          background: '#f1f5f9',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          color: '#334155',
                        }}
                      >
                        {it.name} (₹{it.price})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Assigned Phlebotomist Details */}
              {b.assignedEmployeeDetails && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.6rem 0.8rem', background: '#ecfdf5', borderRadius: '8px', border: '1px solid #a7f3d0' }}>
                  {b.assignedEmployeeDetails.photo ? (
                    <img
                      src={b.assignedEmployeeDetails.photo}
                      alt={b.assignedEmployeeDetails.name}
                      style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }}
                    />
                  ) : (
                    <User size={36} color="#059669" />
                  )}
                  <div style={{ fontSize: '0.85rem' }}>
                    <span style={{ color: '#065f46', fontWeight: 700 }}>
                      Assigned Phlebotomist: {b.assignedEmployeeDetails.name}
                    </span>
                    <div style={{ color: '#047857', fontSize: '0.75rem' }}>
                      ID: {b.assignedEmployeeDetails.employeeId} • Phone: {b.assignedEmployeeDetails.phone}
                    </div>
                  </div>
                </div>
              )}

              {/* Digital Reports Section */}
              {b.digitalReports && b.digitalReports.length > 0 && (
                <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#059669', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '0.35rem' }}>
                    <FileText size={14} /> Available Digital Reports ({b.digitalReports.length})
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {b.digitalReports.map((r: any, idx: number) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await adminApi.get(`/reports/${r.reportId}/signed-url`, {
                              params: { inline: false },
                            });
                            if (res.data?.signedUrl) {
                              window.open(res.data.signedUrl, '_blank', 'noopener,noreferrer');
                            }
                          } catch (err: any) {
                            alert(err?.response?.data?.message || 'Failed to generate authorized report URL.');
                          }
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          background: '#0284c7',
                          color: '#ffffff',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <Download size={12} /> {r.testName || 'Download Report'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

