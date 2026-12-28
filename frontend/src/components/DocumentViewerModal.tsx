import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import api, { getApiBaseUrl } from '../api/client';
import { Button, EmptyState, useToast } from './ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  ExternalLink,
  FileText,
} from 'lucide-react';

export interface DocumentViewerModalProps {
  docId: string;
  docType: string;
  originalName?: string;
  mimeTypeHint?: string | null;
  endpointPath?: string;
  downloadEndpointPath?: string;
  onClose: () => void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  docId,
  docType,
  originalName = 'Document',
  mimeTypeHint,
  endpointPath,
  downloadEndpointPath,
  onClose,
}) => {
  const toast = useToast();
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);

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

  const resolvedViewPath = endpointPath || `/documents/view/${docId}`;
  const resolvedDownloadPath = downloadEndpointPath || `${resolvedViewPath}?download=true`;

  const fetchDocumentBlob = useCallback(async () => {
    setLoading(true);
    setError(null);
    revokeCurrentBlob();
    setBlobUrl(null);
    try {
      const response = await api.get(resolvedViewPath, {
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
        message = 'Your session has expired. Please sign in again to view private documents.';
      } else if (err?.response?.status === 403) {
        message = 'Access denied: Private documents are only accessible to the authorized owner or Vitlojas Admin.';
      } else if (err?.response?.status === 404) {
        message = 'Document file was not found on the server. Please upload a fresh copy.';
      } else if (err?.message) {
        message = err.message;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [resolvedViewPath, originalName, mimeTypeHint]);

  useEffect(() => {
    void fetchDocumentBlob();
    return () => {
      revokeCurrentBlob();
    };
  }, [fetchDocumentBlob]);

  useEffect(() => {
    previousActiveRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
      previousActiveRef.current?.focus?.();
    };
  }, [onClose]);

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
      const res = await api.get(resolvedDownloadPath, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = originalName || `vitlojas_document_${docId}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      toast.error('Failed to download document. Please retry.');
    }
  };

  const handleOpenInNewTab = () => {
    if (blobUrl) {
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const token = localStorage.getItem('token') || '';
    const baseTarget = resolvedViewPath.startsWith('/reports/')
      ? `/reports/${docId}/download?inline=true`
      : `/documents/view/${docId}`;
    const separator = baseTarget.includes('?') ? '&' : '?';
    const url = `${getApiBaseUrl()}${baseTarget}${separator}token=${encodeURIComponent(token)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const isPdf = mimeType.includes('pdf') || (originalName || '').toLowerCase().endsWith('.pdf');
  const isImage = mimeType.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(originalName || '');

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
        padding: spacing[3],
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          maxWidth: '1120px',
          maxHeight: '94vh',
          margin: 'auto',
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        {/* Header Toolbar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: `${spacing[3]} ${spacing[4]}`,
            backgroundColor: colors.brandDark,
            color: colors.textInverse,
            flexWrap: 'wrap',
            gap: spacing[2],
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], minWidth: 0 }}>
            <FileText size={20} strokeWidth={2} color="#38bdf8" aria-hidden="true" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <h2
                id={titleId}
                style={{
                  margin: 0,
                  fontSize: fontSize.base,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: colors.textInverse,
                }}
              >
                {docType}
              </h2>
              <div style={{ fontSize: fontSize.xs, color: '#cbd5e1' }}>
                {originalName} • {isPdf ? 'PDF Document' : isImage ? 'Image Preview' : mimeType || 'Secure File'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' }}>
            {!isPdf && isImage ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Zoom out"
                  title="Zoom out"
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                  disabled={zoom <= 0.5}
                  style={{ color: colors.textInverse, border: '1px solid rgba(255,255,255,0.25)' }}
                >
                  <ZoomOut size={16} strokeWidth={2} />
                </Button>
                <span style={{ fontSize: fontSize.xs, fontWeight: 700, minWidth: '42px', textAlign: 'center' }}>
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Zoom in"
                  title="Zoom in"
                  onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                  disabled={zoom >= 3}
                  style={{ color: colors.textInverse, border: '1px solid rgba(255,255,255,0.25)' }}
                >
                  <ZoomIn size={16} strokeWidth={2} />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Rotate clockwise"
                  title="Rotate 90 degrees"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  style={{ color: colors.textInverse, border: '1px solid rgba(255,255,255,0.25)' }}
                >
                  <RotateCw size={16} strokeWidth={2} />
                </Button>
              </>
            ) : null}

            <Button
              type="button"
              size="sm"
              variant="primary"
              leftIcon={<Download size={15} strokeWidth={2} />}
              onClick={() => void handleDownload()}
              disabled={loading || Boolean(error)}
            >
              Download
            </Button>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              leftIcon={<ExternalLink size={15} strokeWidth={2} />}
              onClick={handleOpenInNewTab}
              disabled={loading || Boolean(error)}
              style={{ color: colors.textInverse, border: '1px solid rgba(255,255,255,0.25)' }}
            >
              New Tab
            </Button>

            <Button
              ref={closeButtonRef}
              type="button"
              size="sm"
              variant="danger"
              leftIcon={<X size={15} strokeWidth={2} />}
              onClick={onClose}
            >
              Close
            </Button>
          </div>
        </div>

        {/* Neutral Document Canvas */}
        <div
          style={{
            flex: 1,
            backgroundColor: colors.surfaceSubtle,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'auto',
            padding: spacing[4],
            minHeight: '60vh',
          }}
        >
          {loading ? (
            <div role="status" style={{ textAlign: 'center', color: colors.textSecondary }}>
              <span
                className="ui-spinner"
                aria-hidden="true"
                style={{ width: '32px', height: '32px', borderWidth: '3px', color: colors.primary, marginBottom: spacing[3] }}
              />
              <div style={{ fontWeight: 700, color: colors.text }}>Loading secure document preview...</div>
              <div style={{ fontSize: fontSize.xs, color: colors.textMuted, marginTop: spacing[1] }}>
                Verifying authenticated access
              </div>
            </div>
          ) : null}

          {!loading && error ? (
            <div style={{ maxWidth: '460px', width: '100%' }}>
              <EmptyState
                variant="error"
                title="Preview Unavailable"
                description={error}
                actionLabel="Retry Preview"
                onAction={() => void fetchDocumentBlob()}
                secondaryActionLabel="Download File"
                onSecondaryAction={() => void handleDownload()}
              />
            </div>
          ) : null}

          {!loading && !error && blobUrl && isPdf ? (
            <iframe
              src={`${blobUrl}#toolbar=1&navpanes=0`}
              title={originalName}
              style={{
                width: '100%',
                height: '100%',
                minHeight: '70vh',
                border: `1px solid ${colors.borderStrong}`,
                borderRadius: radius.sm,
                backgroundColor: colors.surface,
              }}
            />
          ) : null}

          {!loading && !error && blobUrl && !isPdf ? (
            <img
              src={blobUrl}
              alt={originalName}
              style={{
                maxWidth: '94%',
                maxHeight: '76vh',
                objectFit: 'contain',
                backgroundColor: colors.surface,
                padding: spacing[1],
                borderRadius: radius.sm,
                border: `1px solid ${colors.borderStrong}`,
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transition: 'transform 0.2s ease',
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
