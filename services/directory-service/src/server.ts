import {
  MessagingRetryHandle,
  OutboxRelay,
  RabbitMqClient,
  startMessagingWithRetry,
} from '@vitlojas/shared-messaging';
import { createDirectoryApp } from './app';
import { directoryConfig } from './config';

async function bootstrap() {
  const { app, prisma, identitySync } = createDirectoryApp();
  await identitySync.connectRedis();

  let relay: OutboxRelay | null = null;
  let rabbit: RabbitMqClient | null = null;
  let retryHandle: MessagingRetryHandle | null = null;
  if (directoryConfig.rabbitmqUrl) {
    rabbit = new RabbitMqClient({ url: directoryConfig.rabbitmqUrl });
    retryHandle = startMessagingWithRetry({
      serviceName: directoryConfig.serviceName,
      wire: async () => {
        await rabbit!.getChannel();
        await identitySync.startRabbitConsumer(rabbit!);
        if (!relay) {
          relay = new OutboxRelay({
            databaseUrl: directoryConfig.databaseUrl,
            producerName: directoryConfig.serviceName,
            rabbitClient: rabbit!,
          });
        }
        relay.start();
      },
    });
  }

  const server = app.listen(directoryConfig.port, '0.0.0.0', () => {
    console.log(`[${directoryConfig.serviceName}] Listening on http://0.0.0.0:${directoryConfig.port}`);
  });

  const shutdown = async () => {
    retryHandle?.stop();
    await relay?.stop().catch(() => {});
    await rabbit?.close().catch(() => {});
    await identitySync.disconnectRedis().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[directory-service] Fatal startup error:', err);
  process.exit(1);
});
