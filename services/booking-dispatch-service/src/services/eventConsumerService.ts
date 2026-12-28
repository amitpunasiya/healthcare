import { BookingStatus, PrismaClient } from '@prisma/client';
import { DomainEventEnvelope, RabbitMqClient, RedisIdempotencyStore } from '@vitlojas/shared-messaging';
import { createClient, RedisClientType } from 'redis';
import { bookingConfig } from '../config';
import { UUID_REGEX } from '../utils/bookingUtils';

export class BookingEventConsumer {
  private redisClient: RedisClientType | null = null;
  private redisConnected = false;
  private idempotencyStore: RedisIdempotencyStore | null = null;

  constructor(
    private readonly prisma: PrismaClient,
    redisUrl = bookingConfig.redisUrl
  ) {
    if (redisUrl) {
      this.redisClient = createClient({
        url: redisUrl,
        socket: { reconnectStrategy: (r) => (r > 2 ? false : 200) },
      });
      this.redisClient.on('error', () => {
        this.redisConnected = false;
      });
      this.redisClient.on('ready', () => {
        this.redisConnected = true;
      });
      this.idempotencyStore = new RedisIdempotencyStore(this.redisClient as any, 'vitlojas:idemp:booking');
    }
  }

  async connectRedis() {
    if (!this.redisClient || this.redisConnected) return;
    try {
      await this.redisClient.connect();
      this.redisConnected = true;
    } catch {
      this.redisConnected = false;
    }
  }

  async disconnectRedis() {
    if (!this.redisClient) return;
    try {
      if (this.redisConnected) await this.redisClient.quit();
    } catch {
      // swallow on shutdown
    }
    this.redisConnected = false;
  }

  async pingRedis(): Promise<boolean> {
    if (!this.redisClient || !this.redisConnected) return false;
    try {
      return (await this.redisClient.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  async handleEvent(event: DomainEventEnvelope<any>): Promise<{ processed: boolean; duplicate?: boolean }> {
    const scope = 'booking-consumer';
    if (this.redisConnected && this.idempotencyStore) {
      const claim = await this.idempotencyStore.claim(scope, event.eventId);
      if (claim === 'duplicate') return { processed: false, duplicate: true };
    }

    try {
      const p = event.payload || {};
      if (event.eventType === 'payment.verified' && UUID_REGEX.test(String(p.bookingId || ''))) {
        const booking = await this.prisma.booking.findUnique({ where: { id: String(p.bookingId) } });
        if (booking && booking.paymentStatus !== 'PAID') {
          let nextStatus = booking.status;
          if (booking.status === BookingStatus.COMPLETED || booking.status === BookingStatus.PAYMENT_PENDING || booking.status === BookingStatus.IN_PROGRESS) {
            nextStatus = BookingStatus.PAID;
          } else if (booking.status === BookingStatus.REQUESTED || booking.status === BookingStatus.PENDING) {
            nextStatus = BookingStatus.ACCEPTED;
          }
          await this.prisma.booking.update({
            where: { id: booking.id },
            data: {
              paymentStatus: 'PAID',
              status: nextStatus,
              gatewayOrderId: p.gatewayOrderId || booking.gatewayOrderId,
              gatewayPaymentId: p.gatewayPaymentId || booking.gatewayPaymentId,
              paidAt: p.paidAt ? new Date(p.paidAt) : new Date(),
              statusHistory: {
                create: {
                  status: nextStatus,
                  changedBy: booking.customerId,
                  notes: `Payment confirmed asynchronously via event (${event.eventType})`,
                },
              },
            },
          });
        }
      } else if (event.eventType === 'refund.processed' && UUID_REGEX.test(String(p.bookingId || ''))) {
        const booking = await this.prisma.booking.findUnique({ where: { id: String(p.bookingId) } });
        if (booking) {
          await this.prisma.booking.update({
            where: { id: booking.id },
            data: {
              paymentStatus: p.fullRefund === false ? 'PARTIALLY_REFUNDED' : 'REFUNDED',
            },
          });
        }
      } else if (
        (event.eventType === 'report.uploaded' || event.eventType === 'report.replaced') &&
        UUID_REGEX.test(String(p.bookingId || '')) &&
        UUID_REGEX.test(String(p.reportId || ''))
      ) {
        const booking = await this.prisma.booking.findUnique({ where: { id: String(p.bookingId) } });
        if (booking) {
          const prevList = Array.isArray(booking.digitalReportsSnapshot)
            ? (booking.digitalReportsSnapshot as Array<Record<string, any>>)
            : [];
          const replacedId = p.replacedFromReportId ? String(p.replacedFromReportId) : null;
          const filtered = prevList.filter(
            (entry) =>
              String(entry?.reportId || '') !== String(p.reportId) &&
              (!replacedId || String(entry?.reportId || '') !== replacedId)
          );
          filtered.push({
            reportId: String(p.reportId),
            bookingId: String(p.bookingId),
            serviceId: p.serviceId ? String(p.serviceId) : null,
            testName: String(p.testName || 'Diagnostic Report'),
            reportTitle: String(p.reportTitle || p.testName || 'Diagnostic Report'),
            fileName: String(p.fileName || ''),
            fileType: String(p.fileType || ''),
            version: Number(p.version || 1),
            uploadedAt: p.uploadedAt || event.occurredAt || new Date().toISOString(),
          });
          await this.prisma.booking.update({
            where: { id: booking.id },
            data: { digitalReportsSnapshot: filtered },
          });
        }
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
      queueName: 'q.booking.events',
      retryExchange: 'vitlojas.retry',
      retryRoutingKey: 'retry.q.booking.events',
      dlxExchange: 'vitlojas.dlx',
      dlqRoutingKey: 'dlq.q.booking.events',
      maxRetries: 3,
      handler: async (evt) => {
        await this.handleEvent(evt);
      },
    });
  }
}
