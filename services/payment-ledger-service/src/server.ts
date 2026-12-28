import { PrismaClient } from '@prisma/client';
import { OutboxRelay, RabbitMqClient, startMessagingWithRetry } from '@vitlojas/shared-messaging';
import { createPaymentApp } from './app';
import { paymentConfig } from './config';
import { PaymentEventConsumer } from './services/paymentEventConsumer';
import { sweepOverdueCashSettlements } from './services/cashSettlementService';

async function bootstrap() {
  const prisma = new PrismaClient({
    datasources: { db: { url: paymentConfig.databaseUrl } },
  });
  const eventConsumer = new PaymentEventConsumer(prisma, paymentConfig.redisUrl);
  await eventConsumer.connectRedis();

  const rabbit = new RabbitMqClient({ url: paymentConfig.rabbitmqUrl });
  let outboxRelay: OutboxRelay | null = null;
  const retryHandle = startMessagingWithRetry({
    serviceName: 'payment-ledger-service',
    wire: async () => {
      await rabbit.connect();
      await eventConsumer.startRabbitConsumer(rabbit);
      if (!outboxRelay) {
        outboxRelay = new OutboxRelay({
          databaseUrl: paymentConfig.databaseUrl,
          producerName: 'payment-ledger-service',
          rabbitClient: rabbit,
        });
      }
      await outboxRelay.start();
    },
  });

  const sweeperTimer = setInterval(() => {
    sweepOverdueCashSettlements(prisma).catch((err) => {
      console.warn('[payment-ledger-service] Cash sweeper warning:', err?.message || err);
    });
  }, 60_000);

  const app = createPaymentApp({ prisma, eventConsumer });
  const server = app.listen(paymentConfig.port, () => {
    console.log(`[payment-ledger-service] Listening on port ${paymentConfig.port}`);
  });

  const shutdown = async () => {
    retryHandle.stop();
    clearInterval(sweeperTimer);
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
  console.error('[payment-ledger-service] Fatal startup error:', err);
  process.exit(1);
});
