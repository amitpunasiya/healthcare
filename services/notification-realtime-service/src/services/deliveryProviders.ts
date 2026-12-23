import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { DeliveryChannel, DeliveryStatus, PrismaClient, PushTokenType } from '@prisma/client';
import { Job, Queue, Worker } from 'bullmq';
import { cert, getApps, initializeApp, App } from 'firebase-admin/app';
import { getMessaging, Messaging } from 'firebase-admin/messaging';
import IORedis from 'ioredis';
import { notificationConfig } from '../config';

export interface NotificationDispatchJobData {
  idempotencyKey: string;
  userId?: string;
  channel: DeliveryChannel;
  recipient: string;
  title?: string;
  message: string;
  html?: string;
  data?: Record<string, any>;
}

export interface EmailSendResult {
  status: DeliveryStatus;
  providerMsgId?: string;
  errorMessage?: string;
}

export interface PushSendResult {
  status: DeliveryStatus;
  providerMsgId?: string;
  invalidToken?: boolean;
  errorMessage?: string;
}

export interface EmailTransport {
  sendEmail(params: { to: string; subject: string; text: string; html?: string }): Promise<EmailSendResult>;
}

export interface PushTransport {
  sendPush(params: { token: string; title: string; body: string; data?: Record<string, any> }): Promise<PushSendResult>;
}

export function detectPushChannel(token: string, tokenType?: PushTokenType | string | null): DeliveryChannel {
  if (tokenType === PushTokenType.EXPO || tokenType === 'EXPO') {
    if (token.startsWith('ExponentPushToken') || token.startsWith('ExpoPushToken')) {
      return DeliveryChannel.EXPO_PUSH;
    }
  }
  if (token.startsWith('ExponentPushToken') || token.startsWith('ExpoPushToken')) {
    return DeliveryChannel.EXPO_PUSH;
  }
  return DeliveryChannel.FCM_PUSH;
}

export class AwsSesEmailTransport implements EmailTransport {
  private client: SESClient | null = null;

  private getClient(): SESClient {
    if (this.client) return this.client;
    if (!notificationConfig.sesRegion || !notificationConfig.sesAccessKeyId || !notificationConfig.sesSecretAccessKey) {
      throw new Error('AWS SES credentials (AWS_SES_REGION, AWS_SES_ACCESS_KEY_ID, AWS_SES_SECRET_ACCESS_KEY) are not configured.');
    }
    this.client = new SESClient({
      region: notificationConfig.sesRegion,
      credentials: {
        accessKeyId: notificationConfig.sesAccessKeyId,
        secretAccessKey: notificationConfig.sesSecretAccessKey,
      },
    });
    return this.client;
  }

  async sendEmail(params: { to: string; subject: string; text: string; html?: string }): Promise<EmailSendResult> {
    if (!notificationConfig.sesEnabled) {
      console.info('[notification-realtime-service] Email skipped: SES delivery disabled (SES_ENABLED != true).');
      return { status: DeliveryStatus.SKIPPED, errorMessage: 'SES delivery disabled (SES_ENABLED != true)' };
    }
    if (!params.to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(params.to)) {
      return { status: DeliveryStatus.FAILED, errorMessage: 'Invalid recipient email address' };
    }
    const client = this.getClient();
    const cmd = new SendEmailCommand({
      Source: notificationConfig.sesFromEmail,
      Destination: { ToAddresses: [params.to] },
      Message: {
        Subject: { Data: params.subject, Charset: 'UTF-8' },
        Body: {
          Text: { Data: params.text, Charset: 'UTF-8' },
          ...(params.html ? { Html: { Data: params.html, Charset: 'UTF-8' } } : {}),
        },
      },
    });
    const resp = await client.send(cmd);
    return {
      status: DeliveryStatus.SENT,
      providerMsgId: resp.MessageId || 'aws-ses',
    };
  }
}

export class FirebaseFcmPushTransport implements PushTransport {
  private messaging: Messaging | null = null;

