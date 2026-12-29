import React, { useState, useEffect } from 'react';
import {
  FlaskConical,
  Calendar,
  Clock,
  User,
  FileText,
  Download,
  Eye,
} from 'lucide-react';
import adminApi, { getAdminApiBaseUrl } from '../api/adminClient';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Select,
  SkeletonCard,
  useToast,
} from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import { tokens } from '../theme/tokens';

export const DiagnosticBookingsPage: React.FC = () => {
  const resolveAdminPhotoUrl = (photo?: string | null): string | null => {
    if (!photo || typeof photo !== 'string') return null;
    const trimmed = photo.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) return trimmed;
    const origin = getAdminApiBaseUrl().replace(/\/api\/v1\/?$/, '');
    return `${origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
  };
  const toast = useToast();
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});
  const [previewReport, setPreviewReport] = useState<{ reportId: string; title: string; fileName?: string } | null>(null);

  useEffect(() => {
    loadBookings();
  }, [filterStatus]);

  const loadBookings = async () => {
    setLoading(true);
    setError(null);
    try {
      const url =
        filterStatus === 'ALL'
          ? '/bookings?serviceMode=HOME_VISIT&limit=50'
          : `/bookings?serviceMode=HOME_VISIT&status=${filterStatus}&limit=50`;
      const res = await adminApi.get(url);
      if (res.data?.success) {
        const diag = (res.data.bookings || []).filter(
          (b: any) =>
            b.items?.length > 0 ||
            b.labId ||
            b.serviceCategoryId?.slug === 'lab-test' ||
            b.serviceCategoryId?.name?.toLowerCase().includes('lab')
        );
        setBookings(diag);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.message || 'Failed to load diagnostic orders.');
    } finally {
      setLoading(false);
    }
  };

  const getStatusMeta = (status: string, collectionStatus?: string): { label: string; variant: BadgeVariant } => {
    if (status === 'COMPLETED') return { label: 'Completed', variant: 'success' };
    if (collectionStatus === 'SAMPLE_COLLECTED') return { label: 'Sample Collected (Reports Pending)', variant: 'info' };
    if (collectionStatus === 'ON_THE_WAY') return { label: 'Phlebotomist On The Way', variant: 'warning' };
    if (status === 'ASSIGNED') return { label: 'Phlebotomist Assigned', variant: 'info' };
    if (status === 'CANCELLED' || status === 'REJECTED') return { label: status, variant: 'danger' };
    return { label: status, variant: 'neutral' };
  };

  return (
    <div className="admin-page-container" style={{ maxWidth: '1280px' }}>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Diagnostic Multi-Test Bookings &amp; Reports</h1>
          <p className="admin-page-subtitle">
            Monitor home sample collections, assigned phlebotomists, collection progress, and digital reports.
          </p>
        </div>

        <div style={{ minWidth: '240px' }}>
          <Select
            label="Filter Order Status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Diagnostic Orders' },
              { value: 'REQUESTED', label: 'Requested / Pending Assignment' },
              { value: 'ASSIGNED', label: 'Phlebotomist Assigned' },
              { value: 'ON_THE_WAY', label: 'On The Way' },
              { value: 'SAMPLE_COLLECTED', label: 'Sample Collected' },
              { value: 'COMPLETED', label: 'Completed (Reports Ready)' },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          {[1, 2, 3].map((idx) => (
            <SkeletonCard key={idx} lines={3} />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          variant="error"
          title="Unable to load diagnostic orders"
          description={error}
          actionLabel="Retry"
          onAction={loadBookings}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={<FlaskConical size={24} strokeWidth={2} />}
          title="No diagnostic orders found"
          description="No diagnostic test orders match the selected filter."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          {bookings.map((b) => {
            const st = getStatusMeta(b.status, b.sampleCollectionStatus);
            const showPhoto = Boolean(b.assignedEmployeeDetails?.photo) && !failedPhotos[b._id];
            return (
              <Card key={b._id} padding="md">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: tokens.spacing[3],
                    marginBottom: tokens.spacing[3],
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: tokens.fontSize.base, color: tokens.colors.text }}>
                        #{b.bookingNumber}
                      </strong>
                      <Badge variant={st.variant}>{st.label}</Badge>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: tokens.spacing[4],
                        marginTop: tokens.spacing[1],
                        fontSize: tokens.fontSize.xs,
                        color: tokens.colors.textMuted,
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Calendar size={14} strokeWidth={2} aria-hidden="true" /> {b.bookingDate}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={14} strokeWidth={2} aria-hidden="true" /> {b.timeSlot?.startTime} - {b.timeSlot?.endTime}
                      </span>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, color: tokens.colors.primary }}>
                      ₹{b.pricing?.totalAmount || 0}
                    </div>
                    <span
                      style={{
                        fontSize: tokens.fontSize.xs,
                        color: b.pricing?.visitCharges === 0 ? tokens.colors.successText : tokens.colors.textMuted,
                        fontWeight: 600,
                      }}
                    >
                      {b.pricing?.visitCharges === 0 ? 'Visit charges free' : `Visit charges: ₹${b.pricing?.visitCharges}`}
                    </span>
                  </div>
                </div>

                <Card variant="subtle" padding="sm" style={{ marginBottom: tokens.spacing[3] }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[3], fontSize: tokens.fontSize.sm }}>
                    <div>
                      <span style={{ color: tokens.colors.textMuted, display: 'block', fontSize: tokens.fontSize.xs, fontWeight: 700 }}>
                        PATIENT
                      </span>
                      <strong>{b.customerDetails?.name || 'Patient'}</strong> ({b.customerDetails?.phone})
                    </div>
                    <div>
                      <span style={{ color: tokens.colors.textMuted, display: 'block', fontSize: tokens.fontSize.xs, fontWeight: 700 }}>
                        COLLECTION ADDRESS
                      </span>
                      <span style={{ color: tokens.colors.textSecondary }}>
                        {b.serviceAddress?.addressLine1 || b.serviceAddress?.city || 'Home Address'}
                      </span>
                    </div>
                  </div>
                </Card>

                {b.items && b.items.length > 0 ? (
                  <div style={{ marginBottom: tokens.spacing[3] }}>
                    <span
                      style={{
                        fontSize: tokens.fontSize.xs,
                        fontWeight: 700,
                        color: tokens.colors.textMuted,
                        textTransform: 'uppercase',
                        display: 'block',
                        marginBottom: tokens.spacing[1],
                      }}
                    >
                      Ordered Tests ({b.items.length})
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
                      {b.items.map((it: any, idx: number) => (
                        <Badge key={idx} variant="neutral" hideIcon>
                          {it.name} (₹{it.price})
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}

                {b.assignedEmployeeDetails ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: tokens.spacing[3],
                      padding: tokens.spacing[3],
                      backgroundColor: tokens.colors.successBg,
                      borderRadius: tokens.radius.sm,
                      border: `1px solid ${tokens.colors.successBorder}`,
                    }}
                  >
                    {showPhoto && resolveAdminPhotoUrl(b.assignedEmployeeDetails.photo) ? (
                      <img
                        src={resolveAdminPhotoUrl(b.assignedEmployeeDetails.photo)!}
                        alt={b.assignedEmployeeDetails.name}
                        onError={() => setFailedPhotos((prev) => ({ ...prev, [b._id]: true }))}
                        style={{ width: 36, height: 36, borderRadius: tokens.radius.full, objectFit: 'cover', flexShrink: 0 }}
                      />
                    ) : (
                      <User size={32} strokeWidth={2} color={tokens.colors.success} aria-hidden="true" />
                    )}
                    <div style={{ fontSize: tokens.fontSize.sm }}>
                      <div style={{ color: tokens.colors.successText, fontWeight: 700 }}>
                        Assigned Phlebotomist: {b.assignedEmployeeDetails.name}
                      </div>
                      <div style={{ color: tokens.colors.textSecondary, fontSize: tokens.fontSize.xs }}>
                        ID: {b.assignedEmployeeDetails.employeeId} &middot; Phone: {b.assignedEmployeeDetails.phone}
                      </div>
                    </div>
                  </div>
                ) : null}

                {b.digitalReports && b.digitalReports.length > 0 ? (
                  <div
                    style={{
                      marginTop: tokens.spacing[3],
                      paddingTop: tokens.spacing[3],
                      borderTop: `1px solid ${tokens.colors.border}`,
                    }}
                  >
                    <div
                      style={{
                        fontSize: tokens.fontSize.xs,
                        fontWeight: 700,
                        color: tokens.colors.successText,
                        display: 'flex',
                        alignItems: 'center',
                        gap: tokens.spacing[1],
                        marginBottom: tokens.spacing[2],
                      }}
                    >
                      <FileText size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Available Digital Reports ({b.digitalReports.length})</span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
                      {b.digitalReports.map((r: any, idx: number) => (
                        <div key={r.reportId || idx} style={{ display: 'inline-flex', gap: tokens.spacing[1] }}>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            leftIcon={<Eye size={14} strokeWidth={2} />}
                            onClick={() =>
                              setPreviewReport({
                                reportId: r.reportId,
                                title: r.reportTitle || r.testName || 'Laboratory Report',
                                fileName: r.fileName || 'report.pdf',
                              })
                            }
                          >
                            Preview {r.reportTitle || r.testName || 'Report'}
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            leftIcon={<Download size={14} strokeWidth={2} />}
                            onClick={async () => {
                              try {
                                const res = await adminApi.get(`/reports/${r.reportId}/signed-url`, {
                                  params: { inline: false },
                                });
                                if (res.data?.signedUrl) {
                                  window.open(res.data.signedUrl, '_blank', 'noopener,noreferrer');
                                }
                              } catch (err: any) {
                                toast.error(err?.response?.data?.message || 'Failed to generate authorized report URL.');
                              }
                            }}
                          >
                            Download
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      {previewReport ? (
        <DocumentViewerModal
          docId={previewReport.reportId}
          docType={previewReport.title}
          originalName={previewReport.fileName}
          endpointPath={`/reports/${previewReport.reportId}/preview`}
          onClose={() => setPreviewReport(null)}
        />
      ) : null}
    </div>
  );
};
