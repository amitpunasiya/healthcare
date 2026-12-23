import { Router } from 'express';
import { AdminNotificationController } from '../controllers/adminNotificationController';
import { NotificationController } from '../controllers/notificationController';
import {
  authenticateNotificationRequest,
  authorizeNotificationRoles,
  requireInternalServiceSecret,
} from '../middlewares/contextAuth';

export function buildNotificationRoutes(ctrl: NotificationController): Router {
  const router = Router();

  router.post('/internal/dispatch', requireInternalServiceSecret, ctrl.internalDispatch);

  router.use(authenticateNotificationRequest);

  router.get('/', ctrl.getNotifications);
  router.get('/unread-count', ctrl.getUnreadCount);
  router.patch('/read-all', ctrl.markAllAsRead);
  router.patch('/:id/read', ctrl.markAsRead);
  router.get('/web-push-config', ctrl.getWebPushConfig);
  router.post('/device-token', ctrl.registerDeviceToken);
  router.delete('/device-token', ctrl.unregisterDeviceToken);
  router.get('/preferences', ctrl.getNotificationPreferences);
  router.put('/preferences', ctrl.updateNotificationPreferences);
  router.patch('/preferences', ctrl.updateNotificationPreferences);
  router.post('/test-push', authorizeNotificationRoles('ADMIN'), ctrl.sendTestPush);

  return router;
}

export function buildAdminNotificationRoutes(ctrl: AdminNotificationController): Router {
  const router = Router();
  router.use(authenticateNotificationRequest, authorizeNotificationRoles('ADMIN'));

  router.get('/recipients', ctrl.getRecipients);
  router.post('/send', ctrl.sendAdminNotification);
  router.get('/history', ctrl.getNotificationHistory);
  router.get('/history/:id', ctrl.getNotificationDetails);
  router.get('/:id', ctrl.getNotificationDetails);

  return router;
}