  private getMessaging(): Messaging {
    if (this.messaging) return this.messaging;
    if (!notificationConfig.firebaseProjectId || !notificationConfig.firebaseClientEmail || !notificationConfig.firebasePrivateKey) {
      throw new Error('Firebase Admin credentials (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) are not configured.');
    }
    let app: App;
    const existing = getApps().find((a) => a.name === 'vitlojas-fcm');
    if (existing) {
      app = existing;
    } else {
      app = initializeApp(
        {
          credential: cert({
            projectId: notificationConfig.firebaseProjectId,
            clientEmail: notificationConfig.firebaseClientEmail,
            privateKey: notificationConfig.firebasePrivateKey,
          }),
        },
        'vitlojas-fcm'
      );
    }
    this.messaging = getMessaging(app);
    return this.messaging;
  }

  async sendPush(params: { token: string; title: string; body: string; data?: Record<string, any> }): Promise<PushSendResult> {
    if (notificationConfig.nodeEnv === 'test' || process.env.DISABLE_EXTERNAL_PUSH === 'true') {
      return { status: DeliveryStatus.SKIPPED };
    }
    if (!notificationConfig.fcmEnabled) {
      console.info('[notification-realtime-service] FCM push skipped: Firebase push disabled (FCM_ENABLED != true).');
      return { status: DeliveryStatus.SKIPPED, errorMessage: 'FCM push disabled (FCM_ENABLED != true)' };
    }
    try {
      const fcm = this.getMessaging();
      const stringData: Record<string, string> = {};
      for (const [k, v] of Object.entries(params.data || {})) {
        if (v !== undefined && v !== null) stringData[k] = String(v);
      }
      const messageId = await fcm.send({
        token: params.token,
        notification: {
          title: params.title || 'Vitlojas Health',
          body: params.body,
        },
        data: stringData,
      });
      return { status: DeliveryStatus.SENT, providerMsgId: messageId };
    } catch (err: any) {
      const code = String(err?.code || '');
      const invalidToken =
        code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token' ||
        code === 'messaging/invalid-argument';
      if (invalidToken) {
        return {
          status: DeliveryStatus.FAILED,
          invalidToken: true,
          errorMessage: `Invalid FCM token (${code})`,
        };
      }
      throw err;
    }
  }
}

export class ExpoPushHttpTransport implements PushTransport {
  async sendPush(params: { token: string; title: string; body: string; data?: Record<string, any> }): Promise<PushSendResult> {
    if (!params.token.startsWith('ExponentPushToken') && !params.token.startsWith('ExpoPushToken')) {
      return { status: DeliveryStatus.SKIPPED };
    }
    if (notificationConfig.nodeEnv === 'test' || process.env.DISABLE_EXTERNAL_PUSH === 'true') {
      return { status: DeliveryStatus.SKIPPED };
    }
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (notificationConfig.expoAccessToken) {
      headers.Authorization = `Bearer ${notificationConfig.expoAccessToken}`;
    }
    const r = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        to: params.token,
        title: params.title || 'Vitlojas Health',
        body: params.body,
        sound: 'default',
        data: params.data || {},
      }),
    });
    if (!r.ok) throw new Error(`Expo Push HTTP ${r.status}`);
    const json: any = await r.json().catch(() => ({}));
    const ticket = Array.isArray(json?.data) ? json.data[0] : json?.data;
    if (ticket?.status === 'error') {
      const errDetail = String(ticket?.details?.error || ticket?.message || 'Expo ticket error');
      const invalidToken = errDetail === 'DeviceNotRegistered' || errDetail === 'InvalidCredentials';
      if (invalidToken) {
        return { status: DeliveryStatus.FAILED, invalidToken: true, errorMessage: errDetail };
      }
      throw new Error(`Expo Push failed: ${errDetail}`);
    }
    return { status: DeliveryStatus.SENT, providerMsgId: ticket?.id || 'expo' };
  }
}

let activeEmailTransport: EmailTransport = new AwsSesEmailTransport();
let activeFcmTransport: PushTransport = new FirebaseFcmPushTransport();
let activeExpoTransport: PushTransport = new ExpoPushHttpTransport();

export function setEmailTransport(transport: EmailTransport): void {
  activeEmailTransport = transport;
}
export function setFcmTransport(transport: PushTransport): void {
  activeFcmTransport = transport;
}
export function setExpoTransport(transport: PushTransport): void {
  activeExpoTransport = transport;
}

export class NotificationDeliveryService {
  private queue: Queue<NotificationDispatchJobData> | null = null;
  private worker: Worker<NotificationDispatchJobData> | null = null;
  private connection: IORedis | null = null;
  private queueName: string;

