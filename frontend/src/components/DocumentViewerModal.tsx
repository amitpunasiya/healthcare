import React, { useEffect, useRef, useState } from 'react';
import api, { getApiBaseUrl } from '../api/client';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  ExternalLink,
  RefreshCw,
  FileText,
  AlertTriangle,
} from 'lucide-react';

export interface DocumentViewerModalProps {
  docId: string;
  docType: string;
  originalName?: string;
  mimeTypeHint?: string | null;
  onClose: () => void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  docId,
  docType,
  originalName = 'Document',
  mimeTypeHint,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>(mimeTypeHint || '');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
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
      const response = await api.get(`/documents/view/${docId}`, {
        responseType: 'blob',
      });

      const headerType = String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
      const lowerName = (originalName || '').toLowerCase();
      let detectedType = headerType || mimeTypeHint || '';

      if (!detectedType || detectedType === 'application/octet-stream') {
        if (lowerName.endsWith('.pdf')) detectedType = 'application/pdf';
        else if (lowerName.endsWith('.png')) detectedType = 'image/png';
        else if (lowerName.endsWith('.webp')) detectedType = 'image/webp';
        else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) detectedType = 'image/jpeg';
      }

      if (detectedType.includes('application/json')) {
        throw new Error('Document access expired or unauthorized. Please sign in again.');
      }

      setMimeType(detectedType || 'application/pdf');
      const blob = new Blob([response.data], { type: detectedType || 'application/octet-stream' });
      const objectUrl = URL.createObjectURL(blob);
      blobUrlRef.current = objectUrl;
      setBlobUrl(objectUrl);
    } catch (err: any) {
      let message = 'Unable to load document preview.';
      if (err?.response?.status === 401) {
        message = 'Your session has expired. Please log in again to view private documents.';
      } else if (err?.response?.status === 403) {
        message = 'Access denied: Private documents are only accessible to the authorized owner or Vitlojas Admin.';
      } else if (err?.response?.status === 404) {
        message = 'Document file was not found on the server. Please re-upload a fresh copy.';
      } else if (err?.message) {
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

  const handleDownload = async () => {
    try {
      if (blobUrl) {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = originalName || `vitlojas_document_${docId}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
      }
      const res = await api.get(`/documents/view/${docId}?download=true`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = originalName || `vitlojas_document_${docId}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      alert('Failed to download document. Please retry.');
    }
  };

  const handleOpenInNewTab = () => {
    if (blobUrl) {
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const token = localStorage.getItem('token') || '';
    const url = `${getApiBaseUrl()}/documents/view/${docId}?token=${encodeURIComponent(token)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const isPdf = mimeType.includes('pdf') || (originalName || '').toLowerCase().endsWith('.pdf');
  const isImage =
    mimeType.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp)$/i.test(originalName || '');

  return (
    <div
      data-testid="secure-document-viewer-modal"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        zIndex: 2500,
        display: 'flex',
        flexDirection: 'column',
        backdropFilter: 'blur(3px)',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          maxWidth: '1120px',
          maxHeight: '94vh',
          margin: 'auto',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.35)',
        }}
      >
        {/* Header Toolbar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0.85rem 1.25rem',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            flexWrap: 'wrap',
            gap: '0.65rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
            <FileText size={20} color="#38bdf8" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.96rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {docType}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                {originalName} • {isPdf ? 'PDF Document' : isImage ? 'Image Preview' : mimeType || 'Secure File'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {!isPdf && isImage && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                  disabled={zoom <= 0.5}
                  className="btn btn-outline btn-sm"
                  style={{ color: '#f8fafc', borderColor: '#475569', padding: '0.3rem 0.55rem' }}
                >
                  <ZoomOut size={14} />
                </button>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, minWidth: '42px', textAlign: 'center' }}>
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                  disabled={zoom >= 3}
                  className="btn btn-outline btn-sm"
                  style={{ color: '#f8fafc', borderColor: '#475569', padding: '0.3rem 0.55rem' }}
                >
                  <ZoomIn size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="btn btn-outline btn-sm"
                  style={{ color: '#f8fafc', borderColor: '#475569', padding: '0.3rem 0.55rem' }}
                >
                  <RotateCw size={14} />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleDownload}
              disabled={loading || !!error}
              className="btn btn-sm"
              style={{ backgroundColor: '#0284c7', color: '#ffffff', border: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 700 }}
            >
              <Download size={14} /> Download
            </button>

            <button
              type="button"
              onClick={handleOpenInNewTab}
              disabled={loading || !!error}
              className="btn btn-outline btn-sm"
              style={{ color: '#f8fafc', borderColor: '#475569', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
            >
              <ExternalLink size={14} /> New Tab
            </button>

            <button
              type="button"
              onClick={onClose}
              className="btn btn-sm"
              style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: 700 }}
            >
              <X size={15} /> Close
            </button>
          </div>
        </div>

        {/* Light/Neutral Document Canvas (Prevents Black-Page Blank Rendering) */}
        <div
          style={{
            flex: 1,
            backgroundColor: '#f1f5f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'auto',
            padding: '1rem',
            minHeight: '68vh',
          }}
        >
          {loading && (
            <div style={{ textAlign: 'center', color: '#475569' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  border: '3px solid #cbd5e1',
                  borderTopColor: '#0284c7',
                  borderRadius: '50%',
                  animation: 'vitlojas-doc-spin 0.9s linear infinite',
                  margin: '0 auto 0.85rem',
                }}
              />
              <style>{`@keyframes vitlojas-doc-spin { to { transform: rotate(360deg); } }`}</style>
              <div style={{ fontWeight: 800, color: '#0f172a' }}>Loading secure document preview...</div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '4px' }}>Verifying authenticated access</div>
            </div>
          )}

          {!loading && error && (
            <div
              style={{
                backgroundColor: '#ffffff',
                border: '1.5px solid #fecaca',
                borderRadius: '14px',
                padding: '1.75rem',
                maxWidth: '460px',
                textAlign: 'center',
                boxShadow: '0 6px 20px rgba(15, 23, 42, 0.08)',
              }}
            >
              <AlertTriangle size={34} color="#dc2626" style={{ margin: '0 auto 0.75rem' }} />
              <h4 style={{ margin: '0 0 0.45rem', color: '#0f172a', fontWeight: 800 }}>Preview Unavailable</h4>
              <p style={{ margin: '0 0 1.15rem', color: '#475569', fontSize: '0.88rem', lineHeight: 1.5 }}>{error}</p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={fetchDocumentBlob}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <RefreshCw size={14} /> Retry Preview
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="btn btn-outline btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <Download size={14} /> Download File
                </button>
              </div>
            </div>
          )}

          {!loading && !error && blobUrl && isPdf && (
            <div style={{ width: '100%', height: '100%', minHeight: '72vh', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <iframe
                src={`${blobUrl}#toolbar=1&navpanes=0`}
                title={originalName}
                style={{
                  width: '100%',
                  flex: 1,
                  minHeight: '70vh',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  backgroundColor: '#ffffff',
                }}
              />
            </div>
          )}

          {!loading && !error && blobUrl && !isPdf && (
            <img
              src={blobUrl}
              alt={originalName}
              style={{
                maxWidth: '94%',
                maxHeight: '76vh',
                objectFit: 'contain',
                backgroundColor: '#ffffff',
                padding: '6px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transition: 'transform 0.2s ease',
                boxShadow: '0 10px 28px rgba(15, 23, 42, 0.14)',
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
