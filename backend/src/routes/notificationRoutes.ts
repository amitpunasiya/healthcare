import { Router } from 'express';
import {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  registerDeviceTokenHandler,
  unregisterDeviceTokenHandler,
  getNotificationPreferencesHandler,
  updateNotificationPreferencesHandler,
  sendTestPushNotificationHandler,
} from '../controllers/notificationController';
import { authenticateToken } from '../middlewares/auth';

const router = Router();

router.use(authenticateToken);

// In-app notifications
router.get('/', getMyNotifications);
router.patch('/read-all', markAllNotificationsAsRead);
router.patch('/:id/read', markNotificationAsRead);

// Device token registration & management for push notifications
router.post('/device-token', registerDeviceTokenHandler);
router.delete('/device-token', unregisterDeviceTokenHandler);

// User notification preferences
router.get('/preferences', getNotificationPreferencesHandler);
router.patch('/preferences', updateNotificationPreferencesHandler);

// Test push notification dispatch to caller's registered device
router.post('/test-push', sendTestPushNotificationHandler);

export default router;