  constructor(
    private readonly prisma: PrismaClient,
    redisUrl = notificationConfig.redisUrl,
    queueName = 'vitlojas-notification-dispatch'
  ) {
    this.queueName = queueName;
    if (redisUrl) {
      this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: false });
      this.connection.on('error', () => {
        // handled cleanly via ping/state
      });
      this.queue = new Queue<NotificationDispatchJobData>(this.queueName, {
        connection: this.connection as any,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 500 },
          removeOnComplete: 200,
          removeOnFail: 200,
        },
      });
    }
  }

  startWorker(
    customTransport?: (job: NotificationDispatchJobData) => Promise<{ providerName: string; status: DeliveryStatus; providerMsgId?: string }>
  ) {
    if (!this.connection || this.worker) return;
    this.worker = new Worker<NotificationDispatchJobData>(
      this.queueName,
      async (job: Job<NotificationDispatchJobData>) => {
        await this.processDeliveryJob(job.data, job.attemptsMade + 1, customTransport);
      },
      { connection: this.connection.duplicate() as any, concurrency: 5 }
    );
  }

  async enqueue(jobData: NotificationDispatchJobData) {
    const existing = await this.prisma.notificationDeliveryLog.findUnique({
      where: { idempotencyKey: jobData.idempotencyKey },
    });
    if (
      existing &&
      (existing.status === DeliveryStatus.SENT ||
        existing.status === DeliveryStatus.DELIVERED ||
        existing.status === DeliveryStatus.SKIPPED)
    ) {
      return { queued: false, idempotent: true, log: existing };
    }

    await this.prisma.notificationDeliveryLog.upsert({
      where: { idempotencyKey: jobData.idempotencyKey },
      update: { status: DeliveryStatus.QUEUED },
      create: {
        idempotencyKey: jobData.idempotencyKey,
        userId: jobData.userId || null,
        recipient: jobData.recipient,
        channel: jobData.channel,
        providerName: this.resolveProviderName(jobData.channel),
        status: DeliveryStatus.QUEUED,
        payload: { title: jobData.title, message: jobData.message, ...(jobData.data || {}) },
      },
    });

    if (this.queue) {
      const safeJobId = jobData.idempotencyKey.replace(/:/g, '__');
      await this.queue.add(jobData.channel.toLowerCase(), jobData, { jobId: safeJobId });
    } else {
      await this.processDeliveryJob(jobData, 1);
    }

    return { queued: true };
  }

  private resolveProviderName(channel: DeliveryChannel): string {
    if (channel === DeliveryChannel.BLACKSMS) return 'BlackSMS';
    if (channel === DeliveryChannel.AMAZON_SES) return 'AmazonSES';
    if (channel === DeliveryChannel.EXPO_PUSH) return 'ExpoPush';
    if (channel === DeliveryChannel.FCM_PUSH) return 'FirebaseFCM';
    if (channel === DeliveryChannel.SOCKET) return 'SocketIO';
    return 'InApp';
  }

  private async deactivateInvalidToken(token: string) {
    if (!token) return;
    await this.prisma.deviceToken
      .updateMany({
        where: { token },
        data: { isActive: false },
      })
      .catch(() => {});
  }

  async processDeliveryJob(
    jobData: NotificationDispatchJobData,
    attemptNumber: number,
    customTransport?: (job: NotificationDispatchJobData) => Promise<{ providerName: string; status: DeliveryStatus; providerMsgId?: string }>
  ) {
    const providerName = this.resolveProviderName(jobData.channel);
    try {
      let status: DeliveryStatus = DeliveryStatus.SKIPPED;
      let providerMsgId: string | undefined;
      let errorMessage: string | null = null;

      if (customTransport) {
        const res = await customTransport(jobData);
        status = res.status;
        providerMsgId = res.providerMsgId;
      } else if (jobData.channel === DeliveryChannel.BLACKSMS) {
        if (!notificationConfig.blackSmsApiKey) {
          status = DeliveryStatus.SKIPPED;
        } else {
          const cleanBase = notificationConfig.blackSmsBaseUrl.trim().replace(/\/+$/, '');
          const templateId = notificationConfig.blackSmsTemplateId.trim();
          const endpoint = /\/(dlt-sms|quick-sms|sms)$/i.test(cleanBase)
            ? cleanBase
            : `${cleanBase.replace(/\/api(?:\/send)?$/i, '')}/${templateId ? 'dlt-sms' : 'sms'}`;
          const digits = String(jobData.recipient || '').replace(/\D/g, '');
          const numbers = digits.length >= 10 ? digits.slice(-10) : digits;
          const parsedRoute = notificationConfig.blackSmsRoute.trim()
            ? Number(notificationConfig.blackSmsRoute.trim())
            : NaN;
          const payload: Record<string, unknown> = templateId
            ? {
                sender_id: notificationConfig.blackSmsSenderId,
                message_id: templateId,
                numbers,
                variables_values: jobData.message,
              }
            : {
                sender_id: notificationConfig.blackSmsSenderId,
                variables_values: jobData.message,
                numbers,
              };
          if (Number.isInteger(parsedRoute) && parsedRoute >= 1 && parsedRoute <= 9) {
            payload.route = parsedRoute;
          }

          const r = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: notificationConfig.blackSmsApiKey,
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(10_000),
          });
          const rawText = await r.text().catch(() => '');
          let d: any = {};
          try {
            d = rawText ? JSON.parse(rawText) : {};
          } catch {
            d = {};
          }
          const explicitFail =
            d?.success === false ||
            d?.return === false ||
            String(d?.status || '').toLowerCase() === 'error' ||
            String(d?.status || '').toLowerCase() === 'false';
          if (!r.ok || explicitFail) {
            const msg = typeof d?.message === 'string' && d.message.trim() ? d.message.trim() : `HTTP ${r.status}`;
            throw new Error(`BlackSMS error: ${msg}`);
          }
          status = DeliveryStatus.SENT;
          providerMsgId = String(d?.message_id || d?.request_id || d?.id || 'blacksms');
        }
      } else if (jobData.channel === DeliveryChannel.AMAZON_SES) {
        const sesRes = await activeEmailTransport.sendEmail({
          to: jobData.recipient,
          subject: jobData.title || 'Vitlojas Health Notification',
          text: jobData.message,
          html: jobData.html,
        });
        status = sesRes.status;
        providerMsgId = sesRes.providerMsgId;
        errorMessage = sesRes.errorMessage || null;
      } else if (jobData.channel === DeliveryChannel.FCM_PUSH) {
        const fcmRes = await activeFcmTransport.sendPush({
          token: jobData.recipient,
          title: jobData.title || 'Vitlojas Health',
          body: jobData.message,
          data: jobData.data,
        });
        status = fcmRes.status;
        providerMsgId = fcmRes.providerMsgId;
        errorMessage = fcmRes.errorMessage || null;
        if (fcmRes.invalidToken) {
          await this.deactivateInvalidToken(jobData.recipient);
        }
      } else if (jobData.channel === DeliveryChannel.EXPO_PUSH) {
        const expoRes = await activeExpoTransport.sendPush({
          token: jobData.recipient,
          title: jobData.title || 'Vitlojas Health',
          body: jobData.message,
          data: jobData.data,
        });
        status = expoRes.status;
        providerMsgId = expoRes.providerMsgId;
        errorMessage = expoRes.errorMessage || null;
        if (expoRes.invalidToken) {
          await this.deactivateInvalidToken(jobData.recipient);
        }
      } else {
        status = DeliveryStatus.DELIVERED;
      }

      await this.prisma.notificationDeliveryLog.update({
        where: { idempotencyKey: jobData.idempotencyKey },
        data: {
          providerName,
          status,
          attempts: attemptNumber,
          providerMsgId: providerMsgId || null,
          errorMessage,
          sentAt: status === DeliveryStatus.SENT || status === DeliveryStatus.DELIVERED ? new Date() : null,
        },
      });
    } catch (err: any) {
      await this.prisma.notificationDeliveryLog.update({
        where: { idempotencyKey: jobData.idempotencyKey },
        data: {
          status: DeliveryStatus.FAILED,
          attempts: attemptNumber,
          errorMessage: String(err?.message || err).slice(0, 500),
        },
      });
      throw err;
    }
  }

  async close() {
    await this.worker?.close().catch(() => {});
    await this.queue?.close().catch(() => {});
    if (this.connection) {
      await this.connection.quit().catch(() => {});
    }
  }
}
