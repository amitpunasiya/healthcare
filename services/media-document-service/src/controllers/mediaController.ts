import { DocumentStatus, DocumentType, MediaAccessAction, PrismaClient, ReportStatus } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { mediaConfig, MediaStorageMode } from '../config';
import { MediaAuthRequest } from '../middlewares/contextAuth';
import { ReportBookingVerifier } from '../services/reportIntegrationService';
import { S3StorageService } from '../services/s3StorageService';
import { REPORT_ALLOWED_EXTENSIONS, sanitizeFilename, validateBufferMagicBytes } from '../utils/fileSecurity';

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
  reportTitle: true,
  patientCarePulseId: true,
  patientName: true,
  patientPhone: true,
  bookingNumber: true,
  labName: true,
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
  deliveryStatus: true,
  deliveredAt: true,
  viewedAt: true,
  notes: true,
  previousReportId: true,
  createdAt: true,
  updatedAt: true,
} as const;

function serializeReport(r: any) {
  const resolvedTitle = r.reportTitle || r.testName;
  return {
    ...r,
    _id: r.id,
    title: resolvedTitle,
    reportTitle: resolvedTitle,
    description: r.notes || null,
    originalFilename: r.fileName,
    mimeType: r.fileType,
    uploadedAt: r.createdAt,
    isViewed: Boolean(r.viewedAt),
    downloadUrl: `/api/v1/reports/${r.id}/signed-url`,
  };
}

