import { EntityRole, PaymentMethod, PaymentStatus, PrismaClient, RefundInitiator, RefundStatus } from '@prisma/client';
import { DomainEventEnvelope, RabbitMqClient, RedisIdempotencyStore, writeOutboxEvent } from '@vitlojas/shared-messaging';
import crypto from 'crypto';
import { createClient, RedisClientType } from 'redis';
import { paymentConfig } from '../config';
import { recordCompletedBookingSettlement, toNum } from './cashSettlementService';
import { UUID_REGEX } from '../utils/paymentUtils';

export class PaymentEventConsumer {
  private redisClient: RedisClientType | null = null;
  private redisConnected = false;
  private idempotencyStore: RedisIdempotencyStore | null = null;

  constructor(
    private readonly prisma: PrismaClient,
    redisUrl = paymentConfig.redisUrl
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
      this.idempotencyStore = new RedisIdempotencyStore(this.redisClient as any, 'vitlojas:idemp:payment');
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
      // ignore on close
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
    const scope = 'payment-consumer';
    if (this.redisConnected && this.idempotencyStore) {
      const claim = await this.idempotencyStore.claim(scope, event.eventId);
      if (claim === 'duplicate') return { processed: false, duplicate: true };
    }

    try {
      const p = event.payload || {};
      if (event.eventType === 'booking.completed' && UUID_REGEX.test(String(p.bookingId || ''))) {
        const entityUserId = String(p.providerId || p.customerId || '');
        if (UUID_REGEX.test(entityUserId)) {
          await recordCompletedBookingSettlement(this.prisma, {
            bookingId: String(p.bookingId),
            customerId: p.customerId && UUID_REGEX.test(String(p.customerId)) ? String(p.customerId) : undefined,
            entityUserId,
            entityRole: p.labId ? EntityRole.LAB : EntityRole.PROVIDER,
            grossAmount: toNum(p.totalAmount),
            platformCommission: toNum(p.platformCommission),
            providerAmount: toNum(p.providerAmount),
            paymentMethod: String(p.paymentMethod || '').toUpperCase() === 'CASH' ? PaymentMethod.CASH : PaymentMethod.RAZORPAY,
            cashCollected: Boolean(p.cashCollected) || String(p.paymentMethod || '').toUpperCase() === 'CASH',
            paidAt: p.paidAt || p.serviceCompletedAt || null,
          });
        }
      } else if (event.eventType === 'booking.cancelled' && UUID_REGEX.test(String(p.bookingId || ''))) {
        const bookingId = String(p.bookingId);
        const payment = await this.prisma.payment.findFirst({
          where: { bookingId, status: PaymentStatus.PAID },
          include: { refunds: true },
        });
        if (payment && (payment.refunds || []).length === 0 && !p.wasAcceptedBeforeCancel) {
          const refundCode = `RFD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          await this.prisma.$transaction(async (tx) => {
            await tx.refund.create({
              data: {
                refundId: refundCode,
                bookingId,
                paymentId: payment.id,
                customerId: payment.customerId,
                amount: payment.totalAmount,
                currency: payment.currency,
                status: RefundStatus.PROCESSED,
                reason: String(p.reason || 'Automatic refund on pre-acceptance cancellation'),
                initiatedBy: RefundInitiator.CUSTOMER,
                initiatedByUserId: String(p.cancelledBy || payment.customerId),
              },
            });
            await tx.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.REFUNDED } });
            await writeOutboxEvent(tx, {
              eventType: 'refund.processed',
              aggregateId: bookingId,
              payload: {
                bookingId,
                refundCode,
                customerId: payment.customerId,
                amount: toNum(payment.totalAmount),
                fullRefund: true,
              },
            });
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
      queueName: 'q.payment.events',
      retryExchange: 'vitlojas.retry',
      retryRoutingKey: 'retry.q.payment.events',
      dlxExchange: 'vitlojas.dlx',
      dlqRoutingKey: 'dlq.q.payment.events',
      maxRetries: 3,
      handler: async (evt) => {
        await this.handleEvent(evt);
      },
    });
  }
}
