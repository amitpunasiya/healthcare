import { OutboxRelay, RabbitMqClient } from '@vitlojas/shared-messaging';
import { createDirectoryApp } from './app';
import { directoryConfig } from './config';

async function bootstrap() {
  const { app, prisma, identitySync } = createDirectoryApp();
  await identitySync.connectRedis();

  let relay: OutboxRelay | null = null;
  let rabbit: RabbitMqClient | null = null;
  if (directoryConfig.rabbitmqUrl) {
    try {
      rabbit = new RabbitMqClient({ url: directoryConfig.rabbitmqUrl });
      await rabbit.getChannel();
      await identitySync.startRabbitConsumer(rabbit);
      relay = new OutboxRelay({
        databaseUrl: directoryConfig.databaseUrl,
        producerName: directoryConfig.serviceName,
        rabbitClient: rabbit,
      });
      relay.start();
    } catch (err: any) {
      console.warn('[directory-service] RabbitMQ wiring deferred:', err?.message);
    }
  }

  const server = app.listen(directoryConfig.port, '0.0.0.0', () => {
    console.log(`[${directoryConfig.serviceName}] Listening on http://0.0.0.0:${directoryConfig.port}`);
  });

  const shutdown = async () => {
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
