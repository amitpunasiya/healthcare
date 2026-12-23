import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { mediaConfig } from '../config';
import { MediaController } from '../controllers/mediaController';
import { authenticateMediaRequest, authorizeMediaRoles, optionalMediaAuth, requireInternalServiceSecret } from '../middlewares/contextAuth';
import { ALLOWED_DECLARED_MIMES, ALLOWED_EXTENSIONS } from '../utils/fileSecurity';

function createMemoryUploader(maxBytes: number) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const mime = String(file.mimetype || '').trim().toLowerCase();
      if (ALLOWED_EXTENSIONS.has(ext) && (!mime || mime === 'application/octet-stream' || ALLOWED_DECLARED_MIMES.has(mime))) {
        return cb(null, true);
      }
      const err: any = new Error('Invalid file format or extension. Only PDF, JPG, JPEG, PNG, and WEBP files are allowed.');
      err.statusCode = 400;
      return cb(err);
    },
  });
}

export function buildMediaRoutes(controller: MediaController): Router {
  const router = Router();
  const docUpload = createMemoryUploader(mediaConfig.maxDocumentBytes);
  const reportUpload = createMemoryUploader(mediaConfig.maxReportBytes);

  // Internal service-to-service document endpoints
  router.post('/documents/internal/claim', requireInternalServiceSecret, controller.claimDocumentsInternal);
  router.post('/documents/internal/meta', requireInternalServiceSecret, controller.getDocumentsMetaInternal);

  // Document endpoints
  router.post('/documents/upload', optionalMediaAuth, docUpload.single('document'), controller.uploadDocument);
  router.get('/documents/profile-photo/:docId', controller.viewPublicProfilePhoto);
  router.get('/documents/view/:docId', authenticateMediaRequest, controller.viewDocumentStream);
  router.get('/documents/:docId/signed-url', authenticateMediaRequest, controller.getDocumentSignedUrl);

  // Diagnostic Report endpoints
  router.get('/reports/my-reports', authenticateMediaRequest, authorizeMediaRoles('CUSTOMER', 'ADMIN'), controller.getMyReports);
  router.get('/reports/booking/:bookingId', authenticateMediaRequest, controller.getBookingReports);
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
