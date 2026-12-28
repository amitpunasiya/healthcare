import amqp, { ChannelModel, ConfirmChannel, ConsumeMessage } from 'amqplib';
import { v4 as uuidv4 } from 'uuid';
import { ConsumerRetryOptions, DomainEventEnvelope, PermanentEventError } from './types';

export interface RabbitMqConfig {
  url: string;
  eventsExchange?: string;
  retryExchange?: string;
  dlxExchange?: string;
}

/**
 * Computes exponential backoff delay in milliseconds for retry attempt >= 1.
 */
export function computeBackoffMs(retryAttempt: number, baseDelayMs = 1000, maxDelayMs = 15000): number {
  const safeAttempt = Math.max(1, retryAttempt);
  const exp = baseDelayMs * Math.pow(2, safeAttempt - 1);
  return Math.min(maxDelayMs, Math.max(1, Math.floor(exp)));
}

export class RabbitMqClient {
  private connection: ChannelModel | null = null;
  private channel: ConfirmChannel | null = null;
  private readonly eventsExchange: string;
  private readonly retryExchange: string;
  private readonly dlxExchange: string;

  constructor(private readonly config: RabbitMqConfig) {
    this.eventsExchange = config.eventsExchange || process.env.RABBITMQ_EXCHANGE || 'vitlojas.events';
    this.retryExchange = config.retryExchange || process.env.RABBITMQ_RETRY_EXCHANGE || 'vitlojas.retry';
    this.dlxExchange = config.dlxExchange || process.env.RABBITMQ_DLX || 'vitlojas.dlx';
  }

  async connect(): Promise<ConfirmChannel> {
    if (this.channel) return this.channel;
    const conn = await amqp.connect(this.config.url);
    conn.on('close', () => {
      this.connection = null;
      this.channel = null;
    });
    conn.on('error', (err) => {
      console.error('[RabbitMQ] Connection error:', err?.message || err);
    });
    const ch = await conn.createConfirmChannel();
    ch.on('close', () => {
      if (this.channel === ch) this.channel = null;
    });
    ch.on('error', (err) => {
      console.error('[RabbitMQ] Channel error:', err?.message || err);
      if (this.channel === ch) this.channel = null;
    });
    await ch.assertExchange(this.eventsExchange, 'topic', { durable: true });
    await ch.assertExchange(this.retryExchange, 'direct', { durable: true });
    await ch.assertExchange(this.dlxExchange, 'topic', { durable: true });
    this.connection = conn;
    this.channel = ch;
    return ch;
  }

  async getChannel(): Promise<ConfirmChannel> {
    return this.connect();
  }

  /**
   * Publishes a persistent domain event to the topic exchange and waits for broker confirmation.
   */
  async publishEvent<TPayload = Record<string, unknown>>(
    event: Partial<DomainEventEnvelope<TPayload>> & Pick<DomainEventEnvelope<TPayload>, 'eventType' | 'aggregateId' | 'producer' | 'payload'>,
    routingKey = event.eventType
  ): Promise<string> {
    const ch = await this.connect();
    const eventId = event.eventId || uuidv4();
    const envelope: DomainEventEnvelope<TPayload> = {
      eventId,
      eventType: event.eventType,
      aggregateId: event.aggregateId,
      producer: event.producer,
      occurredAt: event.occurredAt || new Date().toISOString(),
      payload: event.payload,
    };

    const body = Buffer.from(JSON.stringify(envelope), 'utf8');
    await new Promise<void>((resolve, reject) => {
      ch.publish(
        this.eventsExchange,
        routingKey,
        body,
        {
          persistent: true,
          contentType: 'application/json',
          messageId: eventId,
          timestamp: Date.now(),
          headers: {
            'x-event-id': eventId,
            'x-event-type': envelope.eventType,
            'x-producer': envelope.producer,
            'x-retry-count': 0,
          },
        },
        (err) => {
          if (err) return reject(err);
          resolve();
        }
      );
    });

    return eventId;
  }

