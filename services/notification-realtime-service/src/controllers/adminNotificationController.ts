import {
  BroadcastAudience,
  BroadcastDeliveryStatus,
  BroadcastSelectionType,
  DeliveryChannel,
  PrismaClient,
} from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { notificationConfig } from '../config';
import { NotificationAuthRequest } from '../middlewares/contextAuth';
import { detectPushChannel, NotificationDeliveryService } from '../services/deliveryProviders';
import { RealtimeSocketService } from '../services/realtimeSocketService';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class AdminNotificationController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly delivery: NotificationDeliveryService,
    private readonly socketService: RealtimeSocketService
  ) {}

  getRecipients = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const role = req.query.role ? String(req.query.role).toUpperCase() : undefined;
      const tokens = await this.prisma.deviceToken.findMany({
        where: { isActive: true, ...(role ? { role: role as any } : {}) },
        orderBy: { lastUsedAt: 'desc' },
        take: 150,
      });

      const byUser = new Map<string, any>();
      for (const tk of tokens) {
        if (!byUser.has(tk.userId)) {
          byUser.set(tk.userId, { userId: tk.userId, role: tk.role, hasActiveDevice: true, platform: tk.platform });
        }
      }

      // Optionally enrich from Directory Service if available
      try {
        const dirUrl =
          role === 'PROVIDER'
            ? `${notificationConfig.directoryServiceUrl}/api/v1/admin/providers`
            : `${notificationConfig.directoryServiceUrl}/api/v1/admin/customers`;
        const r = await fetch(dirUrl, {
          headers: {
            'x-internal-service-secret': notificationConfig.internalServiceSecret,
            'x-user-id': req.user!.id,
            'x-user-role': 'ADMIN',
          },
        });
        if (r.ok) {
          const data: any = await r.json();
          const list = data?.providers || data?.customers || [];
          for (const item of list) {
            const uid = item.userId || item.id;
            if (!uid) continue;
            const existing = byUser.get(uid);
            const enriched = {
              name: item.fullName || item.name || existing?.name || 'User',
              carePulseId: item.carePulseId || existing?.carePulseId || null,
              phone: item.phone || existing?.phone || null,
              category: item.category || existing?.category || null,
              verificationStatus: item.verificationStatus || existing?.verificationStatus || null,
              status: item.isActive === false ? 'INACTIVE' : 'ACTIVE',
            };
            if (existing) {
              byUser.set(uid, { ...existing, ...enriched });
            } else {
              byUser.set(uid, {
                userId: uid,
                role: role || 'CUSTOMER',
                hasActiveDevice: false,
                ...enriched,
              });
            }
          }
        }
      } catch {
        // Directory lookup is best-effort
      }

      return res.json({ success: true, recipients: Array.from(byUser.values()) });
    } catch (err) {
      return next(err);
    }
  };

  sendAdminNotification = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const {
        title,
        message,
        actionLabel,
        actionUrl,
        targetAudience,
        selectionType,
        recipientIds,
        categorySlug,
        categoryName,
        idempotencyKey,
      } = req.body || {};

      if (!title || !message) {
        return res.status(400).json({ success: false, message: 'title and message are required' });
      }

      if (idempotencyKey) {
        const existing = await this.prisma.adminBroadcast.findUnique({
          where: { idempotencyKey: String(idempotencyKey) },
        });
        if (existing) {
          return res.json({
            success: true,
            idempotent: true,
            broadcast: { ...existing, _id: existing.id },
          });
        }
      }

      const rawAudience = String(targetAudience || 'PATIENTS').toUpperCase();
      const audienceEnum =
        rawAudience === 'PROVIDERS' || rawAudience === 'PROVIDER'
          ? BroadcastAudience.PROVIDERS
          : BroadcastAudience.PATIENTS;
      const rawSel = String(selectionType || 'CUSTOM').toUpperCase();
      const selectionEnum =
        rawSel === 'ALL'
          ? BroadcastSelectionType.ALL
          : rawSel === 'CATEGORY'
            ? BroadcastSelectionType.CATEGORY
            : BroadcastSelectionType.CUSTOM;

      let targets: Array<{ userId: string; role: string; name?: string }> = [];
      const incomingRecipientIds = Array.isArray(recipientIds)
        ? recipientIds
        : Array.isArray(req.body?.selectedUserIds)
          ? req.body.selectedUserIds
          : [];
      if (incomingRecipientIds.length > 0) {
        targets = incomingRecipientIds
          .filter((id: any) => UUID_REGEX.test(String(id)))
          .map((id: string) => ({
            userId: id,
            role: audienceEnum === BroadcastAudience.PROVIDERS ? 'PROVIDER' : 'CUSTOMER',
          }));
      } else {
        const activeTokens = await this.prisma.deviceToken.findMany({
          where: {
            isActive: true,
            ...(audienceEnum === BroadcastAudience.PROVIDERS
              ? { role: 'PROVIDER' }
              : { role: 'CUSTOMER' }),
          },
        });
        const seen = new Set<string>();
        for (const tk of activeTokens) {
          if (seen.has(tk.userId)) continue;
          seen.add(tk.userId);
          targets.push({ userId: tk.userId, role: tk.role });
        }
      }

      const broadcast = await this.prisma.$transaction(async (tx) => {
        const created = await tx.adminBroadcast.create({
          data: {
            title: String(title),
            message: String(message),
            actionLabel: actionLabel ? String(actionLabel) : null,
            actionUrl: actionUrl ? String(actionUrl) : null,
            targetAudience: audienceEnum,
            selectionType: selectionEnum,
            categorySlug: categorySlug ? String(categorySlug) : null,
            categoryName: categoryName ? String(categoryName) : null,
            recipientCount: targets.length,
            successfulSends: targets.length,
            failedSends: 0,
            deliveryStatus: BroadcastDeliveryStatus.SENT,
            createdByAdminId: req.user!.id,
            idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
            recipientsSummary: {
              create: targets.map((t) => ({
                userId: t.userId,
                name: t.name || '',
                role: t.role,
                status: 'SENT',
              })),
            },
          },
          include: { recipientsSummary: true },
        });

        for (const t of targets) {
          await tx.notification.create({
            data: {
              userId: t.userId,
              title: String(title),
              message: String(message),
              type: 'ADMIN_ANNOUNCEMENT',
              actionLabel: actionLabel ? String(actionLabel) : null,
              actionUrl: actionUrl ? String(actionUrl) : null,
              broadcastId: created.id,
            },
          });
        }

        await writeOutboxEvent(tx, {
          eventType: 'notification.broadcast.sent',
          aggregateId: created.id,
          payload: {
            broadcastId: created.id,
            title: created.title,
            recipientCount: targets.length,
            createdByAdminId: req.user!.id,
          },
        });

        return created;
      });

      for (const t of targets) {
        this.socketService.emitToUser(t.userId, 'notification:new', {
          title: broadcast.title,
          message: broadcast.message,
          type: 'ADMIN_ANNOUNCEMENT',
          broadcastId: broadcast.id,
        });
        const tokens = await this.prisma.deviceToken.findMany({ where: { userId: t.userId, isActive: true } });
        for (const tk of tokens) {
          await this.delivery
            .enqueue({
              idempotencyKey: `bcast:${broadcast.id}:${tk.id}`,
              userId: t.userId,
              channel: detectPushChannel(tk.token, tk.tokenType),
              recipient: tk.token,
              title: broadcast.title,
              message: broadcast.message,
            })
            .catch(() => {});
        }
      }

      return res.status(201).json({
        success: true,
        message: `Broadcast dispatched to ${targets.length} recipient(s)`,
        broadcast: { ...broadcast, _id: broadcast.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  getNotificationHistory = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
      const skip = (page - 1) * limit;

      const [total, history] = await Promise.all([
        this.prisma.adminBroadcast.count(),
        this.prisma.adminBroadcast.findMany({
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
      ]);

      return res.json({
        success: true,
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        history: history.map((h) => ({ ...h, _id: h.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getNotificationDetails = async (req: NotificationAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid broadcast UUID' });
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
      const skip = (page - 1) * limit;

      const [details, totalRecipients] = await Promise.all([
        this.prisma.adminBroadcast.findUnique({
          where: { id },
          include: {
            recipientsSummary: {
              skip,
              take: limit,
            },
          },
        }),
        this.prisma.adminBroadcastRecipient.count({ where: { broadcastId: id } }),
      ]);
      if (!details) return res.status(404).json({ success: false, message: 'Broadcast not found' });
      return res.json({
        success: true,
        page,
        limit,
        totalRecipients,
        totalPages: Math.max(1, Math.ceil(totalRecipients / limit)),
        broadcast: { ...details, _id: details.id },
      });
    } catch (err) {
      return next(err);
    }
  };
}
