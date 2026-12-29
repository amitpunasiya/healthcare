import React, { useEffect, useRef, useState } from 'react';
import api from '../api/client';
import { Badge, Button, useToast } from './ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { Upload, FileText, CheckCircle, AlertCircle, X, Eye } from 'lucide-react';

interface FileUploadProps {
  label: string;
  documentType: string;
  required?: boolean;
  currentDocId?: string | null;
  currentDocStatus?: 'NOT_UPLOADED' | 'UPLOADED' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED';
  rejectionReason?: string | null;
  onUploadSuccess: (docId: string, originalName: string) => void;
  onRemove?: () => void;
  acceptedFormatsText?: string;
  imageOnly?: boolean;
}

export const FileUploadComponent: React.FC<FileUploadProps> = ({
  label,
  documentType,
  required = false,
  currentDocId,
  currentDocStatus,
  rejectionReason,
  onUploadSuccess,
  onRemove,
  acceptedFormatsText,
  imageOnly = false,
}) => {
  const isImageOnly =
    imageOnly || ['PROFILE_PHOTO', 'SELFIE', 'OWNER_PHOTO'].includes(documentType.toUpperCase());
  const resolvedFormatsText =
    acceptedFormatsText ||
    (isImageOnly
      ? 'Supported formats: JPG, JPEG, PNG, WEBP (Max 10MB)'
      : 'Supported formats: PDF, JPG, JPEG, PNG (Max 10MB)');
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string>('');
  const [uploadedDocId, setUploadedDocId] = useState<string | null>(currentDocId || null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const localPreviewRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (currentDocId && currentDocId !== uploadedDocId) {
      setUploadedDocId(currentDocId);
    }
  }, [currentDocId, uploadedDocId]);

  useEffect(() => {
    return () => {
      if (localPreviewRef.current) {
        URL.revokeObjectURL(localPreviewRef.current);
      }
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      const msg = `${label}: File size exceeds maximum allowed limit of 10 MB.`;
      setError(msg);
      toast.error(msg);
      e.target.value = '';
      return;
    }

    const allowedMimeTypes = isImageOnly
      ? ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
      : ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const lowerName = (file.name || '').toLowerCase();
    const hasAllowedExt = isImageOnly
      ? /\.(jpe?g|png|webp)$/i.test(lowerName)
      : /\.(pdf|jpe?g|png|webp)$/i.test(lowerName);
    const declaredMime = String(file.type || '').trim().toLowerCase();
    if (
      !hasAllowedExt ||
      (declaredMime && declaredMime !== 'application/octet-stream' && !allowedMimeTypes.includes(declaredMime))
    ) {
      const msg = isImageOnly
        ? `${label}: Please upload a valid photo (JPG, JPEG, PNG, or WEBP).`
        : `${label}: Invalid file format. Please upload PDF, JPG, JPEG, PNG, or WEBP.`;
      setError(msg);
      toast.error(msg);
      e.target.value = '';
      return;
    }

    setError('');
    setUploading(true);
    setProgress(20);

    const formData = new FormData();
    formData.append('document', file);
    formData.append('documentType', documentType);

    try {
      setProgress(60);
      const res = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const doc = res.data?.document;
      const resolvedId = doc?.docId || doc?.id || doc?._id;
      if (res.data?.success && resolvedId) {
        if (localPreviewRef.current) URL.revokeObjectURL(localPreviewRef.current);
        const objUrl = URL.createObjectURL(file);
        localPreviewRef.current = objUrl;
        setLocalPreviewUrl(objUrl);
        setProgress(100);
        setUploadedDocId(resolvedId);
        setUploadedFileName(doc.originalName || file.name);
        onUploadSuccess(resolvedId, doc.originalName || file.name);
        toast.success(`${label} uploaded.`);
      } else {
        const msg = res.data?.message || `${label}: Upload completed without a valid document ID. Please try again.`;
        setError(msg);
        toast.error(msg);
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || `${label}: Document upload failed. Please try again.`;
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handlePreview = async () => {
    if (localPreviewUrl) {
      window.open(localPreviewUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const effectiveId = uploadedDocId || currentDocId;
    if (!effectiveId) return;
    try {
      const res = await api.get(`/documents/view/${effectiveId}`, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err: any) {
      const msg =
        err?.response?.status === 401
          ? 'Preview of previously uploaded files requires signing in first. Your file is already attached.'
          : err?.response?.data?.message || 'Unable to preview document.';
      toast.error(msg);
    }
  };

  const handleRemove = () => {
    if (localPreviewRef.current) {
      URL.revokeObjectURL(localPreviewRef.current);
      localPreviewRef.current = null;
    }
    setLocalPreviewUrl(null);
    setUploadedDocId(null);
    setUploadedFileName('');
    setError('');
    if (onRemove) onRemove();
  };

  const isRejected = currentDocStatus === 'REJECTED';
  const isVerified = currentDocStatus === 'VERIFIED';
  const effectiveDocId = uploadedDocId || currentDocId;

  return (
    <div style={{ marginBottom: spacing[4] }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: spacing[2],
          marginBottom: spacing[2],
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: fontSize.sm, fontWeight: 600, color: colors.text }}>
          {label}{' '}
          {required ? (
            <span style={{ color: colors.dangerText }} aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
        {effectiveDocId ? (
          <Badge variant={isVerified ? 'success' : isRejected ? 'danger' : 'info'}>
            {isVerified ? 'Verified' : isRejected ? 'Rejected' : 'Uploaded'}
          </Badge>
        ) : null}
      </div>

      {isRejected ? (
        <div
          role="alert"
          style={{
            backgroundColor: colors.dangerBg,
            border: `1px solid ${colors.dangerBorder}`,
            color: colors.dangerText,
            borderRadius: radius.sm,
            padding: `${spacing[3]} ${spacing[4]}`,
            marginBottom: spacing[3],
            fontSize: fontSize.xs,
          }}
        >
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: spacing[1] }}>
            <AlertCircle size={15} strokeWidth={2} aria-hidden="true" />
            <span>Document rejected by admin</span>
          </div>
          <div style={{ marginTop: spacing[1] }}>
            Reason: &ldquo;{rejectionReason || 'Please upload a clearer copy'}&rdquo;
          </div>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          style={{
            backgroundColor: colors.dangerBg,
            border: `1px solid ${colors.dangerBorder}`,
            color: colors.dangerText,
            padding: `${spacing[2]} ${spacing[3]}`,
            borderRadius: radius.sm,
            fontSize: fontSize.xs,
            fontWeight: 600,
            marginBottom: spacing[2],
            display: 'flex',
            alignItems: 'center',
            gap: spacing[1],
          }}
        >
          <AlertCircle size={14} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      ) : null}

      {effectiveDocId ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: spacing[3],
            padding: spacing[3],
            backgroundColor: isRejected ? colors.dangerBg : colors.surfaceSubtle,
            border: `1px solid ${isRejected ? colors.dangerBorder : colors.borderStrong}`,
            borderRadius: radius.md,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], minWidth: 0 }}>
            <FileText size={20} strokeWidth={2} color={isVerified ? colors.success : colors.primary} aria-hidden="true" />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: fontSize.sm,
                  color: colors.text,
                  whiteSpace: 'nowrap',
                  textOverflow: 'ellipsis',
                  overflow: 'hidden',
                  maxWidth: '220px',
                }}
              >
                {uploadedFileName || `${documentType} Attached`}
              </div>
              <span
                style={{
                  fontSize: fontSize.xs,
                  color: colors.successText,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: spacing[1],
                }}
              >
                <CheckCircle size={12} strokeWidth={2} aria-hidden="true" />
                Document securely attached
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: spacing[2], alignItems: 'center' }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Eye size={14} strokeWidth={2} />}
              onClick={() => void handlePreview()}
            >
              Preview
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              leftIcon={<X size={14} strokeWidth={2} />}
              onClick={handleRemove}
            >
              Replace
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept={isImageOnly ? '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp' : '.pdf,.jpg,.jpeg,.png,.webp'}
            onChange={handleFileChange}
            disabled={uploading}
            style={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' }}
            tabIndex={-1}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing[1],
              minHeight: '96px',
              padding: spacing[4],
              backgroundColor: colors.surfaceSubtle,
              border: `2px dashed ${colors.borderStrong}`,
              borderRadius: radius.md,
              cursor: uploading ? 'wait' : 'pointer',
              textAlign: 'center',
            }}
          >
            {uploading ? (
              <>
                <span className="ui-spinner" aria-hidden="true" style={{ width: '22px', height: '22px', color: colors.primary }} />
                <span style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.primary }}>
                  Uploading document... {progress}%
                </span>
              </>
            ) : (
              <>
                <Upload size={22} strokeWidth={2} color={colors.primary} aria-hidden="true" />
                <span style={{ fontSize: fontSize.sm, fontWeight: 700, color: colors.text }}>
                  Upload {label}
                </span>
                <span style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                  {resolvedFormatsText}
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