export class MediaController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly s3: S3StorageService,
    private readonly storageMode: MediaStorageMode = mediaConfig.storageMode,
    private readonly reportVerifier?: ReportBookingVerifier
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
    report: { customerId: string; labId?: string; labOwnerUserId: string | null; uploadedByUserId: string },
    user?: { id: string; role: string }
  ): boolean {
    if (!user) return false;
    const role = user.role.toUpperCase();
    if (role === 'ADMIN') return true;
    return (
      report.customerId === user.id ||
      report.uploadedByUserId === user.id ||
      (report.labOwnerUserId !== null && report.labOwnerUserId === user.id) ||
      (role === 'LAB' && Boolean(report.labId && report.labId === user.id))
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
      const {
        bookingId,
        customerId,
        labId,
        serviceId,
        testName,
        reportTitle,
        title,
        notes,
        description,
        patientCarePulseId,
        patientName,
        patientPhone,
        bookingNumber,
        labName,
      } = req.body || {};

      if (!file) return res.status(400).json({ success: false, message: 'Report file is required.' });
      if (!UUID_REGEX.test(String(bookingId || '')) || !UUID_REGEX.test(String(customerId || ''))) {
        return res.status(400).json({ success: false, message: 'Valid UUID bookingId and customerId are required.' });
      }
      if (serviceId !== undefined && serviceId !== null && String(serviceId).trim() !== '' && !UUID_REGEX.test(String(serviceId).trim())) {
        return res.status(400).json({ success: false, message: 'Invalid serviceId UUID.' });
      }

      const resolvedTestName = String(testName || reportTitle || title || '').trim().slice(0, 200);
      const resolvedReportTitle = String(reportTitle || title || testName || '').trim().slice(0, 255);
      if (!resolvedTestName || !resolvedReportTitle) {
        return res.status(400).json({ success: false, message: 'Report title or testName is required.' });
      }
      if (file.size > mediaConfig.maxReportBytes) {
        return res.status(400).json({ success: false, message: 'Report exceeds 15 MB size limit.' });
      }

      const contentCheck = validateBufferMagicBytes(file.buffer, file.originalname, REPORT_ALLOWED_EXTENSIONS);
      if (!contentCheck.isValid || !contentCheck.detectedMimeType || !contentCheck.sha256) {
        return res.status(400).json({ success: false, message: contentCheck.error || 'Report magic-byte validation failed.' });
      }

      const verifiedContext = this.reportVerifier
        ? await this.reportVerifier.verifyBookingForUpload({
            bookingId: String(bookingId),
            customerId: String(customerId),
            actorUserId: req.user!.id,
            actorRole: req.user!.role.toUpperCase(),
            labId: labId ? String(labId) : undefined,
          })
        : null;

      const resolvedServiceId =
        serviceId && UUID_REGEX.test(String(serviceId).trim())
          ? String(serviceId).trim()
          : verifiedContext?.items?.find(
              (item) =>
                item.serviceId &&
                UUID_REGEX.test(String(item.serviceId)) &&
                String(item.serviceName || item.name || '').trim().toLowerCase() === resolvedTestName.toLowerCase()
            )?.serviceId || null;

      const existingActive = await this.prisma.diagnosticReport.findMany({
        where: { bookingId: String(bookingId), status: ReportStatus.ACTIVE },
        select: { id: true, serviceId: true, testName: true, sha256Checksum: true },
      });
      const duplicate = existingActive.find(
        (rep) =>
          (rep.sha256Checksum && rep.sha256Checksum === contentCheck.sha256) ||
          (resolvedServiceId && rep.serviceId === resolvedServiceId) ||
          rep.testName.trim().toLowerCase() === resolvedTestName.toLowerCase()
      );
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: 'An active report already exists for this test on this booking. Use Replace Report to upload a corrected version.',
          existingReportId: duplicate.id,
        });
      }

      const effectiveLabId = verifiedContext?.labId || (UUID_REGEX.test(String(labId || '')) ? String(labId) : req.user!.id);
      const effectiveLabOwnerUserId = verifiedContext?.labOwnerUserId || (req.user!.role.toUpperCase() === 'LAB' ? req.user!.id : null);
      const resolvedPatientCarePulseId = verifiedContext?.patientCarePulseId || (patientCarePulseId ? String(patientCarePulseId).slice(0, 32) : null);
      const resolvedPatientName = verifiedContext?.patientName || (patientName ? String(patientName).slice(0, 150) : null);
      const resolvedPatientPhone = verifiedContext?.patientPhone || (patientPhone ? String(patientPhone).slice(0, 20) : null);
      const resolvedBookingNumber = verifiedContext?.bookingNumber || (bookingNumber ? String(bookingNumber).slice(0, 40) : null);
      const resolvedLabName = verifiedContext?.labName || (labName ? String(labName).slice(0, 200) : null);
      const resolvedNotes = (description ?? notes) ? String(description ?? notes).trim().slice(0, 500) : null;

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
            labId: effectiveLabId,
          },
        });
      }

      let report: any;
      try {
        report = await this.prisma.$transaction(async (tx) => {
          const created = await tx.diagnosticReport.create({
            data: {
              id: reportId,
              bookingId: String(bookingId),
              customerId: String(customerId),
              labId: effectiveLabId,
              labOwnerUserId: effectiveLabOwnerUserId,
              serviceId: resolvedServiceId,
              testName: resolvedTestName,
              reportTitle: resolvedReportTitle,
              patientCarePulseId: resolvedPatientCarePulseId,
              patientName: resolvedPatientName,
              patientPhone: resolvedPatientPhone,
              bookingNumber: resolvedBookingNumber,
              labName: resolvedLabName,
              fileName: safeName,
              s3Bucket: storeInPg ? POSTGRES_BUCKET_MARKER : mediaConfig.reportsBucket,
              s3Key,
              sha256Checksum: contentCheck.sha256,
              fileData: storeInPg ? toPrismaBytes(file.buffer) : null,
              fileType: contentCheck.detectedMimeType!,
              fileSize: file.size,
              uploadedByUserId: req.user!.id,
              deliveryStatus: 'QUEUED',
              notes: resolvedNotes,
            },
            select: REPORT_META_SELECT,
          });

          await writeOutboxEvent(tx as any, {
            eventType: 'report.uploaded',
            aggregateId: created.id,
            payload: {
              reportId: created.id,
              bookingId: created.bookingId,
              bookingNumber: created.bookingNumber,
              customerId: created.customerId,
              patientCarePulseId: created.patientCarePulseId,
              labId: created.labId,
              labOwnerUserId: created.labOwnerUserId,
              labName: created.labName,
              serviceId: created.serviceId,
              testName: created.testName,
              reportTitle: created.reportTitle || created.testName,
              fileName: created.fileName,
              fileType: created.fileType,
              fileSize: created.fileSize,
              version: created.version,
              uploadedByUserId: created.uploadedByUserId,
              uploadedAt: created.createdAt.toISOString(),
            },
          });

          return created;
        });
      } catch (dbErr) {
        if (!storeInPg) {
          await this.s3.deleteObject(mediaConfig.reportsBucket, s3Key).catch(() => {});
        }
        throw dbErr;
      }

      await this.logAudit(req, { resourceType: 'REPORT', resourceId: report.id, action: 'UPLOAD' });

      return res.status(201).json({ success: true, report: serializeReport(report) });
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
      const expiresInSeconds = mediaConfig.signedUrlTtlSeconds;
      const viewToken = this.issueShortLivedViewToken(req, expiresInSeconds);
      const originBase = this.resolveOriginBase(req);
      // Issue short-lived authenticated streaming URL for both RustFS/S3 and Postgres so internal storage hosts stay private.
      const signedUrl = `${originBase}/api/v1/reports/${report.id}/download?inline=${inline}&token=${encodeURIComponent(viewToken)}`;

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

      if (req.user!.id === report.customerId && !report.viewedAt) {
        await this.prisma.diagnosticReport
          .updateMany({
            where: { id: report.id, viewedAt: null },
            data: { viewedAt: new Date() },
          })
          .catch(() => {});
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
        reports: reports.map(serializeReport),
      });
    } catch (err) {
      return next(err);
    }
  };

  getOwnerReports = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const role = req.user!.role.toUpperCase();
      const q = String(req.query.q || '').trim();
      const bookingId = String(req.query.bookingId || '').trim();
      const rawStatus = String(req.query.status || 'ALL').trim().toUpperCase();
      const take = Math.min(200, Math.max(1, Number(req.query.limit || 100)));

      let ownerFilter: Record<string, any> = {};
      if (role !== 'ADMIN') {
        const actorLabId = this.reportVerifier?.resolveActorLabProfileId
          ? await this.reportVerifier.resolveActorLabProfileId(req.user!.id)
          : null;
        ownerFilter = {
          OR: [
            { labOwnerUserId: req.user!.id },
            { uploadedByUserId: req.user!.id },
            { labId: req.user!.id },
            ...(actorLabId ? [{ labId: actorLabId }] : []),
          ],
        };
      }

      const andConditions: Array<Record<string, any>> = [ownerFilter];
      if (bookingId && UUID_REGEX.test(bookingId)) {
        andConditions.push({ bookingId });
      }
      if (rawStatus === 'ACTIVE' || rawStatus === 'SUPERSEDED' || rawStatus === 'ARCHIVED') {
        andConditions.push({ status: rawStatus as ReportStatus });
      }
      if (q) {
        andConditions.push({
          OR: [
            { patientCarePulseId: { contains: q, mode: 'insensitive' } },
            { patientName: { contains: q, mode: 'insensitive' } },
            { patientPhone: { contains: q, mode: 'insensitive' } },
            { bookingNumber: { contains: q, mode: 'insensitive' } },
            { testName: { contains: q, mode: 'insensitive' } },
            { reportTitle: { contains: q, mode: 'insensitive' } },
          ],
        });
      }

      const reports = await this.prisma.diagnosticReport.findMany({
        where: { AND: andConditions },
        select: {
          ...REPORT_META_SELECT,
          correctionHistory: { orderBy: { supersededAt: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
        take,
      });

      return res.json({
        success: true,
        count: reports.length,
        reports: reports.map((r) => ({
          ...serializeReport(r),
          correctionHistory: r.correctionHistory,
        })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminReports = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = String(req.query.q || '').trim();
      const patientId = String(req.query.patientId || '').trim();
      const bookingId = String(req.query.bookingId || '').trim();
      const labId = String(req.query.labId || '').trim();
      const rawStatus = String(req.query.status || 'ALL').trim().toUpperCase();
      const deliveryStatus = String(req.query.deliveryStatus || 'ALL').trim().toUpperCase();
      const viewedStatus = String(req.query.viewedStatus || 'ALL').trim().toUpperCase();
      const take = Math.min(200, Math.max(1, Number(req.query.limit || 100)));

      const andConditions: Array<Record<string, any>> = [];
      if (rawStatus === 'ACTIVE' || rawStatus === 'SUPERSEDED' || rawStatus === 'ARCHIVED') {
        andConditions.push({ status: rawStatus as ReportStatus });
      }
      if (deliveryStatus && deliveryStatus !== 'ALL') {
        andConditions.push({ deliveryStatus });
      }
      if (viewedStatus === 'VIEWED') {
        andConditions.push({ viewedAt: { not: null } });
      } else if (viewedStatus === 'NEW' || viewedStatus === 'UNVIEWED') {
        andConditions.push({ viewedAt: null });
      }
      if (labId && UUID_REGEX.test(labId)) {
        andConditions.push({ OR: [{ labId }, { labOwnerUserId: labId }] });
      }
      if (patientId) {
        if (UUID_REGEX.test(patientId)) {
          andConditions.push({ customerId: patientId });
        } else {
          andConditions.push({
            OR: [
              { patientCarePulseId: { contains: patientId, mode: 'insensitive' } },
              { patientName: { contains: patientId, mode: 'insensitive' } },
              { patientPhone: { contains: patientId, mode: 'insensitive' } },
            ],
          });
        }
      }
      if (bookingId) {
        if (UUID_REGEX.test(bookingId)) {
          andConditions.push({ bookingId });
        } else {
          andConditions.push({ bookingNumber: { contains: bookingId, mode: 'insensitive' } });
        }
      }
      if (q) {
        andConditions.push({
          OR: [
            { patientCarePulseId: { contains: q, mode: 'insensitive' } },
            { patientName: { contains: q, mode: 'insensitive' } },
            { patientPhone: { contains: q, mode: 'insensitive' } },
            { bookingNumber: { contains: q, mode: 'insensitive' } },
            { labName: { contains: q, mode: 'insensitive' } },
            { testName: { contains: q, mode: 'insensitive' } },
            { reportTitle: { contains: q, mode: 'insensitive' } },
          ],
        });
      }

      const where = andConditions.length > 0 ? { AND: andConditions } : {};
      const [reports, totalActive, totalViewed, totalSuperseded, totalFailedDelivery] = await Promise.all([
        this.prisma.diagnosticReport.findMany({
          where,
          select: {
            ...REPORT_META_SELECT,
            correctionHistory: { orderBy: { supersededAt: 'desc' } },
          },
          orderBy: { createdAt: 'desc' },
          take,
        }),
        this.prisma.diagnosticReport.count({ where: { status: ReportStatus.ACTIVE } }),
        this.prisma.diagnosticReport.count({ where: { status: ReportStatus.ACTIVE, viewedAt: { not: null } } }),
        this.prisma.diagnosticReport.count({ where: { status: ReportStatus.SUPERSEDED } }),
        this.prisma.diagnosticReport.count({ where: { status: ReportStatus.ACTIVE, deliveryStatus: 'FAILED' } }),
      ]);

      return res.json({
        success: true,
        count: reports.length,
        summary: {
          totalActive,
          totalViewed,
          totalPendingView: Math.max(0, totalActive - totalViewed),
          totalSuperseded,
          totalFailedDelivery,
        },
        reports: reports.map((r) => ({
          ...serializeReport(r),
          correctionHistory: r.correctionHistory,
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

      if (reports.length === 0 && this.reportVerifier) {
        const canAccess = await this.reportVerifier.verifyBookingAccess({
          bookingId,
          actorUserId: req.user!.id,
          actorRole: req.user!.role.toUpperCase(),
        });
        if (!canAccess) {
          return res.status(403).json({ success: false, message: 'Access denied to reports for this booking.' });
        }
      }

      if (reports.length > 0 && !reports.some((r) => this.canAccessReport(r, req.user))) {
        await this.logAudit(req, { resourceType: 'REPORT', resourceId: reports[0].id, action: 'ACCESS_DENIED' });
        return res.status(403).json({ success: false, message: 'Access denied to reports for this booking.' });
      }

      const visible = reports.filter((r) => this.canAccessReport(r, req.user));
      return res.json({
        success: true,
        count: visible.length,
        reports: visible.map(serializeReport),
      });
    } catch (err) {
      return next(err);
    }
  };

  getReportHistory = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        return res.status(400).json({ success: false, message: 'Invalid report ID.' });
      }

      const current = await this.prisma.diagnosticReport.findUnique({ where: { id }, select: REPORT_META_SELECT });
      if (!current) {
        return res.status(404).json({ success: false, message: 'Report not found.' });
      }
      if (!this.canAccessReport(current, req.user)) {
        await this.logAudit(req, { resourceType: 'REPORT', resourceId: current.id, action: 'ACCESS_DENIED' });
        return res.status(403).json({ success: false, message: 'Access denied to report history.' });
      }

      const siblings = await this.prisma.diagnosticReport.findMany({
        where: { bookingId: current.bookingId },
        select: {
          ...REPORT_META_SELECT,
          correctionHistory: { orderBy: { supersededAt: 'desc' } },
        },
        orderBy: { version: 'desc' },
      });

      const byId = new Map(siblings.map((s) => [s.id, s]));
      const byPrev = new Map<string, string>();
      for (const s of siblings) {
        if (s.previousReportId) byPrev.set(s.previousReportId, s.id);
      }

      // Walk backwards to v1 then forward through every revision in this report's exact chain.
      let root = current;
      const guard = new Set<string>();
      while (root.previousReportId && byId.has(root.previousReportId) && !guard.has(root.previousReportId)) {
        guard.add(root.id);
        root = byId.get(root.previousReportId)!;
      }

      const chain: any[] = [];
      let cursor: any | undefined = byId.get(root.id) || current;
      const forwardGuard = new Set<string>();
      while (cursor && !forwardGuard.has(cursor.id)) {
        forwardGuard.add(cursor.id);
        chain.push({
          ...serializeReport(cursor),
          correctionHistory: cursor.correctionHistory || [],
        });
        const nextId = byPrev.get(cursor.id);
        cursor = nextId ? byId.get(nextId) : undefined;
      }

      return res.json({
        success: true,
        reportId: current.id,
        versions: chain.reverse(),
      });
    } catch (err) {
      return next(err);
    }
  };

  markReportViewed = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        return res.status(400).json({ success: false, message: 'Invalid report ID.' });
      }
      const existing = await this.prisma.diagnosticReport.findUnique({ where: { id }, select: REPORT_META_SELECT });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Report not found.' });
      }
      if (!this.canAccessReport(existing, req.user)) {
        await this.logAudit(req, { resourceType: 'REPORT', resourceId: existing.id, action: 'ACCESS_DENIED' });
        return res.status(403).json({ success: false, message: 'Access denied to this diagnostic report.' });
      }

      let updated = existing;
      if (req.user!.id === existing.customerId && !existing.viewedAt) {
        updated = await this.prisma.diagnosticReport.update({
          where: { id: existing.id },
          data: { viewedAt: new Date() },
          select: REPORT_META_SELECT,
        });
      }
      return res.json({ success: true, report: serializeReport(updated) });
    } catch (err) {
      return next(err);
    }
  };

  updateInternalDeliveryStatus = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        return res.status(400).json({ success: false, message: 'Invalid report ID.' });
      }
      const deliveryStatus = String(req.body?.deliveryStatus || '').trim().toUpperCase();
      if (!deliveryStatus || deliveryStatus.length > 32) {
        return res.status(400).json({ success: false, message: 'Valid deliveryStatus is required.' });
      }

      const updated = await this.prisma.diagnosticReport.updateMany({
        where: { id },
        data: {
          deliveryStatus,
          ...(req.body?.deliveredAt ? { deliveredAt: new Date(req.body.deliveredAt) } : deliveryStatus === 'SENT' || deliveryStatus === 'PUSH_QUEUED' || deliveryStatus === 'IN_APP_ONLY' ? { deliveredAt: new Date() } : {}),
        },
      });
      if (updated.count === 0) {
        return res.status(404).json({ success: false, message: 'Report not found.' });
      }
      return res.json({ success: true, reportId: id, deliveryStatus });
    } catch (err) {
      return next(err);
    }
  };

  replaceReport = async (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    try {
      const file = req.file;
      const { id } = req.params;
      const { reason, notes, description, reportTitle, title } = req.body || {};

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

      const contentCheck = validateBufferMagicBytes(file.buffer, file.originalname, REPORT_ALLOWED_EXTENSIONS);
      if (!contentCheck.isValid || !contentCheck.detectedMimeType || !contentCheck.sha256) {
        return res.status(400).json({ success: false, message: contentCheck.error || 'Report magic-byte validation failed.' });
      }

      const oldReport = await this.prisma.diagnosticReport.findUnique({ where: { id }, select: REPORT_META_SELECT });
      if (!oldReport) {
        return res.status(404).json({ success: false, message: 'Original report not found.' });
      }
      if (oldReport.status !== ReportStatus.ACTIVE) {
        return res.status(409).json({
          success: false,
          message: 'Only the current active report version can be replaced.',
        });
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
      const resolvedReportTitle = String(reportTitle || title || oldReport.reportTitle || oldReport.testName).trim().slice(0, 255);
      const resolvedNotes = (description ?? notes) ? String(description ?? notes).trim().slice(0, 500) : `Replaced v${oldReport.version}: ${cleanReason}`;

      let newReport: any;
      try {
        newReport = await this.prisma.$transaction(async (tx) => {
          const updatedOld = await tx.diagnosticReport.updateMany({
            where: { id: oldReport.id, status: ReportStatus.ACTIVE },
            data: { status: ReportStatus.SUPERSEDED },
          });
          if (updatedOld.count === 0) {
            const conflictErr: any = new Error('Report was already replaced by another request.');
            conflictErr.statusCode = 409;
            throw conflictErr;
          }

          await tx.reportCorrectionHistory.create({
            data: {
              reportId: oldReport.id,
              supersededById: req.user!.id,
              reason: cleanReason,
              previousS3Key: oldReport.s3Key,
              previousFileName: oldReport.fileName,
            },
          });

          const created = await tx.diagnosticReport.create({
            data: {
              id: newReportId,
              bookingId: oldReport.bookingId,
              customerId: oldReport.customerId,
              labId: oldReport.labId,
              labOwnerUserId: oldReport.labOwnerUserId || req.user!.id,
              serviceId: oldReport.serviceId,
              testName: oldReport.testName,
              reportTitle: resolvedReportTitle,
              patientCarePulseId: oldReport.patientCarePulseId,
              patientName: oldReport.patientName,
              patientPhone: oldReport.patientPhone,
              bookingNumber: oldReport.bookingNumber,
              labName: oldReport.labName,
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
              deliveryStatus: 'QUEUED',
              viewedAt: null,
              notes: resolvedNotes,
              previousReportId: oldReport.id,
            },
            select: REPORT_META_SELECT,
          });

          await writeOutboxEvent(tx as any, {
            eventType: 'report.replaced',
            aggregateId: created.id,
            payload: {
              reportId: created.id,
              replacedFromReportId: oldReport.id,
              bookingId: created.bookingId,
              bookingNumber: created.bookingNumber,
              customerId: created.customerId,
              patientCarePulseId: created.patientCarePulseId,
              labId: created.labId,
              labOwnerUserId: created.labOwnerUserId,
              labName: created.labName,
              serviceId: created.serviceId,
              testName: created.testName,
              reportTitle: created.reportTitle || created.testName,
              fileName: created.fileName,
              fileType: created.fileType,
              fileSize: created.fileSize,
              version: created.version,
              reason: cleanReason,
              uploadedByUserId: created.uploadedByUserId,
              uploadedAt: created.createdAt.toISOString(),
            },
          });

          return created;
        });
      } catch (txErr) {
        if (!storeInPg) {
          await this.s3.deleteObject(mediaConfig.reportsBucket, s3Key).catch(() => {});
        }
        throw txErr;
      }

      await this.logAudit(req, { resourceType: 'REPORT', resourceId: newReport.id, action: 'UPLOAD' });

      return res.json({
        success: true,
        message: `Report replaced successfully (v${newReport.version}). Previous report marked SUPERSEDED.`,
        report: serializeReport(newReport),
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
