import { Response, NextFunction } from 'express';
import Notification from '../models/Notification';
import User from '../models/User';
import { AuthRequest } from '../middlewares/auth';
import {
  registerDeviceToken,
  unregisterDeviceToken,
  getUserActiveTokens,
  sendPushNotificationToUsers,
} from '../services/pushNotificationService';
import { UserRole } from '../constants/enums';

export const getMyNotifications = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const notifications = await Notification.find({ userId }).sort({ createdAt: -1 }).limit(50);
    const unreadCount = await Notification.countDocuments({ userId, read: false });

    return res.json({ success: true, count: notifications.length, unreadCount, notifications });
  } catch (error) {
    next(error);
  }
};

export const markNotificationAsRead = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const notif = await Notification.findOne({ _id: id, userId });
    if (!notif) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    notif.read = true;
    await notif.save();

    return res.json({ success: true, message: 'Notification marked as read', notification: notif });
  } catch (error) {
    next(error);
  }
};

export const markAllNotificationsAsRead = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    await Notification.updateMany({ userId, read: false }, { $set: { read: true } });
    return res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    next(error);
  }
};

/**
 * Register device push token securely for authenticated user
 * Associates token with current user ID and role.
 */
export const registerDeviceTokenHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = req.user!;
    const { token, tokenType, platform, deviceName, appVersion } = req.body;

    if (!token || typeof token !== 'string' || !token.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A valid device push token string is required.',
      });
    }

    const deviceTokenDoc = await registerDeviceToken({
      userId: user.id,
      role: user.role as UserRole,
      token: token.trim(),
      tokenType,
      platform,
      deviceName,
      appVersion,
    });

    return res.status(200).json({
      success: true,
      message: 'Device push notification token registered successfully.',
      device: {
        id: deviceTokenDoc._id,
        platform: deviceTokenDoc.platform,
        tokenType: deviceTokenDoc.tokenType,
        lastUsedAt: deviceTokenDoc.lastUsedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Unregister device token (e.g. on logout)
 */
export const unregisterDeviceTokenHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = req.user!;
    const token = req.body?.token || (req.query?.token as string);

    if (!token || typeof token !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Token is required to unregister device.',
      });
    }

    const unregistered = await unregisterDeviceToken(user.id, token);
    return res.status(200).json({
      success: true,
      message: unregistered
        ? 'Device token unregistered successfully.'
        : 'Token was not found or already inactive.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get notification preferences for the authenticated user
 */
export const getNotificationPreferencesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = await User.findById(req.user!.id).select('preferences').lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    return res.json({
      success: true,
      preferences: user.preferences?.notifications || {
        push: true,
        email: true,
        sms: true,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update notification preferences (push, email, sms)
 */
export const updateNotificationPreferencesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { push, email, sms } = req.body;
    const user = await User.findById(req.user!.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.preferences) {
      user.preferences = {
        notifications: { push: true, email: true, sms: true },
        language: 'en',
        theme: 'light',
      };
    }
    if (!user.preferences.notifications) {
      user.preferences.notifications = { push: true, email: true, sms: true };
    }

    if (typeof push === 'boolean') user.preferences.notifications.push = push;
    if (typeof email === 'boolean') user.preferences.notifications.email = email;
    if (typeof sms === 'boolean') user.preferences.notifications.sms = sms;

    await user.save();

    return res.json({
      success: true,
      message: 'Notification preferences updated successfully.',
      preferences: user.preferences.notifications,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Send a test push notification to user's registered devices
 */
export const sendTestPushNotificationHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = req.user!;
    const activeTokens = await getUserActiveTokens(user.id);

    if (activeTokens.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No registered push notification devices found for this account.',
      });
    }

    const result = await sendPushNotificationToUsers({
      userIds: [user.id],
      title: 'Vitlojas Test Notification',
      body: 'Your device is successfully connected to Vitlojas Push Notifications!',
      data: { type: 'TEST_PUSH', timestamp: new Date().toISOString() },
    });

    return res.json({
      success: true,
      message: result.reason,
      delivery: result,
    });
  } catch (error) {
    next(error);
  }
};
