import { DeliveryChannel, PrismaClient } from '@prisma/client';
import { DomainEventEnvelope, RabbitMqClient, RedisIdempotencyStore } from '@vitlojas/shared-messaging';
import IORedis from 'ioredis';
import { notificationConfig } from '../config';
import { detectPushChannel, NotificationDeliveryService } from './deliveryProviders';
import { RealtimeSocketService } from './realtimeSocketService';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class NotificationEventConsumer {
  private redis: IORedis | null = null;
  private redisConnected = false;
  private idempotencyStore: RedisIdempotencyStore | null = null;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly delivery: NotificationDeliveryService,
    private readonly socketService: RealtimeSocketService,
    redisUrl = notificationConfig.redisUrl
  ) {
    if (redisUrl) {
      this.redis = new IORedis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
      this.redis.on('ready', () => {
        this.redisConnected = true;
      });
      this.redis.on('error', () => {
        this.redisConnected = false;
      });
      // Thin adapter compatible with RedisIdempotencyStore (redis v4 set/del interface)
      const adapter = {
        set: (key: string, value: string, opts?: { NX?: boolean; PX?: number }) => {
          if (opts?.NX && opts?.PX) return this.redis!.set(key, value, 'PX', opts.PX, 'NX');
          if (opts?.PX) return this.redis!.set(key, value, 'PX', opts.PX);
          return this.redis!.set(key, value);
        },
        del: (key: string) => this.redis!.del(key),
      };
      this.idempotencyStore = new RedisIdempotencyStore(adapter as any, 'vitlojas:idemp:notification');
    }
  }

  async connectRedis() {
    if (!this.redis || this.redisConnected) return;
    try {
      await this.redis.connect();
      this.redisConnected = (await this.redis.ping()) === 'PONG';
    } catch {
      this.redisConnected = false;
    }
  }

  async disconnectRedis() {
    if (!this.redis) return;
    await this.redis.quit().catch(() => {});
    this.redisConnected = false;
  }

  async pingRedis(): Promise<boolean> {
    if (!this.redis || !this.redisConnected) return false;
    try {
      return (await this.redis.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  private async notifyRecipient(params: {
    eventId: string;
    userId: string;
    title: string;
    message: string;
    type: string;
    bookingId?: string;
    actionLabel?: string;
    actionUrl?: string;
    extraData?: Record<string, string>;
    socketEvent?: string;
    socketPayload?: any;
  }): Promise<{ notificationId: string; enqueuedCount: number; tokenCount: number } | null> {
    if (!UUID_REGEX.test(params.userId)) return null;

    const notif = await this.prisma.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        message: params.message,
        type: params.type,
        bookingId: params.bookingId || null,
        actionLabel: params.actionLabel || null,
        actionUrl: params.actionUrl || null,
      },
    });

    this.socketService.emitToUser(params.userId, 'notification:new', {
      ...notif,
      _id: notif.id,
      ...(params.extraData || {}),
    });
    if (params.socketEvent) {
      this.socketService.emitToUser(
        params.userId,
        params.socketEvent,
        params.socketPayload || (params.bookingId ? { bookingId: params.bookingId } : {})
      );
      if (params.bookingId) {
        this.socketService.emitToBooking(
          params.bookingId,
          params.socketEvent,
          params.socketPayload || { bookingId: params.bookingId }
        );
      }
    }

    const pref = await this.prisma.notificationPreference.findUnique({ where: { userId: params.userId } });
    if (pref && pref.pushEnabled === false) {
      return { notificationId: notif.id, enqueuedCount: 0, tokenCount: 0 };
    }

    const tokens = await this.prisma.deviceToken.findMany({
      where: { userId: params.userId, isActive: true },
    });
    let enqueuedCount = 0;
    for (const tk of tokens) {
      try {
        await this.delivery.enqueue({
          idempotencyKey: `evt:${params.eventId}:push:${tk.id}`,
          userId: params.userId,
          channel: detectPushChannel(tk.token, tk.tokenType),
          recipient: tk.token,
          title: params.title,
          message: params.message,
          data: {
            type: params.type,
            bookingId: params.bookingId,
            notificationId: notif.id,
            ...(params.actionUrl ? { actionUrl: params.actionUrl } : {}),
            ...(params.extraData || {}),
          },
        });
        enqueuedCount += 1;
      } catch {
        // Non-fatal per device token; logged by NotificationDeliveryService
      }
    }
    return { notificationId: notif.id, enqueuedCount, tokenCount: tokens.length };
  }

  async handleEvent(event: DomainEventEnvelope<any>): Promise<{ processed: boolean; duplicate?: boolean }> {
    const scope = 'notification-consumer';
    if (this.redisConnected && this.idempotencyStore) {
      const claim = await this.idempotencyStore.claim(scope, event.eventId);
      if (claim === 'duplicate') return { processed: false, duplicate: true };
    }

    try {
      const p = event.payload || {};
      switch (event.eventType) {
        case 'booking.created':
          if (p.customerId) {
            await this.notifyRecipient({
              eventId: event.eventId,
              userId: String(p.customerId),
              title: 'Booking Requested',
              message: `Your Vitlojas booking ${p.bookingNumber || ''} has been submitted.`,
              type: 'BOOKING_CREATED',
              bookingId: p.bookingId,
              socketEvent: 'booking:created',
              socketPayload: p,
            });
          }
          if (p.providerId) {
            await this.notifyRecipient({
              eventId: `${event.eventId}:prov`,
              userId: String(p.providerId),
              title: 'New Booking Request',
              message: `New booking ${p.bookingNumber || ''} scheduled for ${p.bookingDate || ''}.`,
              type: 'NEW_BOOKING_REQUEST',
              bookingId: p.bookingId,
              socketEvent: 'booking:new_request',
              socketPayload: p,
            });
          }
          break;

        case 'booking.accepted':
          if (p.customerId) {
            await this.notifyRecipient({
              eventId: event.eventId,
              userId: String(p.customerId),
              title: 'Booking Accepted',
              message: `${p.assignedProfessional?.name || 'A healthcare professional'} accepted booking ${p.bookingNumber || ''}.`,
              type: 'BOOKING_ACCEPTED',
              bookingId: p.bookingId,
              socketEvent: 'booking:accepted',
              socketPayload: p,
            });
          }
          break;

        case 'booking.employee_assigned':
          if (p.employeeUserId) {
            await this.notifyRecipient({
              eventId: `${event.eventId}:emp`,
              userId: String(p.employeeUserId),
              title: 'New Blood Sample Collection Assigned',
              message: `Booking ${p.bookingNumber || ''} has been assigned to you.`,
              type: 'SAMPLE_COLLECTION_ASSIGNED',
              bookingId: p.bookingId,
              socketEvent: 'employee:booking_assigned',
              socketPayload: p,
            });
          }
          if (p.customerId) {
            await this.notifyRecipient({
              eventId: `${event.eventId}:cust`,
              userId: String(p.customerId),
              title: 'Phlebotomist Assigned',
              message: `${p.assignedProfessional?.name || 'Verified staff'} is assigned for your sample collection.`,
              type: 'PROFESSIONAL_ASSIGNED',
              bookingId: p.bookingId,
            });
          }
          break;

        case 'booking.location_updated':
          if (p.bookingId && p.customerId) {
            this.socketService.emitToUser(String(p.customerId), 'booking:location_updated', p);
            this.socketService.emitToBooking(String(p.bookingId), 'booking:location_updated', p);
          }
          break;

        case 'booking.started':
          if (p.customerId) {
            await this.notifyRecipient({
              eventId: event.eventId,
              userId: String(p.customerId),
              title: 'Service Started',
              message: `Your home visit service (${p.bookingNumber || ''}) has started.`,
              type: 'BOOKING_STARTED',
              bookingId: p.bookingId,
              socketEvent: 'booking:started',
              socketPayload: p,
            });
          }
          break;

        case 'booking.completed':
          if (p.customerId) {
            await this.notifyRecipient({
              eventId: event.eventId,
              userId: String(p.customerId),
              title: 'Service Completed',
              message: `Booking ${p.bookingNumber || ''} is marked completed.`,
              type: 'BOOKING_COMPLETED',
              bookingId: p.bookingId,
              socketEvent: 'booking:completed',
              socketPayload: p,
            });
          }
          break;

        case 'payment.verified':
          if (p.customerId) {
            await this.notifyRecipient({
              eventId: event.eventId,
              userId: String(p.customerId),
              title: 'Payment Confirmed',
              message: `Payment of ₹${p.amount || 0} was received successfully.`,
              type: 'PAYMENT_VERIFIED',
              bookingId: p.bookingId,
              socketEvent: 'payment:verified',
              socketPayload: p,
            });
          }
          break;

        case 'refund.processed':
          if (p.customerId) {
            await this.notifyRecipient({
              eventId: event.eventId,
              userId: String(p.customerId),
              title: 'Refund Processed',
              message: `Refund of ₹${p.amount || 0} (${p.refundCode || ''}) has been initiated to your original payment method.`,
              type: 'REFUND_PROCESSED',
              bookingId: p.bookingId,
            });
          }
          break;

        case 'settlement.cash.status_changed':
          if (p.providerUserId) {
            const isOverdueNotice = Boolean(p.isCashSettlementOverdue) && p.approved === false;
            await this.notifyRecipient({
              eventId: event.eventId,
              userId: String(p.providerUserId),
              title: isOverdueNotice
                ? 'Cash Settlement Overdue – Acceptance Restricted'
                : p.approved
                  ? 'Cash Settlement Verified'
                  : 'Cash Settlement Rejected',
              message: isOverdueNotice
                ? `Your cash settlement of ₹${p.overdueAmount || 0} exceeded the 24-hour window. Clear dues to resume accepting bookings.`
                : p.approved
                  ? 'Your cash settlement payment has been verified by Admin.'
                  : 'Your cash settlement submission needs attention.',
              type: isOverdueNotice ? 'CASH_SETTLEMENT_RESTRICTED' : 'SETTLEMENT_UPDATE',
              socketEvent: 'cash_settlement:status_update',
              socketPayload: p,
            });
          }
          break;

        case 'report.uploaded':
        case 'report.replaced': {
          const customerId = String(p.customerId || '');
          const reportId = String(p.reportId || event.aggregateId || '');
          if (UUID_REGEX.test(customerId) && UUID_REGEX.test(reportId)) {
            const isReplacement = event.eventType === 'report.replaced';
            // Keep push copy free of sensitive medical values/PHI; route directly to the uploaded report.
            const title = isReplacement
              ? 'VITLOJAS – Updated Laboratory Report Ready'
              : 'VITLOJAS – Laboratory Report Ready';
            const message = isReplacement
              ? 'Your updated blood test report has been uploaded successfully. Tap here to view your report.'
              : 'Your blood test report has been uploaded successfully. Tap here to view your report.';
            const notifyResult = await this.notifyRecipient({
              eventId: event.eventId,
              userId: customerId,
              title,
              message,
              type: 'LAB_REPORT_READY',
              bookingId: p.bookingId ? String(p.bookingId) : undefined,
              actionLabel: 'View Report',
              actionUrl: `/my-reports?reportId=${reportId}`,
              extraData: {
                screen: 'MyLabReports',
                reportId,
                ...(p.bookingNumber ? { bookingNumber: String(p.bookingNumber) } : {}),
              },
              socketEvent: isReplacement ? 'report:replaced' : 'report:uploaded',
              socketPayload: {
                reportId,
                bookingId: p.bookingId || null,
                bookingNumber: p.bookingNumber || null,
                testName: p.testName || null,
                reportTitle: p.reportTitle || p.testName || null,
                version: p.version || 1,
                uploadedAt: p.uploadedAt || event.occurredAt,
              },
            });

            if (notificationConfig.mediaServiceUrl && notifyResult) {
              const deliveryStatus =
                notifyResult.tokenCount > 0 && notifyResult.enqueuedCount > 0
                  ? 'SENT'
                  : notifyResult.tokenCount > 0 && notifyResult.enqueuedCount === 0
                    ? 'FAILED'
                    : 'IN_APP_ONLY';
              await fetch(
                `${notificationConfig.mediaServiceUrl}/api/v1/reports/internal/${encodeURIComponent(reportId)}/delivery-status`,
                {
                  method: 'PATCH',
                  headers: {
                    'Content-Type': 'application/json',
                    'x-internal-service-secret': notificationConfig.internalServiceSecret,
                  },
                  body: JSON.stringify({ deliveryStatus }),
                }
              ).catch(() => {});
            }
          }
          break;
        }

        case 'directory.user.verified':
        case 'directory.user.rejected': {
          const targetUserId = String(p.userId || event.aggregateId || '');
          if (UUID_REGEX.test(targetUserId)) {
            const isVerified =
              event.eventType === 'directory.user.verified' ||
              String(p.verificationStatus || '').toUpperCase() === 'VERIFIED';
            const resolvedStatus = isVerified ? 'VERIFIED' : 'REJECTED';
            await this.notifyRecipient({
              eventId: event.eventId,
              userId: targetUserId,
              title: isVerified ? 'Account Verified!' : 'Verification Update',
              message: isVerified
                ? 'Your healthcare partner profile has been verified by Admin. You can now go online and accept requests.'
                : `Your account verification was declined${p.rejectionReason ? `: ${p.rejectionReason}` : '.'}`,
              type: isVerified ? 'ACCOUNT_VERIFIED' : 'ACCOUNT_REJECTED',
              socketEvent: 'user:verification_updated',
              socketPayload: {
                userId: targetUserId,
                role: p.role,
                verificationStatus: resolvedStatus,
                rejectionReason: p.rejectionReason || null,
              },
            });
          }
          break;
        }

        default:
          if (p.userId && UUID_REGEX.test(String(p.userId)) && p.title && p.message) {
            await this.notifyRecipient({
              eventId: event.eventId,
              userId: String(p.userId),
              title: String(p.title),
              message: String(p.message),
              type: String(event.eventType).toUpperCase().replace(/\./g, '_'),
              bookingId: p.bookingId,
            });
          }
          break;
      }

      if (this.redisConnected && this.idempotencyStore) {
        await this.idempotencyStore.markDone(scope, event.eventId);
      }
      return { processed: true };
    } catch (err) {
      if (this.redisConnected && this.idempotencyStore) {
        await this.idempotencyStore.release(scope, event.eventId).catch(() => {});
      }
      throw err;
    }
  }

  async startRabbitConsumer(rabbit: RabbitMqClient) {
    await rabbit.consumeWithRetryAndDlq({
      queueName: 'q.notification.events',
      retryExchange: 'vitlojas.retry',
      retryRoutingKey: 'retry.q.notification.events',
      dlxExchange: 'vitlojas.dlx',
      dlqRoutingKey: 'dlq.q.notification.events',
      maxRetries: 3,
      handler: async (evt) => {
        await this.handleEvent(evt);
      },
    });
  }
}
