import { DocumentStatus, DocumentType, MediaAccessAction, PrismaClient, ReportStatus } from '@prisma/client';
import { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { mediaConfig, MediaStorageMode } from '../config';
import { MediaAuthRequest } from '../middlewares/contextAuth';
import { S3StorageService } from '../services/s3StorageService';
import { sanitizeFilename, validateBufferMagicBytes } from '../utils/fileSecurity';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUBLIC_PHOTO_TYPES = new Set<DocumentType>([
  DocumentType.PROFILE_PHOTO,
  DocumentType.SELFIE,
  DocumentType.TEAM_PHOTO,
]);
const POSTGRES_BUCKET_MARKER = 'postgres-db';

function toPrismaBytes(buf: Buffer): Uint8Array<ArrayBuffer> {
  return new Uint8Array(buf);
}

const DOCUMENT_META_SELECT = {
  id: true,
  legacyMongoId: true,
  userId: true,
  documentType: true,
  originalName: true,
  mimeType: true,
  fileSize: true,
  s3Bucket: true,
  s3Key: true,
  sha256Checksum: true,
  legacyFilePath: true,
  status: true,
  rejectionReason: true,
  uploadedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const REPORT_META_SELECT = {
  id: true,
  legacyMongoId: true,
  bookingId: true,
  customerId: true,
  labId: true,
  labOwnerUserId: true,
  serviceId: true,
  testName: true,
  fileName: true,
  s3Bucket: true,
  s3Key: true,
  sha256Checksum: true,
  legacyFilePath: true,
  fileType: true,
  fileSize: true,
  uploadedByUserId: true,
  version: true,
  status: true,
  notes: true,
  previousReportId: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class MediaController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly s3: S3StorageService,
    private readonly storageMode: MediaStorageMode = mediaConfig.storageMode
  ) {}

  private resolveOriginBase(req: MediaAuthRequest): string {
    const fHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const fProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    if (fHost) return `${fProto}://${fHost}`;
    return mediaConfig.publicBaseUrl || '';
  }

  private issueShortLivedViewToken(req: MediaAuthRequest, expiresInSeconds: number): string {
    const authHeader = req.headers.authorization;
    const rawQueryToken = typeof req.query?.token === 'string' ? req.query.token : null;
    const rawToken =
      (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null) || rawQueryToken;
    let tokenVersion = 0;
    if (rawToken) {
      const decoded = jwt.decode(rawToken) as { tokenVersion?: unknown } | null;
      if (decoded && typeof decoded.tokenVersion === 'number') {
        tokenVersion = decoded.tokenVersion;
      }
    }
    return jwt.sign(
      {
        id: req.user!.id,
        role: req.user!.role,
        email: req.user!.email || '',
        tokenVersion,
        scope: 'media_read',
      },
      mediaConfig.jwtSecret,
      { expiresIn: expiresInSeconds }
    );
  }

  private async logAudit(
    req: MediaAuthRequest,
    params: { resourceType: 'DOCUMENT' | 'REPORT'; resourceId: string; action: MediaAccessAction }
  ) {
    await this.prisma.mediaAccessAuditLog
      .create({
        data: {
          resourceType: params.resourceType,
          resourceId: params.resourceId,
          actorUserId: req.user?.id || null,
          actorRole: req.user?.role || null,
          action: params.action,
          ipAddress: req.ip || req.socket.remoteAddress || null,
          userAgent: String(req.headers['user-agent'] || '').slice(0, 250) || null,
        },
      })
      .catch((err) => {
        console.error('[MediaAudit] Failed writing audit log:', err?.message || err);
      });
  }

  private canAccessDocument(doc: { userId: string | null }, user?: { id: string; role: string }): boolean {
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    return Boolean(doc.userId && doc.userId === user.id);
  }

  private canAccessReport(
    report: { customerId: string; labOwnerUserId: string | null; uploadedByUserId: string },
    user?: { id: string; role: string }
  ): boolean {
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    return (
      report.customerId === user.id ||
      report.uploadedByUserId === user.id ||
      (report.labOwnerUserId !== null && report.labOwnerUserId === user.id)
    );
  }

  uploadDocument = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const file = req.file;
      const rawType = String(req.body?.documentType || '').trim().toUpperCase();

      if (!file) {
        return res.status(400).json({ success: false, message: 'No file uploaded or invalid format.' });
      }
      if (!Object.values(DocumentType).includes(rawType as DocumentType)) {
        return res.status(400).json({ success: false, message: 'Invalid or missing documentType.' });
      }
      if (file.size > mediaConfig.maxDocumentBytes) {
        return res.status(400).json({ success: false, message: 'File exceeds 10 MB document size limit.' });
      }

      const contentCheck = validateBufferMagicBytes(file.buffer, file.originalname);
      if (!contentCheck.isValid || !contentCheck.detectedMimeType || !contentCheck.sha256) {
        return res.status(400).json({ success: false, message: contentCheck.error || 'File magic-byte validation failed.' });
      }

      const docId = uuidv4();
      const safeName = sanitizeFilename(file.originalname);
      const ownerPrefix = req.user?.id ? `users/${req.user.id}` : 'pre-auth';
      const s3Key = `${ownerPrefix}/documents/${docId}-${safeName}`;
      const storeInPg = this.storageMode === 'postgres';

      if (!storeInPg) {
        await this.s3.uploadPrivateObject({
          bucket: mediaConfig.documentsBucket,
          key: s3Key,
          body: file.buffer,
          contentType: contentCheck.detectedMimeType,
          sha256: contentCheck.sha256,
          metadata: {
            documentType: rawType,
            ownerId: req.user?.id || 'pre-auth',
          },
        });
      }

      const doc = await this.prisma.document.create({
        data: {
          id: docId,
          userId: req.user?.id || null,
          documentType: rawType as DocumentType,
          originalName: safeName,
          mimeType: contentCheck.detectedMimeType,
          fileSize: file.size,
          s3Bucket: storeInPg ? POSTGRES_BUCKET_MARKER : mediaConfig.documentsBucket,
          s3Key,
          sha256Checksum: contentCheck.sha256,
          fileData: storeInPg ? toPrismaBytes(file.buffer) : null,
          status: 'UNDER_REVIEW',
        },
        select: DOCUMENT_META_SELECT,
      });

      await this.logAudit(req, { resourceType: 'DOCUMENT', resourceId: doc.id, action: 'UPLOAD' });

      return res.status(201).json({
        success: true,
        document: {
          id: doc.id,
          _id: doc.id,
          docId: doc.id,
          documentType: doc.documentType,
          originalName: doc.originalName,
          mimeType: doc.mimeType,
          fileSize: doc.fileSize,
          status: doc.status,
          sha256Checksum: doc.sha256Checksum,
          uploadedAt: doc.uploadedAt,
          ...(PUBLIC_PHOTO_TYPES.has(doc.documentType)
            ? { photoUrl: `/api/v1/documents/profile-photo/${doc.id}` }
            : {}),
          viewUrl: PUBLIC_PHOTO_TYPES.has(doc.documentType)
            ? `/api/v1/documents/profile-photo/${doc.id}`
            : `/api/v1/documents/view/${doc.id}`,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getDocumentSignedUrl = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { docId } = req.params;
      if (!UUID_REGEX.test(docId)) {
        return res.status(400).json({ success: false, message: 'Invalid document ID.' });
      }
      const doc = await this.prisma.document.findUnique({ where: { id: docId }, select: DOCUMENT_META_SELECT });
      if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

      if (!this.canAccessDocument(doc, req.user)) {
        await this.logAudit(req, { resourceType: 'DOCUMENT', resourceId: doc.id, action: 'ACCESS_DENIED' });
        return res.status(403).json({ success: false, message: 'Access denied to private document.' });
      }

      const inline = req.query.inline !== 'false';
      const rawTtl = req.query.ttl ? Number(req.query.ttl) : mediaConfig.signedUrlTtlSeconds;
      const clampedTtl = Math.min(900, Math.max(30, Number.isFinite(rawTtl) ? rawTtl : mediaConfig.signedUrlTtlSeconds));
      let signedUrl: string;
      let expiresInSeconds: number;

      if (this.storageMode === 'postgres') {
        const viewToken = this.issueShortLivedViewToken(req, clampedTtl);
        const dlFlag = inline ? '' : '&download=true';
        signedUrl = `${this.resolveOriginBase(req)}/api/v1/documents/view/${doc.id}?token=${encodeURIComponent(viewToken)}${dlFlag}`;
        expiresInSeconds = clampedTtl;
      } else {
        const presigned = await this.s3.createPresignedDownloadUrl({
          bucket: doc.s3Bucket,
          key: doc.s3Key,
          fileName: doc.originalName,
          contentType: doc.mimeType,
          inline,
          expiresInSeconds: clampedTtl,
        });
        signedUrl = presigned.signedUrl;
        expiresInSeconds = presigned.expiresInSeconds;
      }

      await this.logAudit(req, { resourceType: 'DOCUMENT', resourceId: doc.id, action: 'SIGNED_URL_ISSUED' });

      return res.json({
        success: true,
        documentId: doc.id,
        signedUrl,
        expiresInSeconds,
      });
    } catch (err) {
      return next(err);
    }
  };

  viewDocumentStream = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { docId } = req.params;
      if (!UUID_REGEX.test(docId)) {
        return res.status(400).json({ success: false, message: 'Invalid document ID.' });
      }
      const doc = await this.prisma.document.findUnique({ where: { id: docId } });
      if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

      if (!this.canAccessDocument(doc, req.user)) {
        await this.logAudit(req, { resourceType: 'DOCUMENT', resourceId: doc.id, action: 'ACCESS_DENIED' });
        return res.status(403).json({ success: false, message: 'Access denied: Insufficient permissions to view this document.' });
      }

      const isDownload = req.query.download === 'true';
      if (doc.fileData) {
        const binary = Buffer.from(doc.fileData);
        await this.logAudit(req, {
          resourceType: 'DOCUMENT',
          resourceId: doc.id,
          action: isDownload ? 'DOWNLOAD' : 'VIEW_INLINE',
        });
        res.setHeader('Content-Type', doc.mimeType);
        res.setHeader(
          'Content-Disposition',
          `${isDownload ? 'attachment' : 'inline'}; filename="${encodeURIComponent(doc.originalName)}"`
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
        res.setHeader('Content-Length', String(binary.length));
        return res.end(binary);
      }

      if (this.storageMode === 'postgres') {
        return res.status(404).json({ success: false, message: 'Document file binary is not stored in PostgreSQL.' });
      }

      const { stream } = await this.s3.getObjectStream(doc.s3Bucket, doc.s3Key);
      await this.logAudit(req, {
        resourceType: 'DOCUMENT',
        resourceId: doc.id,
        action: isDownload ? 'DOWNLOAD' : 'VIEW_INLINE',
      });

      res.setHeader('Content-Type', doc.mimeType);
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${encodeURIComponent(doc.originalName)}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
      return stream.pipe(res);
    } catch (err) {
      return next(err);
    }
  };

  viewPublicProfilePhoto = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { docId } = req.params;
      if (!UUID_REGEX.test(docId)) {
        return res.status(400).json({ success: false, message: 'Invalid photo ID.' });
      }
      const doc = await this.prisma.document.findUnique({ where: { id: docId } });
      if (!doc) return res.status(404).json({ success: false, message: 'Photo not found.' });

      if (!PUBLIC_PHOTO_TYPES.has(doc.documentType)) {
        await this.logAudit(req, { resourceType: 'DOCUMENT', resourceId: doc.id, action: 'ACCESS_DENIED' });
        return res.status(403).json({
          success: false,
          message: 'Private KYC documents cannot be accessed via public profile photo route.',
        });
      }

      if (doc.fileData) {
        const binary = Buffer.from(doc.fileData);
        res.setHeader('Content-Type', doc.mimeType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.setHeader('Content-Length', String(binary.length));
        return res.end(binary);
      }

      if (this.storageMode === 'postgres') {
        return res.status(404).json({ success: false, message: 'Photo binary not found in PostgreSQL.' });
      }

      const { stream } = await this.s3.getObjectStream(doc.s3Bucket, doc.s3Key);
      res.setHeader('Content-Type', doc.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return stream.pipe(res);
    } catch (err) {
      return next(err);
    }
  };

  uploadDiagnosticReport = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const file = req.file;
      const { bookingId, customerId, labId, testName, notes } = req.body || {};

      if (!file) return res.status(400).json({ success: false, message: 'Report file is required.' });
      if (!UUID_REGEX.test(String(bookingId || '')) || !UUID_REGEX.test(String(customerId || ''))) {
        return res.status(400).json({ success: false, message: 'Valid UUID bookingId and customerId are required.' });
      }
      const effectiveLabId = UUID_REGEX.test(String(labId || '')) ? String(labId) : req.user!.id;
      const resolvedTestName = String(testName || req.body?.title || '').trim();
      if (!resolvedTestName) {
        return res.status(400).json({ success: false, message: 'testName is required.' });
      }
      if (file.size > mediaConfig.maxReportBytes) {
        return res.status(400).json({ success: false, message: 'Report exceeds 15 MB size limit.' });
      }

      const contentCheck = validateBufferMagicBytes(file.buffer, file.originalname);
      if (!contentCheck.isValid || !contentCheck.detectedMimeType || !contentCheck.sha256) {
        return res.status(400).json({ success: false, message: contentCheck.error || 'Report magic-byte validation failed.' });
      }

      const reportId = uuidv4();
      const safeName = sanitizeFilename(file.originalname);
      const s3Key = `reports/${bookingId}/${reportId}-${safeName}`;
      const storeInPg = this.storageMode === 'postgres';

      if (!storeInPg) {
        await this.s3.uploadPrivateObject({
          bucket: mediaConfig.reportsBucket,
          key: s3Key,
          body: file.buffer,
          contentType: contentCheck.detectedMimeType,
          sha256: contentCheck.sha256,
          metadata: {
            bookingId: String(bookingId),
            customerId: String(customerId),
          },
        });
      }

      const report = await this.prisma.diagnosticReport.create({
        data: {
          id: reportId,
          bookingId: String(bookingId),
          customerId: String(customerId),
          labId: effectiveLabId,
          labOwnerUserId: req.user!.id,
          testName: resolvedTestName,
          fileName: safeName,
          s3Bucket: storeInPg ? POSTGRES_BUCKET_MARKER : mediaConfig.reportsBucket,
          s3Key,
          sha256Checksum: contentCheck.sha256,
          fileData: storeInPg ? toPrismaBytes(file.buffer) : null,
          fileType: contentCheck.detectedMimeType,
          fileSize: file.size,
          uploadedByUserId: req.user!.id,
          notes: notes ? String(notes).slice(0, 500) : null,
        },
        select: REPORT_META_SELECT,
      });

      await this.logAudit(req, { resourceType: 'REPORT', resourceId: report.id, action: 'UPLOAD' });

      return res.status(201).json({ success: true, report });
    } catch (err) {
      return next(err);
    }
  };

  getReportSignedUrl = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid report ID.' });

      const report = await this.prisma.diagnosticReport.findUnique({ where: { id }, select: REPORT_META_SELECT });
      if (!report) return res.status(404).json({ success: false, message: 'Report not found.' });

      if (!this.canAccessReport(report, req.user)) {
        await this.logAudit(req, { resourceType: 'REPORT', resourceId: report.id, action: 'ACCESS_DENIED' });
        return res.status(403).json({ success: false, message: 'Access denied to this diagnostic report.' });
      }

      const inline = req.query.inline === 'true';
      let signedUrl: string;
      let expiresInSeconds: number;

      if (this.storageMode === 'postgres') {
        expiresInSeconds = mediaConfig.signedUrlTtlSeconds;
        const viewToken = this.issueShortLivedViewToken(req, expiresInSeconds);
        signedUrl = `${this.resolveOriginBase(req)}/api/v1/reports/${report.id}/download?inline=${inline}&token=${encodeURIComponent(viewToken)}`;
      } else {
        const presigned = await this.s3.createPresignedDownloadUrl({
          bucket: report.s3Bucket,
          key: report.s3Key,
          fileName: report.fileName,
          contentType: report.fileType,
          inline,
        });
        signedUrl = presigned.signedUrl;
        expiresInSeconds = presigned.expiresInSeconds;
      }

      await this.logAudit(req, { resourceType: 'REPORT', resourceId: report.id, action: 'SIGNED_URL_ISSUED' });
      return res.json({ success: true, reportId: report.id, signedUrl, expiresInSeconds });
    } catch (err) {
      return next(err);
    }
  };

  private streamReportById = async (req: MediaAuthRequest, res: Response, next: NextFunction, inline: boolean) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid report ID.' });

      const report = await this.prisma.diagnosticReport.findUnique({ where: { id } });
      if (!report) return res.status(404).json({ success: false, message: 'Report not found.' });

      if (!this.canAccessReport(report, req.user)) {
        await this.logAudit(req, { resourceType: 'REPORT', resourceId: report.id, action: 'ACCESS_DENIED' });
        return res.status(403).json({ success: false, message: 'Access denied to this diagnostic report.' });
      }

      const disposition = inline ? 'inline' : 'attachment';
      if (report.fileData) {
        const binary = Buffer.from(report.fileData);
        await this.logAudit(req, {
          resourceType: 'REPORT',
          resourceId: report.id,
          action: inline ? 'VIEW_INLINE' : 'DOWNLOAD',
        });
        res.setHeader('Content-Type', report.fileType || 'application/pdf');
        res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(report.fileName)}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Content-Length', String(binary.length));
        return res.end(binary);
      }

      if (this.storageMode === 'postgres') {
        return res.status(404).json({ success: false, message: 'Report file binary is not stored in PostgreSQL.' });
      }

      const { stream, contentLength } = await this.s3.getObjectStream(report.s3Bucket, report.s3Key);
      await this.logAudit(req, {
        resourceType: 'REPORT',
        resourceId: report.id,
        action: inline ? 'VIEW_INLINE' : 'DOWNLOAD',
      });

      res.setHeader('Content-Type', report.fileType || 'application/pdf');
      res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(report.fileName)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      if (contentLength) res.setHeader('Content-Length', String(contentLength));
      return stream.pipe(res);
    } catch (err) {
      return next(err);
    }
  };

  downloadReport = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    return this.streamReportById(req, res, next, req.query.inline === 'true');
  };

  previewReport = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    return this.streamReportById(req, res, next, true);
  };

  getMyReports = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const role = req.user!.role.toUpperCase();
      const where =
        role === 'ADMIN'
          ? { status: ReportStatus.ACTIVE }
          : { customerId: req.user!.id, status: ReportStatus.ACTIVE };

      const reports = await this.prisma.diagnosticReport.findMany({
        where,
        select: REPORT_META_SELECT,
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      return res.json({
        success: true,
        count: reports.length,
        reports: reports.map((r) => ({
          ...r,
          _id: r.id,
          downloadUrl: `/api/v1/reports/${r.id}/signed-url`,
        })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getBookingReports = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { bookingId } = req.params;
      if (!UUID_REGEX.test(bookingId)) {
        return res.status(400).json({ success: false, message: 'Invalid bookingId UUID.' });
      }

      const reports = await this.prisma.diagnosticReport.findMany({
        where: { bookingId, status: ReportStatus.ACTIVE },
        select: REPORT_META_SELECT,
        orderBy: { createdAt: 'desc' },
      });

      if (reports.length > 0 && !reports.some((r) => this.canAccessReport(r, req.user))) {
        await this.logAudit(req, { resourceType: 'REPORT', resourceId: reports[0].id, action: 'ACCESS_DENIED' });
        return res.status(403).json({ success: false, message: 'Access denied to reports for this booking.' });
      }

      const visible = reports.filter((r) => this.canAccessReport(r, req.user));
      return res.json({
        success: true,
        count: visible.length,
        reports: visible.map((r) => ({
          ...r,
          _id: r.id,
          downloadUrl: `/api/v1/reports/${r.id}/signed-url`,
        })),
      });
    } catch (err) {
      return next(err);
    }
  };

  replaceReport = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const file = req.file;
      const { id } = req.params;
      const { reason, notes } = req.body || {};

      if (!UUID_REGEX.test(id)) {
        return res.status(400).json({ success: false, message: 'Invalid report ID.' });
      }
      if (!file) {
        return res.status(400).json({ success: false, message: 'Replacement report file is required.' });
      }
      if (!reason || !String(reason).trim()) {
        return res.status(400).json({ success: false, message: 'Replacement reason is mandatory for audit compliance.' });
      }
      if (file.size > mediaConfig.maxReportBytes) {
        return res.status(400).json({ success: false, message: 'Report exceeds 15 MB size limit.' });
      }

      const contentCheck = validateBufferMagicBytes(file.buffer, file.originalname);
      if (!contentCheck.isValid || !contentCheck.detectedMimeType || !contentCheck.sha256) {
        return res.status(400).json({ success: false, message: contentCheck.error || 'Report magic-byte validation failed.' });
      }

      const oldReport = await this.prisma.diagnosticReport.findUnique({ where: { id }, select: REPORT_META_SELECT });
      if (!oldReport) {
        return res.status(404).json({ success: false, message: 'Original report not found.' });
      }

      const role = req.user!.role.toUpperCase();
      const ownsCentre = oldReport.labOwnerUserId === req.user!.id || oldReport.uploadedByUserId === req.user!.id || oldReport.labId === req.user!.id;
      if (role !== 'ADMIN' && !ownsCentre) {
        await this.logAudit(req, { resourceType: 'REPORT', resourceId: oldReport.id, action: 'ACCESS_DENIED' });
        return res.status(403).json({ success: false, message: 'Unauthorized: You can only replace reports from your centre.' });
      }

      const newReportId = uuidv4();
      const safeName = sanitizeFilename(file.originalname);
      const s3Key = `reports/${oldReport.bookingId}/${newReportId}-${safeName}`;
      const storeInPg = this.storageMode === 'postgres';

      if (!storeInPg) {
        await this.s3.uploadPrivateObject({
          bucket: mediaConfig.reportsBucket,
          key: s3Key,
          body: file.buffer,
          contentType: contentCheck.detectedMimeType,
          sha256: contentCheck.sha256,
          metadata: {
            bookingId: oldReport.bookingId,
            customerId: oldReport.customerId,
            replacedFrom: oldReport.id,
          },
        });
      }

      const cleanReason = String(reason).trim().slice(0, 500);
      const newReport = await this.prisma.$transaction(async (tx) => {
        await tx.diagnosticReport.update({
          where: { id: oldReport.id },
          data: { status: ReportStatus.SUPERSEDED },
        });

        await tx.reportCorrectionHistory.create({
          data: {
            reportId: oldReport.id,
            supersededById: req.user!.id,
            reason: cleanReason,
            previousS3Key: oldReport.s3Key,
            previousFileName: oldReport.fileName,
          },
        });

        return tx.diagnosticReport.create({
          data: {
            id: newReportId,
            bookingId: oldReport.bookingId,
            customerId: oldReport.customerId,
            labId: oldReport.labId,
            labOwnerUserId: oldReport.labOwnerUserId || req.user!.id,
            serviceId: oldReport.serviceId,
            testName: oldReport.testName,
            fileName: safeName,
            s3Bucket: storeInPg ? POSTGRES_BUCKET_MARKER : mediaConfig.reportsBucket,
            s3Key,
            sha256Checksum: contentCheck.sha256!,
            fileData: storeInPg ? toPrismaBytes(file.buffer) : null,
            fileType: contentCheck.detectedMimeType!,
            fileSize: file.size,
            uploadedByUserId: req.user!.id,
            version: oldReport.version + 1,
            status: ReportStatus.ACTIVE,
            notes: notes ? String(notes).slice(0, 500) : `Replaced v${oldReport.version}: ${cleanReason}`,
            previousReportId: oldReport.id,
          },
          select: REPORT_META_SELECT,
        });
      });

      await this.logAudit(req, { resourceType: 'REPORT', resourceId: newReport.id, action: 'UPLOAD' });

      return res.json({
        success: true,
        message: `Report replaced successfully (v${newReport.version}). Previous report marked SUPERSEDED.`,
        report: { ...newReport, _id: newReport.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  adminVerifyDocument = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { docId } = req.params;
      if (!UUID_REGEX.test(docId)) {
        return res.status(400).json({ success: false, message: 'Invalid document ID.' });
      }
      const statusRaw = String(req.body?.status || '').trim().toUpperCase();
      const rejectionReason = req.body?.rejectionReason ? String(req.body.rejectionReason).trim() : '';

      if (!['VERIFIED', 'REJECTED', 'UNDER_REVIEW'].includes(statusRaw)) {
        return res.status(400).json({ success: false, message: 'Invalid status. Choose VERIFIED, REJECTED, or UNDER_REVIEW.' });
      }
      if (statusRaw === 'REJECTED' && !rejectionReason) {
        return res.status(400).json({ success: false, message: 'Rejection reason is mandatory when rejecting a document.' });
      }

      const existing = await this.prisma.document.findUnique({ where: { id: docId }, select: { id: true } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Document not found.' });
      }

      const updated = await this.prisma.document.update({
        where: { id: docId },
        data: {
          status: statusRaw as DocumentStatus,
          rejectionReason: statusRaw === 'REJECTED' ? rejectionReason : null,
        },
        select: DOCUMENT_META_SELECT,
      });

      await this.logAudit(req, { resourceType: 'DOCUMENT', resourceId: updated.id, action: 'VIEW_INLINE' });

      return res.json({
        success: true,
        message: `Document status updated to ${statusRaw} successfully`,
        document: { ...updated, _id: updated.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  claimDocumentsInternal = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      const rawIds = Array.isArray(req.body?.docIds) ? req.body.docIds : [];
      const docIds = rawIds.map((id: unknown) => String(id || '').trim()).filter((id: string) => UUID_REGEX.test(id));
      if (!UUID_REGEX.test(userId) || docIds.length === 0) {
        return res.json({ success: true, claimedCount: 0 });
      }
      const updated = await this.prisma.document.updateMany({
        where: {
          id: { in: docIds },
          userId: null,
        },
        data: { userId },
      });
      return res.json({ success: true, claimedCount: updated.count });
    } catch (err) {
      return next(err);
    }
  };

  getDocumentsMetaInternal = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = typeof req.body?.userId === 'string' && UUID_REGEX.test(req.body.userId) ? req.body.userId : null;
      const rawIds = Array.isArray(req.body?.docIds) ? req.body.docIds : [];
      const docIds = rawIds.map((id: unknown) => String(id || '').trim()).filter((id: string) => UUID_REGEX.test(id));

      if (!userId && docIds.length === 0) {
        return res.json({ success: true, documents: [] });
      }

      const orFilters: Array<Record<string, unknown>> = [];
      if (userId) orFilters.push({ userId });
      if (docIds.length > 0) orFilters.push({ id: { in: docIds } });

      const docs = await this.prisma.document.findMany({
        where: { OR: orFilters as any },
        select: DOCUMENT_META_SELECT,
        orderBy: { uploadedAt: 'desc' },
      });

      return res.json({
        success: true,
        documents: docs.map((d) => ({
          ...d,
          _id: d.id,
          docId: d.id,
        })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getAuditLogs = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { resourceId } = req.params;
      if (!UUID_REGEX.test(resourceId)) {
        return res.status(400).json({ success: false, message: 'Invalid resourceId.' });
      }
      const logs = await this.prisma.mediaAccessAuditLog.findMany({
        where: { resourceId },
        orderBy: { createdAt: 'desc' },
      });
      return res.json({ success: true, logs });
    } catch (err) {
      return next(err);
    }
  };
}
