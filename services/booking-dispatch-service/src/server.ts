import { PrismaClient } from '@prisma/client';
import { OutboxRelay, RabbitMqClient, startMessagingWithRetry } from '@vitlojas/shared-messaging';
import { createBookingApp } from './app';
import { bookingConfig } from './config';
import { BookingEventConsumer } from './services/eventConsumerService';

async function bootstrap() {
  const prisma = new PrismaClient({
    datasources: { db: { url: bookingConfig.databaseUrl } },
  });
  const eventConsumer = new BookingEventConsumer(prisma, bookingConfig.redisUrl);
  await eventConsumer.connectRedis();

  const rabbit = new RabbitMqClient({ url: bookingConfig.rabbitmqUrl });
  let outboxRelay: OutboxRelay | null = null;
  const retryHandle = startMessagingWithRetry({
    serviceName: 'booking-dispatch-service',
    wire: async () => {
      await rabbit.connect();
      await eventConsumer.startRabbitConsumer(rabbit);
      if (!outboxRelay) {
        outboxRelay = new OutboxRelay({
          databaseUrl: bookingConfig.databaseUrl,
          producerName: 'booking-dispatch-service',
          rabbitClient: rabbit,
        });
      }
      await outboxRelay.start();
    },
  });

  const app = createBookingApp({ prisma, eventConsumer });
  const server = app.listen(bookingConfig.port, () => {
    console.log(`[booking-dispatch-service] Listening on port ${bookingConfig.port}`);
  });

  const shutdown = async () => {
    retryHandle.stop();
    server.close();
    await outboxRelay?.stop();
    await eventConsumer.disconnectRedis();
    await rabbit.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[booking-dispatch-service] Fatal startup error:', err);
  process.exit(1);
});
