import React, { useState, useEffect, useRef } from 'react';
import adminApi, { getAdminApiBaseUrl } from '../api/adminClient';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  ExternalLink,
  RefreshCw,
  CheckCircle,
  XCircle,
  FileText,
  AlertTriangle,
} from 'lucide-react';

export interface DocumentViewerModalProps {
  docId: string;
  docType: string;
  originalName?: string;
  onClose: () => void;
  onVerify?: (docId: string) => Promise<void> | void;
  onReject?: (docId: string, reason: string) => Promise<void> | void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  docId,
  docType,
  originalName = 'Document',
  onClose,
  onVerify,
  onReject,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('');
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [isRejecting, setIsRejecting] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const blobUrlRef = useRef<string | null>(null);

  const revokeCurrentBlob = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  const fetchDocumentBlob = async () => {
    setLoading(true);
    setError(null);
    revokeCurrentBlob();
    setBlobUrl(null);
    try {
      const response = await adminApi.get(`/documents/view/${docId}`, {
        responseType: 'blob',
      });

      const headerType = String(response.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const lowerName = (originalName || '').toLowerCase();
      let detectedType = headerType;
      if (!detectedType || detectedType === 'application/octet-stream') {
        if (lowerName.endsWith('.pdf')) detectedType = 'application/pdf';
        else if (lowerName.endsWith('.png')) detectedType = 'image/png';
        else if (lowerName.endsWith('.webp')) detectedType = 'image/webp';
        else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) detectedType = 'image/jpeg';
        else detectedType = 'application/pdf';
      }
      if (detectedType.includes('application/json')) {
        throw new Error('Unauthorized or expired document preview session. Please refresh Admin login.');
      }
      setMimeType(detectedType);

      const blob = new Blob([response.data], { type: detectedType });
      const objectUrl = URL.createObjectURL(blob);
      blobUrlRef.current = objectUrl;
      setBlobUrl(objectUrl);
    } catch (err: any) {
      console.error('Failed to load document binary', err);
      let message = 'Failed to load document preview.';
      if (err.response?.status === 401) {
        message = 'Unauthorized: Admin authentication token missing or expired.';
      } else if (err.response?.status === 403) {
        message = 'Access Denied: You do not have permission to view this document.';
      } else if (err.response?.status === 404) {
        message = 'Document file not found on server.';
      } else if (err.message) {
        message = err.message;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocumentBlob();
    return () => {
      revokeCurrentBlob();
    };
  }, [docId]);

  const handleZoomIn = () => setZoom((prev) => Math.min(prev + 0.25, 3.0));
  const handleZoomOut = () => setZoom((prev) => Math.max(prev - 0.25, 0.5));
  const handleResetZoom = () => {
    setZoom(1);
    setRotation(0);
  };
  const handleRotate = () => setRotation((prev) => (prev + 90) % 360);

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = originalName || `document_${docId}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenInNewTab = () => {
    if (blobUrl) {
      window.open(blobUrl, '_blank');
      return;
    }
    // Fallback: Open with token query parameter
    const token = localStorage.getItem('admin_token') || '';
    const baseUrl = getAdminApiBaseUrl();
    const url = `${baseUrl}/documents/view/${docId}?token=${encodeURIComponent(token)}`;
    window.open(url, '_blank');
  };

  const handleConfirmVerify = async () => {
    if (!onVerify) return;
    setActionLoading(true);
    try {
      await onVerify(docId);
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!onReject) return;
    if (!rejectReason.trim()) {
      alert('Please specify a rejection reason for this document.');
      return;
    }
    setActionLoading(true);
    try {
      await onReject(docId, rejectReason.trim());
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  const isPdf = mimeType.includes('pdf') || originalName.toLowerCase().endsWith('.pdf');

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        zIndex: 2000,
        display: 'flex',
        flexDirection: 'column',
        backdropFilter: 'blur(4px)',
      }}
    >
      {/* Top Navigation & Toolbar Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '0.85rem 1.5rem',
          backgroundColor: '#0f172a',
          color: '#ffffff',
          borderBottom: '1px solid #334155',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <FileText size={20} color="#38bdf8" />
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
              {docType}: <span style={{ color: '#94a3b8', fontWeight: 500 }}>{originalName}</span>
            </h3>
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
              ID: {docId} • {isPdf ? 'PDF Document' : 'Image File'}
            </span>
          </div>
        </div>

        {/* Action Controls Toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {!isPdf && (
            <>
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                title="Zoom Out"
                className="btn btn-outline btn-sm"
                style={{ color: '#f8fafc', borderColor: '#475569', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <ZoomOut size={14} /> Zoom -
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                title="Reset Zoom"
                className="btn btn-outline btn-sm"
                style={{ color: '#f8fafc', borderColor: '#475569' }}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 3.0}
                title="Zoom In"
                className="btn btn-outline btn-sm"
                style={{ color: '#f8fafc', borderColor: '#475569', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <ZoomIn size={14} /> Zoom +
              </button>
              <button
                type="button"
                onClick={handleRotate}
                title="Rotate 90 degrees"
                className="btn btn-outline btn-sm"
                style={{ color: '#f8fafc', borderColor: '#475569', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <RotateCw size={14} /> Rotate
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleDownload}
            disabled={!blobUrl}
            title="Download Document"
            className="btn btn-outline btn-sm"
            style={{ color: '#f8fafc', borderColor: '#475569', display: 'flex', alignItems: 'center', gap: '4px' }}
          >
            <Download size={14} /> Download
          </button>

          <button
            type="button"
            onClick={handleOpenInNewTab}
            title="Open in Full Tab"
            className="btn btn-outline btn-sm"
            style={{ color: '#f8fafc', borderColor: '#475569', display: 'flex', alignItems: 'center', gap: '4px' }}
          >
            <ExternalLink size={14} /> Open in New Tab
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close Viewer"
            className="btn btn-sm"
            style={{ backgroundColor: '#dc2626', color: 'white', border: 'none', marginLeft: '0.5rem' }}
          >
            <X size={16} /> Close
          </button>
        </div>
      </div>

      {/* Main Document Display Area (Clean light canvas prevents blank black screen) */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'auto',
          padding: '1.25rem',
          backgroundColor: '#e2e8f0',
          position: 'relative',
          minHeight: '68vh',
        }}
      >
        {loading && (
          <div style={{ textAlign: 'center', color: '#94a3b8' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                border: '3px solid #334155',
                borderTopColor: '#38bdf8',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite',
                margin: '0 auto 1rem',
              }}
            />
            <p style={{ fontWeight: 600 }}>Loading secure document preview...</p>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Authenticating access credentials</span>
          </div>
        )}

        {error && (
          <div
            style={{
              backgroundColor: '#1e293b',
              border: '1px solid #ef4444',
              borderRadius: '12px',
              padding: '2rem',
              maxWidth: '480px',
              textAlign: 'center',
              color: '#f8fafc',
            }}
          >
            <AlertTriangle size={36} color="#ef4444" style={{ margin: '0 auto 1rem' }} />
            <h4 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '0.5rem' }}>Failed to Load Document</h4>
            <p style={{ fontSize: '0.9rem', color: '#cbd5e1', marginBottom: '1.5rem' }}>{error}</p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={fetchDocumentBlob}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <RefreshCw size={14} /> Retry
              </button>
              <button type="button" onClick={handleOpenInNewTab} className="btn btn-outline btn-sm">
                <ExternalLink size={14} /> Try Direct Link
              </button>
            </div>
          </div>
        )}

        {!loading && !error && blobUrl && (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'auto',
            }}
          >
            {isPdf ? (
              <iframe
                src={`${blobUrl}#toolbar=1&navpanes=0`}
                title={originalName}
                style={{
                  width: '100%',
                  height: '100%',
                  minHeight: '72vh',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  backgroundColor: '#ffffff',
                }}
              />
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: '100%',
                  minWidth: '100%',
                }}
              >
                <img
                  src={blobUrl}
                  alt={originalName}
                  style={{
                    maxWidth: '90%',
                    maxHeight: '85vh',
                    objectFit: 'contain',
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    transition: 'transform 0.2s ease-in-out',
                    borderRadius: '8px',
                    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)',
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Admin Decision Bar (If verify/reject callbacks provided) */}
      {(onVerify || onReject) && (
        <div
          style={{
            padding: '1rem 1.5rem',
            backgroundColor: '#0f172a',
            borderTop: '1px solid #334155',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ color: '#94a3b8', fontSize: '0.85rem' }}>
            <span>Verification Status Decision for: </span>
            <strong style={{ color: '#f8fafc' }}>{docType}</strong>
          </div>

          {!isRejecting ? (
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              {onReject && (
                <button
                  type="button"
                  onClick={() => setIsRejecting(true)}
                  disabled={actionLoading}
                  className="btn btn-sm"
                  style={{ backgroundColor: '#ef4444', color: 'white', fontWeight: 700 }}
                >
                  <XCircle size={14} /> Reject Document & Request Re-upload
                </button>
              )}
              {onVerify && (
                <button
                  type="button"
                  onClick={handleConfirmVerify}
                  disabled={actionLoading}
                  className="btn btn-sm"
                  style={{ backgroundColor: '#10b981', color: 'white', fontWeight: 700 }}
                >
                  <CheckCircle size={14} /> Approve & Mark VERIFIED
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', width: '100%', maxWidth: '640px' }}>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason (e.g. Document image is blurry or expired. Please upload a clear original copy)"
                className="form-input"
                style={{ flex: 1, fontSize: '0.85rem' }}
                autoFocus
              />
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={actionLoading || !rejectReason.trim()}
                className="btn btn-danger btn-sm"
                style={{ fontWeight: 700 }}
              >
                Confirm Rejection
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRejecting(false);
                  setRejectReason('');
                }}
                className="btn btn-outline btn-sm"
                style={{ color: '#94a3b8' }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
