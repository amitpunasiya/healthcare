import React, { useCallback, useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  Download,
  Eye,
  Calendar,
  Building,
  AlertCircle,
  FlaskConical,
} from 'lucide-react';
import api from '../api/client';
import { Badge, Button, Card, EmptyState, SkeletonCard, useToast } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';

export const MyLabReportsPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openingId, setOpeningId] = useState<string | null>(null);

  const openReportSecurely = async (reportId: string, inline: boolean) => {
    setOpeningId(reportId);
    setError('');
    try {
      const res = await api.get(`/reports/${reportId}/signed-url`, { params: { inline } });
      const signedUrl = res.data?.signedUrl;
      if (!signedUrl) {
        throw new Error('Unable to generate secure download link');
      }
      if (inline) {
        window.open(signedUrl, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = signedUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to open secure report.';
      setError(msg);
      toast.error(msg);
    } finally {
      setOpeningId(null);
    }
  };

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/reports/my-reports');
      if (res.data?.success) {
        setReports(res.data.reports || []);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.message || 'Failed to load your medical reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReports();
  }, [fetchReports]);

  return (
    <div className="vit-page vit-page--narrow">
      <div className="vit-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: spacing[1] }}>
          <FileText size={24} strokeWidth={2} color={colors.primary} aria-hidden="true" />
          <h1 className="vit-h1" style={{ margin: 0 }}>My Digital Blood Test Reports</h1>
        </div>
        <p className="vit-subtitle">
          Preview and download verified pathology reports issued by your diagnostic centres
        </p>
      </div>

      {error && reports.length > 0 ? (
        <div
          role="alert"
          style={{
            padding: `${spacing[3]} ${spacing[4]}`,
            backgroundColor: colors.dangerBg,
            border: `1px solid ${colors.dangerBorder}`,
            color: colors.dangerText,
            borderRadius: radius.sm,
            marginBottom: spacing[4],
            display: 'flex',
            alignItems: 'center',
            gap: spacing[2],
            fontSize: fontSize.sm,
            fontWeight: 600,
          }}
        >
          <AlertCircle size={17} strokeWidth={2} aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : error && reports.length === 0 ? (
        <EmptyState
          variant="error"
          title="Could not load medical reports"
          description={error}
          actionLabel="Retry"
          onAction={() => void fetchReports()}
        />
      ) : reports.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<FlaskConical size={26} strokeWidth={2} aria-hidden="true" />}
          title="No medical reports yet"
          description="After a home sample collection completes, your digital reports will appear here."
          actionLabel="Book a Blood Test"
          onAction={() => navigate('/services')}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          {reports.map((report) => (
            <Card key={report._id} padding="md">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: spacing[4],
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap', marginBottom: spacing[1] }}>
                    <h2 style={{ margin: 0, fontSize: fontSize.lg, fontWeight: 700, color: colors.text }}>
                      {report.testName}
                    </h2>
                    <Badge variant="success">Verified Report v{report.version}</Badge>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      gap: spacing[4],
                      fontSize: fontSize.xs,
                      color: colors.textMuted,
                      marginTop: spacing[2],
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
                      <Building size={14} strokeWidth={2} aria-hidden="true" />
                      {report.labId?.labName || 'Diagnostic Centre'}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
                      <Calendar size={14} strokeWidth={2} aria-hidden="true" />
                      Uploaded {new Date(report.createdAt).toLocaleDateString()}
                    </span>
                    {report.bookingId?.bookingNumber ? (
                      <Link
                        to={`/bookings/${report.bookingId._id || ''}`}
                        style={{ color: colors.primary, fontWeight: 700, textDecoration: 'none' }}
                      >
                        Order #{report.bookingId.bookingNumber}
                      </Link>
                    ) : null}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap' }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={openingId === report._id}
                    loadingText="Authorizing..."
                    leftIcon={<Eye size={15} strokeWidth={2} />}
                    onClick={() => void openReportSecurely(report._id, true)}
                  >
                    View Online
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={openingId === report._id}
                    loadingText="Authorizing..."
                    leftIcon={<Download size={15} strokeWidth={2} />}
                    onClick={() => void openReportSecurely(report._id, false)}
                  >
                    Download PDF
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
