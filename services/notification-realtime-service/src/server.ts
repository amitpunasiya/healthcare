import { PrismaClient } from '@prisma/client';
import { OutboxRelay, RabbitMqClient, startMessagingWithRetry } from '@vitlojas/shared-messaging';
import http from 'http';
import { createNotificationApp } from './app';
import { notificationConfig } from './config';
import { NotificationDeliveryService } from './services/deliveryProviders';
import { NotificationEventConsumer } from './services/notificationEventConsumer';
import { RealtimeSocketService } from './services/realtimeSocketService';

async function bootstrap() {
  const prisma = new PrismaClient({
    datasources: { db: { url: notificationConfig.databaseUrl } },
  });
  const delivery = new NotificationDeliveryService(prisma, notificationConfig.redisUrl);
  delivery.startWorker();

  const socketService = new RealtimeSocketService();
  const eventConsumer = new NotificationEventConsumer(prisma, delivery, socketService, notificationConfig.redisUrl);
  await eventConsumer.connectRedis();

  const app = createNotificationApp({ prisma, delivery, socketService, eventConsumer });
  const server = http.createServer(app);
  await socketService.attach(server, true);

  const rabbit = new RabbitMqClient({ url: notificationConfig.rabbitmqUrl });
  let outboxRelay: OutboxRelay | null = null;
  const retryHandle = startMessagingWithRetry({
    serviceName: 'notification-realtime-service',
    wire: async () => {
      await rabbit.connect();
      await eventConsumer.startRabbitConsumer(rabbit);
      if (!outboxRelay) {
        outboxRelay = new OutboxRelay({
          databaseUrl: notificationConfig.databaseUrl,
          producerName: 'notification-realtime-service',
          rabbitClient: rabbit,
        });
      }
      await outboxRelay.start();
    },
  });

  server.listen(notificationConfig.port, () => {
    console.log(`[notification-realtime-service] Listening on port ${notificationConfig.port}`);
  });

  const shutdown = async () => {
    retryHandle.stop();
    server.close();
    await outboxRelay?.stop();
    await eventConsumer.disconnectRedis();
    await rabbit.close();
    await socketService.close();
    await delivery.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[notification-realtime-service] Fatal startup error:', err);
  process.exit(1);
});
