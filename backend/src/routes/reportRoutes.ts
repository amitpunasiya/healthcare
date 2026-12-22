import { Router } from 'express';
import {
  reportUploadMulter,
  uploadReport,
  replaceReport,
  getMyReports,
  getBookingReports,
  downloadReport,
} from '../controllers/reportController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

const router = Router();

router.use(authenticateToken);

// Patient My Lab Reports
router.get('/my-reports', authorizeRoles(UserRole.CUSTOMER, UserRole.ADMIN), getMyReports);

// Booking reports
router.get('/booking/:bookingId', getBookingReports);

// Secure Download / Preview (Verifies ownership in controller)
router.get('/:id/download', downloadReport);
router.get('/:id/preview', (req, res, next) => {
  req.query.inline = 'true';
  return downloadReport(req, res, next);
});

// Diagnostic Centre Owner & Admin Actions
router.post(
  '/upload',
  authorizeRoles(UserRole.LAB, UserRole.ADMIN),
  reportUploadMulter.single('report'),
  uploadReport
);

router.put(
  '/:id/replace',
  authorizeRoles(UserRole.LAB, UserRole.ADMIN),
  reportUploadMulter.single('report'),
  replaceReport
);

router.post(
  '/:id/replace',
  authorizeRoles(UserRole.LAB, UserRole.ADMIN),
  reportUploadMulter.single('report'),
  replaceReport
);

export default router;