  /**
   * Consumes from a durable queue with idempotent deduplication, exponential-backoff retry routing,
   * and Dead-Letter Queue publishing on permanent errors or retry exhaustion.
   */
  async consumeWithRetryAndDlq<TPayload = Record<string, unknown>>(
    opts: ConsumerRetryOptions<TPayload>
  ): Promise<{ consumerTag: string }> {
    const ch = await this.connect();
    await ch.prefetch(opts.prefetch ?? 10);

    const retryExchange = opts.retryExchange || this.retryExchange;
    const retryRoutingKey = opts.retryRoutingKey || `retry.${opts.queueName}`;
    const dlxExchange = opts.dlxExchange || this.dlxExchange;
    const dlqRoutingKey = opts.dlqRoutingKey || `dlq.${opts.queueName}`;
    const maxRetries = opts.maxRetries ?? 3;
    const baseDelayMs = opts.baseDelayMs ?? 1000;
    const maxDelayMs = opts.maxDelayMs ?? 15000;

    const { consumerTag } = await ch.consume(opts.queueName, async (msg: ConsumeMessage | null) => {
      if (!msg) return;

      const headers = (msg.properties.headers || {}) as Record<string, any>;
      const retryCount = Number(headers['x-retry-count'] || 0);

      let envelope: DomainEventEnvelope<TPayload>;
      try {
        envelope = JSON.parse(msg.content.toString('utf8'));
      } catch (parseErr: any) {
        await this.publishToDlq(ch, dlxExchange, dlqRoutingKey, msg, retryCount, `Invalid JSON: ${parseErr?.message}`);
        ch.ack(msg);
        return;
      }

      const eventId = envelope.eventId || msg.properties.messageId || '';

      if (opts.idempotencyStore && eventId) {
        const claimStatus = await opts.idempotencyStore.claim(opts.queueName, eventId);
        if (claimStatus === 'duplicate') {
          ch.ack(msg);
          return;
        }
      }

      try {
        await opts.handler(envelope, {
          retryCount,
          routingKey: msg.fields.routingKey,
        });

        if (opts.idempotencyStore && eventId) {
          await opts.idempotencyStore.markDone(opts.queueName, eventId);
        }
        ch.ack(msg);
      } catch (err: any) {
        if (opts.idempotencyStore && eventId) {
          try {
            await opts.idempotencyStore.release(opts.queueName, eventId);
          } catch (releaseErr) {
            console.error('[RabbitMQ] Failed releasing idempotency lock:', releaseErr);
          }
        }

        const isPermanent = err instanceof PermanentEventError || (err && err.retryable === false);
        const nextRetry = retryCount + 1;

        if (isPermanent || nextRetry > maxRetries) {
          await this.publishToDlq(
            ch,
            dlxExchange,
            dlqRoutingKey,
            msg,
            retryCount,
            err?.message || 'Processing failed permanently'
          );
          ch.ack(msg);
          return;
        }

        const delayMs = computeBackoffMs(nextRetry, baseDelayMs, maxDelayMs);
        await new Promise<void>((resolve, reject) => {
          ch.publish(
            retryExchange,
            retryRoutingKey,
            msg.content,
            {
              persistent: true,
              contentType: msg.properties.contentType || 'application/json',
              messageId: msg.properties.messageId,
              expiration: String(delayMs),
              headers: {
                ...headers,
                'x-retry-count': nextRetry,
                'x-last-error': String(err?.message || 'Transient error').slice(0, 250),
                'x-retry-delay-ms': delayMs,
              },
            },
            (pubErr) => {
              if (pubErr) return reject(pubErr);
              resolve();
            }
          );
        });
        ch.ack(msg);
      }
    });

    return { consumerTag };
  }

  private async publishToDlq(
    ch: ConfirmChannel,
    dlxExchange: string,
    dlqRoutingKey: string,
    msg: ConsumeMessage,
    retryCount: number,
    errorReason: string
  ): Promise<void> {
    const headers = (msg.properties.headers || {}) as Record<string, any>;
    await new Promise<void>((resolve, reject) => {
      ch.publish(
        dlxExchange,
        dlqRoutingKey,
        msg.content,
        {
          persistent: true,
          contentType: msg.properties.contentType || 'application/json',
          messageId: msg.properties.messageId,
          headers: {
            ...headers,
            'x-retry-count': retryCount,
            'x-final-error': String(errorReason).slice(0, 500),
            'x-failed-at': new Date().toISOString(),
            'x-original-routing-key': msg.fields.routingKey,
          },
        },
        (err) => {
          if (err) return reject(err);
          resolve();
        }
      );
    });
  }

  async close(): Promise<void> {
    const ch = this.channel;
    const conn = this.connection;
    this.channel = null;
    this.connection = null;
    if (ch) {
      await ch.close().catch(() => {});
    }
    if (conn) {
      await conn.close().catch(() => {});
    }
  }
}

export interface MessagingRetryHandle {
  stop: () => void;
}

/**
 * Retries RabbitMQ consumer/outbox wiring in the background so transient startup races never leave
 * a microservice permanently disconnected from the message broker.
 */
export function startMessagingWithRetry(opts: {
  serviceName: string;
  wire: () => Promise<void>;
  retryDelayMs?: number;
}): MessagingRetryHandle {
  const delayMs = opts.retryDelayMs ?? 5000;
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  let attempts = 0;

  const attempt = async () => {
    if (stopped) return;
    attempts += 1;
    try {
      await opts.wire();
      if (attempts > 1) {
        console.log(`[${opts.serviceName}] RabbitMQ messaging connected after retry #${attempts}.`);
      }
    } catch (err: any) {
      if (stopped) return;
      console.warn(
        `[${opts.serviceName}] RabbitMQ wiring deferred (attempt ${attempts}, retrying in ${delayMs}ms):`,
        err?.message || err
      );
      timer = setTimeout(() => {
        timer = null;
        void attempt();
      }, delayMs);
    }
  };

  void attempt();

  return {
    stop: () => {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}
