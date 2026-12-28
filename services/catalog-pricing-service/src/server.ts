import { MessagingRetryHandle, OutboxRelay, RabbitMqClient, startMessagingWithRetry } from '@vitlojas/shared-messaging';
import { createCatalogApp } from './app';
import { catalogConfig } from './config';

async function bootstrap() {
  const { app, prisma, cache } = createCatalogApp();
  await cache.connect();

  let relay: OutboxRelay | null = null;
  let rabbit: RabbitMqClient | null = null;
  let retryHandle: MessagingRetryHandle | null = null;
  if (catalogConfig.rabbitmqUrl) {
    rabbit = new RabbitMqClient({ url: catalogConfig.rabbitmqUrl });
    retryHandle = startMessagingWithRetry({
      serviceName: catalogConfig.serviceName,
      wire: async () => {
        await rabbit!.getChannel();
        if (!relay) {
          relay = new OutboxRelay({
            databaseUrl: catalogConfig.databaseUrl,
            producerName: catalogConfig.serviceName,
            rabbitClient: rabbit!,
          });
        }
        relay.start();
      },
    });
  }

  const server = app.listen(catalogConfig.port, '0.0.0.0', () => {
    console.log(`[${catalogConfig.serviceName}] Listening on http://0.0.0.0:${catalogConfig.port}`);
  });

  const shutdown = async () => {
    retryHandle?.stop();
    await relay?.stop().catch(() => {});
    await rabbit?.close().catch(() => {});
    await cache.disconnect().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[catalog-pricing-service] Fatal startup error:', err);
  process.exit(1);
});
