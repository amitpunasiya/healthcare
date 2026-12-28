import { PrismaClient } from '@prisma/client';
import { OutboxRelay, RabbitMqClient, startMessagingWithRetry } from '@vitlojas/shared-messaging';
import { createComplianceApp } from './app';
import { complianceConfig } from './config';
import { AuditEventConsumer } from './services/auditEventConsumer';

async function bootstrap() {
  const prisma = new PrismaClient({
    datasources: { db: { url: complianceConfig.databaseUrl } },
  });

  const auditConsumer = new AuditEventConsumer(prisma, complianceConfig.redisUrl);
  await auditConsumer.connectRedis();

  const rabbit = new RabbitMqClient({ url: complianceConfig.rabbitmqUrl });
  let outboxRelay: OutboxRelay | null = null;
  const retryHandle = startMessagingWithRetry({
    serviceName: 'compliance-support-service',
    wire: async () => {
      await rabbit.connect();
      await auditConsumer.startRabbitConsumer(rabbit);
      if (!outboxRelay) {
        outboxRelay = new OutboxRelay({
          databaseUrl: complianceConfig.databaseUrl,
          producerName: 'compliance-support-service',
          rabbitClient: rabbit,
        });
      }
      await outboxRelay.start();
    },
  });

  const app = createComplianceApp({ prisma });
  const server = app.listen(complianceConfig.port, () => {
    console.log(`[compliance-support-service] Listening on port ${complianceConfig.port}`);
  });

  const shutdown = async () => {
    retryHandle.stop();
    server.close();
    await outboxRelay?.stop();
    await auditConsumer.disconnectRedis();
    await rabbit.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[compliance-support-service] Fatal startup error:', err);
  process.exit(1);
});
