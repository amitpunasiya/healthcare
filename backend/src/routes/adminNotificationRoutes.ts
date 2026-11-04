import { Router } from 'express';
import {
  getAdminNotificationRecipients,
  sendAdminNotification,
  getAdminNotificationHistory,
  getAdminNotificationHistoryDetail,
} from '../controllers/adminNotificationController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

const router = Router();

// Strict Admin authorization required for all notification management endpoints
router.use(authenticateToken, authorizeRoles(UserRole.ADMIN));

router.get('/recipients', getAdminNotificationRecipients);
router.post('/send', sendAdminNotification);
router.get('/history', getAdminNotificationHistory);
router.get('/history/:id', getAdminNotificationHistoryDetail);

export default router;
