import React, { useState, useEffect, useId, useRef } from 'react';
import adminApi, { getAdminApiBaseUrl } from '../api/adminClient';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  XCircle,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import { Button, Input, useToast } from './ui';
import { tokens } from '../theme/tokens';

export interface DocumentViewerModalProps {
  docId: string;
  docType: string;
  originalName?: string;
  endpointPath?: string;
  onClose: () => void;
  onVerify?: (docId: string) => Promise<void> | void;
  onReject?: (docId: string, reason: string) => Promise<void> | void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  docId,
  docType,
  originalName = 'Document',
  endpointPath,
  onClose,
  onVerify,
  onReject,
}) => {
  const toast = useToast();
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const rejectInputRef = useRef<HTMLInputElement>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('');
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [rejectError, setRejectError] = useState<string>('');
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
      const targetPath = endpointPath || `/documents/view/${docId}`;
      const response = await adminApi.get(targetPath, {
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
        message = 'Access denied: You do not have permission to view this document.';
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

  useEffect(() => {
    previousActiveRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !actionLoading) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousActiveRef.current?.focus?.();
    };
  }, [onClose, actionLoading]);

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
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const token = localStorage.getItem('admin_token') || '';
    const baseUrl = getAdminApiBaseUrl();
    const targetPath = endpointPath || `/documents/view/${docId}`;
    const sep = targetPath.includes('?') ? '&' : '?';
    const url = `${baseUrl}${targetPath}${sep}token=${encodeURIComponent(token)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleConfirmVerify = async () => {
    if (!onVerify) return;
    setActionLoading(true);
    try {
      await onVerify(docId);
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to verify document.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!onReject) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectError('Enter a clear rejection reason before confirming.');
      window.setTimeout(() => rejectInputRef.current?.focus(), 0);
      return;
    }
    setRejectError('');
    setActionLoading(true);
    try {
      await onReject(docId, trimmed);
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to reject document.');
    } finally {
      setActionLoading(false);
    }
  };

  const isPdf = mimeType.includes('pdf') || originalName.toLowerCase().endsWith('.pdf');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        zIndex: 2000,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
          backgroundColor: tokens.colors.sidebarBg,
          color: tokens.colors.textInverse,
          borderBottom: '1px solid rgba(255, 255, 255, 0.14)',
          flexWrap: 'wrap',
          gap: tokens.spacing[3],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[3], minWidth: 0 }}>
          <FileText size={20} strokeWidth={2} color={tokens.colors.brandAccentOnDark} aria-hidden="true" />
          <div style={{ minWidth: 0 }}>
            <h2
              id={titleId}
              style={{
                margin: 0,
                fontSize: tokens.fontSize.base,
                fontWeight: 700,
                color: tokens.colors.textInverse,
              }}
            >
              {docType}: <span style={{ color: tokens.colors.sidebarText, fontWeight: 500 }}>{originalName}</span>
            </h2>
            <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.sidebarText }}>
              ID: {docId} &middot; {isPdf ? 'PDF Document' : 'Image File'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
          {!isPdf ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                leftIcon={<ZoomOut size={14} strokeWidth={2} />}
                aria-label="Zoom out"
              >
                Zoom Out
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleResetZoom}
                aria-label="Reset zoom"
              >
                {Math.round(zoom * 100)}%
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleZoomIn}
                disabled={zoom >= 3.0}
                leftIcon={<ZoomIn size={14} strokeWidth={2} />}
                aria-label="Zoom in"
              >
                Zoom In
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleRotate}
                leftIcon={<RotateCw size={14} strokeWidth={2} />}
              >
                Rotate
              </Button>
            </>
          ) : null}

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleDownload}
            disabled={!blobUrl}
            leftIcon={<Download size={14} strokeWidth={2} />}
          >
            Download
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleOpenInNewTab}
            leftIcon={<ExternalLink size={14} strokeWidth={2} />}
          >
            Open in New Tab
          </Button>

          <Button
            ref={closeButtonRef}
            type="button"
            variant="danger"
            size="sm"
            onClick={onClose}
            leftIcon={<X size={16} strokeWidth={2} />}
            aria-label="Close viewer"
          >
            Close
          </Button>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'auto',
          padding: tokens.spacing[4],
          backgroundColor: tokens.colors.surfaceSubtle,
          position: 'relative',
          minHeight: '60vh',
        }}
      >
        {loading ? (
          <div style={{ textAlign: 'center', color: tokens.colors.textMuted }} role="status">
            <div
              style={{
                width: '40px',
                height: '40px',
                border: `3px solid ${tokens.colors.border}`,
                borderTopColor: tokens.colors.primary,
                borderRadius: tokens.radius.full,
                animation: 'spin 0.9s linear infinite',
                margin: `0 auto ${tokens.spacing[3]}`,
              }}
            />
            <p style={{ fontWeight: 600, fontSize: tokens.fontSize.base, color: tokens.colors.text }}>
              Loading secure document preview...
            </p>
            <span style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textMuted }}>
              Verifying administrator access credentials
            </span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            style={{
              backgroundColor: tokens.colors.surface,
              border: `1px solid ${tokens.colors.dangerBorder}`,
              borderRadius: tokens.radius.md,
              padding: tokens.spacing[6],
              maxWidth: '480px',
              textAlign: 'center',
              color: tokens.colors.text,
            }}
          >
            <AlertTriangle size={36} strokeWidth={2} color={tokens.colors.danger} style={{ margin: `0 auto ${tokens.spacing[3]}` }} aria-hidden="true" />
            <h3 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, marginBottom: tokens.spacing[2] }}>
              Failed to Load Document
            </h3>
            <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary, marginBottom: tokens.spacing[4] }}>
              {error}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: tokens.spacing[3], flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={fetchDocumentBlob}
                leftIcon={<RefreshCw size={14} strokeWidth={2} />}
              >
                Retry
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleOpenInNewTab}
                leftIcon={<ExternalLink size={14} strokeWidth={2} />}
              >
                Try Direct Link
              </Button>
            </div>
          </div>
        ) : null}

        {!loading && !error && blobUrl ? (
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
                  border: `1px solid ${tokens.colors.border}`,
                  borderRadius: tokens.radius.sm,
                  backgroundColor: tokens.colors.surface,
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
                    borderRadius: tokens.radius.sm,
                    boxShadow: tokens.shadow.md,
                  }}
                />
              </div>
            )}
          </div>
        ) : null}
      </div>

      {onVerify || onReject ? (
        <div
          style={{
            padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
            backgroundColor: tokens.colors.surface,
            borderTop: `1px solid ${tokens.colors.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: tokens.spacing[3],
          }}
        >
          <div style={{ color: tokens.colors.textSecondary, fontSize: tokens.fontSize.sm }}>
            <span>Verification decision for: </span>
            <strong style={{ color: tokens.colors.text }}>{docType}</strong>
          </div>

          {!isRejecting ? (
            <div style={{ display: 'flex', gap: tokens.spacing[3], flexWrap: 'wrap' }}>
              {onReject ? (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setIsRejecting(true);
                    window.setTimeout(() => rejectInputRef.current?.focus(), 0);
                  }}
                  disabled={actionLoading}
                  leftIcon={<XCircle size={14} strokeWidth={2} />}
                >
                  Reject Document & Request Re-upload
                </Button>
              ) : null}
              {onVerify ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleConfirmVerify}
                  loading={actionLoading}
                  leftIcon={<CheckCircle2 size={14} strokeWidth={2} />}
                >
                  Approve & Mark VERIFIED
                </Button>
              ) : null}
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                gap: tokens.spacing[3],
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                width: '100%',
                maxWidth: '720px',
              }}
            >
              <div style={{ flex: 1, minWidth: '240px' }}>
                <Input
                  ref={rejectInputRef}
                  label="Rejection Reason"
                  required
                  value={rejectReason}
                  onChange={(e) => {
                    setRejectReason(e.target.value);
                    if (rejectError && e.target.value.trim()) setRejectError('');
                  }}
                  error={rejectError}
                  placeholder="e.g., Image is blurry or document has expired"
                />
              </div>
              <div style={{ display: 'flex', gap: tokens.spacing[2], paddingTop: '24px' }}>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={handleConfirmReject}
                  loading={actionLoading}
                >
                  Confirm Rejection
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={actionLoading}
                  onClick={() => {
                    setIsRejecting(false);
                    setRejectReason('');
                    setRejectError('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
