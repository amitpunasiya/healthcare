import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Download,
  Eye,
  Calendar,
  Building,
  CheckCircle2,
  AlertCircle,
  FlaskConical,
  ExternalLink,
} from 'lucide-react';
import api from '../api/client';

export const MyLabReportsPage: React.FC = () => {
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
      setError(err.response?.data?.message || err.message || 'Failed to open secure report');
    } finally {
      setOpeningId(null);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const res = await api.get('/reports/my-reports');
      if (res.data?.success) {
        setReports(res.data.reports || []);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.message || 'Failed to load your medical reports');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container" style={{ padding: '3.5rem 1.5rem', maxWidth: '1000px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
        <FileText size={28} color="var(--primary)" />
        <h1 style={{ fontSize: '1.85rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
          My Digital Blood Test Reports
        </h1>
      </div>
      <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', margin: '0 0 2rem 0' }}>
        Access, preview and download verified digital pathology reports issued by your diagnostic centres
      </p>

      {error && (
        <div style={{ padding: '0.75rem 1rem', background: '#fee2e2', color: '#991b1b', borderRadius: '8px', marginBottom: '1.5rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
          Loading your medical reports...
        </div>
      ) : reports.length === 0 ? (
        <div className="card" style={{ padding: '4rem 2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          <FlaskConical size={48} style={{ margin: '0 auto 1rem auto', opacity: 0.4 }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
            No Medical Reports Yet
          </h3>
          <p style={{ margin: '0 0 1.5rem 0', fontSize: '0.9rem' }}>
            When you complete a home sample collection, your certified digital reports will appear here securely.
          </p>
          <Link to="/services" className="btn btn-primary">
            Book a Blood Test
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {reports.map((report) => (
            <div
              key={report._id}
              className="card"
              style={{
                padding: '1.25rem 1.5rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    {report.testName}
                  </h3>
                  <span style={{ padding: '2px 8px', borderRadius: 12, background: '#dcfce7', color: '#166534', fontSize: '0.75rem', fontWeight: 700 }}>
                    Verified Report v{report.version}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '1.25rem', fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Building size={14} /> {report.labId?.labName || 'Diagnostic Centre'}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={14} /> Uploaded on {new Date(report.createdAt).toLocaleDateString()}
                  </span>
                  {report.bookingId?.bookingNumber && (
                    <span>Order #{report.bookingId.bookingNumber}</span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  disabled={openingId === report._id}
                  onClick={() => openReportSecurely(report._id, true)}
                  className="btn btn-outline btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <Eye size={14} /> {openingId === report._id ? 'Authorizing...' : 'View Online'}
                </button>
                <button
                  type="button"
                  disabled={openingId === report._id}
                  onClick={() => openReportSecurely(report._id, false)}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <Download size={14} /> {openingId === report._id ? 'Authorizing...' : 'Download PDF'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

