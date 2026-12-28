import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { mediaConfig } from '../config';
import { MediaController } from '../controllers/mediaController';
import { authenticateMediaRequest, authorizeMediaRoles, optionalMediaAuth, requireInternalServiceSecret } from '../middlewares/contextAuth';
import {
  ALLOWED_DECLARED_MIMES,
  ALLOWED_EXTENSIONS,
  REPORT_ALLOWED_DECLARED_MIMES,
  REPORT_ALLOWED_EXTENSIONS,
} from '../utils/fileSecurity';

function createMemoryUploader(
  maxBytes: number,
  allowedExts: Set<string> = ALLOWED_EXTENSIONS,
  allowedMimes: Set<string> = ALLOWED_DECLARED_MIMES,
  errorMsg = 'Invalid file format or extension. Only PDF, JPG, JPEG, PNG, and WEBP files are allowed.'
) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const mime = String(file.mimetype || '').trim().toLowerCase();
      if (allowedExts.has(ext) && (!mime || mime === 'application/octet-stream' || allowedMimes.has(mime))) {
        return cb(null, true);
      }
      const err: any = new Error(errorMsg);
      err.statusCode = 400;
      return cb(err);
    },
  });
}

export function buildMediaRoutes(controller: MediaController): Router {
  const router = Router();
  const docUpload = createMemoryUploader(mediaConfig.maxDocumentBytes);
  const reportUpload = createMemoryUploader(
    mediaConfig.maxReportBytes,
    REPORT_ALLOWED_EXTENSIONS,
    REPORT_ALLOWED_DECLARED_MIMES,
    'Invalid report format. Only PDF, JPG, JPEG, and PNG files are allowed.'
  );

  // Internal service-to-service document & report endpoints
  router.post('/documents/internal/claim', requireInternalServiceSecret, controller.claimDocumentsInternal);
  router.post('/documents/internal/meta', requireInternalServiceSecret, controller.getDocumentsMetaInternal);
  router.patch('/reports/internal/:id/delivery-status', requireInternalServiceSecret, controller.updateInternalDeliveryStatus);

  // Document endpoints
  router.post('/documents/upload', optionalMediaAuth, docUpload.single('document'), controller.uploadDocument);
  router.get('/documents/profile-photo/:docId', controller.viewPublicProfilePhoto);
  router.get('/documents/view/:docId', authenticateMediaRequest, controller.viewDocumentStream);
  router.get('/documents/:docId/signed-url', authenticateMediaRequest, controller.getDocumentSignedUrl);

  // Diagnostic Report endpoints (specific paths before :id param routes)
  router.get('/reports/my-reports', authenticateMediaRequest, authorizeMediaRoles('CUSTOMER', 'ADMIN'), controller.getMyReports);
  router.get('/reports/owner', authenticateMediaRequest, authorizeMediaRoles('LAB', 'ADMIN'), controller.getOwnerReports);
  router.get('/reports/admin', authenticateMediaRequest, authorizeMediaRoles('ADMIN'), controller.getAdminReports);
  router.get('/reports/booking/:bookingId', authenticateMediaRequest, controller.getBookingReports);
  router.get('/reports/:id/history', authenticateMediaRequest, controller.getReportHistory);
  router.patch('/reports/:id/viewed', authenticateMediaRequest, authorizeMediaRoles('CUSTOMER', 'ADMIN'), controller.markReportViewed);
  router.get('/reports/:id/download', authenticateMediaRequest, controller.downloadReport);
  router.get('/reports/:id/preview', authenticateMediaRequest, controller.previewReport);
  router.post(
    '/reports/upload',
    authenticateMediaRequest,
    authorizeMediaRoles('LAB', 'ADMIN'),
    reportUpload.single('report'),
    controller.uploadDiagnosticReport
  );
  router.put(
    '/reports/:id/replace',
    authenticateMediaRequest,
    authorizeMediaRoles('LAB', 'ADMIN'),
    reportUpload.single('report'),
    controller.replaceReport
  );
  router.post(
    '/reports/:id/replace',
    authenticateMediaRequest,
    authorizeMediaRoles('LAB', 'ADMIN'),
    reportUpload.single('report'),
    controller.replaceReport
  );
  router.get('/reports/:id/signed-url', authenticateMediaRequest, controller.getReportSignedUrl);

  // Admin Document Verification & Media Access Audit Logs
  router.post(
    '/admin/verify-document/:docId',
    authenticateMediaRequest,
    authorizeMediaRoles('ADMIN'),
    controller.adminVerifyDocument
  );
  router.get(
    '/documents/audit/:resourceId',
    authenticateMediaRequest,
    authorizeMediaRoles('ADMIN'),
    controller.getAuditLogs
  );

  return router;
}
