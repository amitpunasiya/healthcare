import { DeliveryChannel, DevicePlatform, PrismaClient, PushTokenType, UserRole } from '@prisma/client';
import { NextFunction, Response } from 'express';
import { getPublicWebPushConfig } from '../config';
import { NotificationAuthRequest } from '../middlewares/contextAuth';
import { detectPushChannel, NotificationDeliveryService } from '../services/deliveryProviders';
import { RealtimeSocketService } from '../services/realtimeSocketService';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class NotificationController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly delivery: NotificationDeliveryService,
    private readonly socketService: RealtimeSocketService
  ) {}

  private serializePrefs(pref?: { emailEnabled: boolean; smsEnabled: boolean; pushEnabled: boolean } | null) {
    const email = pref ? pref.emailEnabled : true;
    const sms = pref ? pref.smsEnabled : true;
    const push = pref ? pref.pushEnabled : true;
    return {
      email,
      sms,
      push,
      emailEnabled: email,
      smsEnabled: sms,
      pushEnabled: push,
    };
  }

  getNotifications = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const take = Math.min(100, Math.max(1, Number(req.query.limit || 40)));
      const [notifications, unreadCount] = await Promise.all([
        this.prisma.notification.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take,
        }),
        this.prisma.notification.count({
          where: { userId, read: false },
        }),
      ]);

      return res.json({
        success: true,
        unreadCount,
        notifications: notifications.map((n) => ({ ...n, _id: n.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getUnreadCount = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const unreadCount = await this.prisma.notification.count({
        where: { userId: req.user!.id, read: false },
      });
      return res.json({ success: true, unreadCount });
    } catch (err) {
      return next(err);
    }
  };

  markAsRead = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid notification UUID' });

      const existing = await this.prisma.notification.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, message: 'Notification not found' });
      if (existing.userId !== req.user!.id && req.user!.role.toUpperCase() !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }

      const updated = await this.prisma.notification.update({
        where: { id },
        data: { read: true },
      });
      return res.json({ success: true, notification: { ...updated, _id: updated.id } });
    } catch (err) {
      return next(err);
    }
  };

  markAllAsRead = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const result = await this.prisma.notification.updateMany({
        where: { userId: req.user!.id, read: false },
        data: { read: true },
      });
      return res.json({ success: true, markedCount: result.count });
    } catch (err) {
      return next(err);
    }
  };

  getWebPushConfig = (_req: NotificationAuthRequest, res: Response) => {
    return res.json({
      success: true,
      ...getPublicWebPushConfig(),
    });
  };

  registerDeviceToken = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { token, platform, tokenType, deviceName, appVersion } = req.body || {};
      const cleanToken = String(token || '').trim();
      if (!cleanToken) {
        return res.status(400).json({ success: false, message: 'Device push token is required' });
      }

      const rawPlat = String(platform || 'android').toLowerCase();
      const devicePlatform: DevicePlatform =
        rawPlat === 'ios' ? DevicePlatform.ios : rawPlat === 'web' ? DevicePlatform.web : DevicePlatform.android;
      const explicitTokenType = String(tokenType || '').toUpperCase();
      const resolvedTokenType: PushTokenType =
        explicitTokenType === 'FCM'
          ? PushTokenType.FCM
          : explicitTokenType === 'EXPO'
            ? PushTokenType.EXPO
            : cleanToken.startsWith('ExponentPushToken[') || cleanToken.startsWith('ExpoPushToken[')
              ? PushTokenType.EXPO
              : PushTokenType.FCM;

      const roleRaw = req.user!.role.toUpperCase();
      const roleEnum = roleRaw in UserRole ? (roleRaw as UserRole) : UserRole.CUSTOMER;

      const saved = await this.prisma.deviceToken.upsert({
        where: { token: cleanToken },
        update: {
          userId: req.user!.id,
          role: roleEnum,
          platform: devicePlatform,
          tokenType: resolvedTokenType,
          deviceName: deviceName ? String(deviceName) : '',
          appVersion: appVersion ? String(appVersion) : '',
          isActive: true,
          lastUsedAt: new Date(),
        },
        create: {
          userId: req.user!.id,
          role: roleEnum,
          token: cleanToken,
          platform: devicePlatform,
          tokenType: resolvedTokenType,
          deviceName: deviceName ? String(deviceName) : '',
          appVersion: appVersion ? String(appVersion) : '',
          isActive: true,
        },
      });

      return res.json({ success: true, deviceToken: saved });
    } catch (err) {
      return next(err);
    }
  };

  unregisterDeviceToken = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const token = String(req.body?.token || '').trim();
      if (token) {
        await this.prisma.deviceToken.updateMany({
          where: { userId: req.user!.id, token },
          data: { isActive: false },
        });
      } else {
        await this.prisma.deviceToken.updateMany({
          where: { userId: req.user!.id },
          data: { isActive: false },
        });
      }
      return res.json({ success: true, message: 'Device token deactivated' });
    } catch (err) {
      return next(err);
    }
  };

  getNotificationPreferences = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      if (!UUID_REGEX.test(userId)) {
        return res.status(400).json({ success: false, message: 'Invalid authenticated user ID' });
      }
      const pref = await this.prisma.notificationPreference.findUnique({ where: { userId } });
      return res.json({ success: true, preferences: this.serializePrefs(pref) });
    } catch (err) {
      return next(err);
    }
  };

  updateNotificationPreferences = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      if (!UUID_REGEX.test(userId)) {
        return res.status(400).json({ success: false, message: 'Invalid authenticated user ID' });
      }
      const body = req.body || {};
      const pushInput = body.pushEnabled !== undefined ? body.pushEnabled : body.push;
      const smsInput = body.smsEnabled !== undefined ? body.smsEnabled : body.sms;
      const emailInput = body.emailEnabled !== undefined ? body.emailEnabled : body.email;

      for (const [k, v] of [
        ['push', pushInput],
        ['sms', smsInput],
        ['email', emailInput],
      ] as const) {
        if (v !== undefined && typeof v !== 'boolean') {
          return res.status(400).json({ success: false, message: `Invalid boolean preference value for '${k}'` });
        }
      }

      const existing = await this.prisma.notificationPreference.findUnique({ where: { userId } });
      const nextPush = pushInput !== undefined ? pushInput : (existing?.pushEnabled ?? true);
      const nextSms = smsInput !== undefined ? smsInput : (existing?.smsEnabled ?? true);
      const nextEmail = emailInput !== undefined ? emailInput : (existing?.emailEnabled ?? true);

      const saved = await this.prisma.notificationPreference.upsert({
        where: { userId },
        update: {
          pushEnabled: nextPush,
          smsEnabled: nextSms,
          emailEnabled: nextEmail,
        },
        create: {
          userId,
          pushEnabled: nextPush,
          smsEnabled: nextSms,
          emailEnabled: nextEmail,
        },
      });

      return res.json({ success: true, preferences: this.serializePrefs(saved) });
    } catch (err) {
      return next(err);
    }
  };

  sendTestPush = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const targetUserId = String(req.body?.userId || req.user!.id);
      const title = String(req.body?.title || 'Vitlojas Test Notification');
      const message = String(req.body?.message || 'Real-time push & socket channel test');

      const notif = await this.prisma.notification.create({
        data: {
          userId: targetUserId,
          title,
          message,
          type: 'TEST_PUSH',
        },
      });

      this.socketService.emitToUser(targetUserId, 'notification:new', { ...notif, _id: notif.id });

      const tokens = await this.prisma.deviceToken.findMany({ where: { userId: targetUserId, isActive: true } });
      for (const tk of tokens) {
        await this.delivery.enqueue({
          idempotencyKey: `testpush:${notif.id}:${tk.id}`,
          userId: targetUserId,
          channel: detectPushChannel(tk.token, tk.tokenType),
          recipient: tk.token,
          title,
          message,
        });
      }

      return res.json({
        success: true,
        notification: notif,
        queuedDeviceCount: tokens.length,
      });
    } catch (err) {
      return next(err);
    }
  };

  internalDispatch = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { idempotencyKey, userId, channel, recipient, title, message, type, bookingId, data } = req.body || {};
      if (!message || !recipient) {
        return res.status(400).json({ success: false, message: 'recipient and message are required' });
      }

      const key = String(idempotencyKey || `int:${userId || recipient}:${Date.now()}`);
      const chanRaw = String(channel || 'IN_APP').toUpperCase();
      const channelEnum = chanRaw in DeliveryChannel ? (chanRaw as DeliveryChannel) : DeliveryChannel.IN_APP;

      let createdNotif: any = null;
      if (userId && UUID_REGEX.test(String(userId))) {
        createdNotif = await this.prisma.notification.create({
          data: {
            userId: String(userId),
            title: String(title || 'Vitlojas Alert'),
            message: String(message),
            type: String(type || 'SYSTEM_ALERT'),
            bookingId: bookingId && UUID_REGEX.test(String(bookingId)) ? String(bookingId) : null,
          },
        });
        this.socketService.emitToUser(String(userId), 'notification:new', { ...createdNotif, _id: createdNotif.id });
      }

      const queued = await this.delivery.enqueue({
        idempotencyKey: key,
        userId: userId ? String(userId) : undefined,
        channel: channelEnum,
        recipient: String(recipient),
        title: title ? String(title) : undefined,
        message: String(message),
        data: data || {},
      });

      return res.status(202).json({
        success: true,
        queued,
        notificationId: createdNotif?.id || null,
      });
    } catch (err) {
      return next(err);
    }
  };
}
