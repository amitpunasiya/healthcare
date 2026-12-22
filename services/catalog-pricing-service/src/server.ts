import { OutboxRelay, RabbitMqClient } from '@vitlojas/shared-messaging';
import { createCatalogApp } from './app';
import { catalogConfig } from './config';

async function bootstrap() {
  const { app, prisma, cache } = createCatalogApp();
  await cache.connect();

  let relay: OutboxRelay | null = null;
  let rabbit: RabbitMqClient | null = null;
  if (catalogConfig.rabbitmqUrl) {
    try {
      rabbit = new RabbitMqClient({ url: catalogConfig.rabbitmqUrl });
      await rabbit.getChannel();
      relay = new OutboxRelay({
        databaseUrl: catalogConfig.databaseUrl,
        producerName: catalogConfig.serviceName,
        rabbitClient: rabbit,
      });
      relay.start();
    } catch (err: any) {
      console.warn('[catalog-pricing-service] RabbitMQ outbox relay deferred:', err?.message);
    }
  }

  const server = app.listen(catalogConfig.port, '0.0.0.0', () => {
    console.log(`[${catalogConfig.serviceName}] Listening on http://0.0.0.0:${catalogConfig.port}`);
  });

  const shutdown = async () => {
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
