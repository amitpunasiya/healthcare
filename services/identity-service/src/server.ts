import { MessagingRetryHandle, OutboxRelay, RabbitMqClient, startMessagingWithRetry } from '@vitlojas/shared-messaging';
import { createIdentityApp } from './app';
import { identityConfig, validateIdentityProductionConfig } from './config';

async function start() {
  validateIdentityProductionConfig();
  const { app, prisma, redis } = createIdentityApp();

  await redis.connect().catch((err) => {
    console.warn(`[${identityConfig.serviceName}] Redis degraded startup mode:`, err?.message || err);
  });

  let outboxRelay: OutboxRelay | null = null;
  let rabbit: RabbitMqClient | null = null;
  let retryHandle: MessagingRetryHandle | null = null;
  if (identityConfig.rabbitmqUrl) {
    rabbit = new RabbitMqClient({ url: identityConfig.rabbitmqUrl });
    retryHandle = startMessagingWithRetry({
      serviceName: identityConfig.serviceName,
      wire: async () => {
        await rabbit!.connect();
        if (!outboxRelay) {
          outboxRelay = new OutboxRelay({
            databaseUrl: identityConfig.databaseUrl,
            producerName: identityConfig.serviceName,
            rabbitClient: rabbit!,
          });
        }
        outboxRelay.start();
      },
    });
  }

  const server = app.listen(identityConfig.port, '0.0.0.0', () => {
    console.log(`[${identityConfig.serviceName}] Listening on http://0.0.0.0:${identityConfig.port}`);
  });

  const shutdown = async () => {
    retryHandle?.stop();
    if (outboxRelay) await outboxRelay.stop();
    if (rabbit) await rabbit.close();
    await redis.disconnect();
    await prisma.$disconnect();
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

if (require.main === module) {
  start().catch((err) => {
    console.error('[identity-service fatal]:', err);
    process.exit(1);
  });
}
