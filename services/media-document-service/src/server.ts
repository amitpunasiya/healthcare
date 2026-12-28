import {
  MessagingRetryHandle,
  OutboxRelay,
  RabbitMqClient,
  startMessagingWithRetry,
} from '@vitlojas/shared-messaging';
import { createMediaApp } from './app';
import { mediaConfig } from './config';

async function start() {
  const { app, prisma } = createMediaApp();

  let relay: OutboxRelay | null = null;
  let rabbit: RabbitMqClient | null = null;
  let retryHandle: MessagingRetryHandle | null = null;

  if (mediaConfig.rabbitmqUrl) {
    rabbit = new RabbitMqClient({ url: mediaConfig.rabbitmqUrl });
    retryHandle = startMessagingWithRetry({
      serviceName: mediaConfig.serviceName,
      wire: async () => {
        await rabbit!.getChannel();
        if (!relay) {
          relay = new OutboxRelay({
            databaseUrl: mediaConfig.databaseUrl,
            producerName: mediaConfig.serviceName,
            rabbitClient: rabbit!,
          });
        }
        relay.start();
      },
    });
  }

  const server = app.listen(mediaConfig.port, '0.0.0.0', () => {
    console.log(`[${mediaConfig.serviceName}] Listening on http://0.0.0.0:${mediaConfig.port}`);
  });

  const shutdown = async () => {
    retryHandle?.stop();
    await relay?.stop().catch(() => {});
    await rabbit?.close().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

if (require.main === module) {
  start().catch((err) => {
    console.error('[media-document-service fatal]:', err);
    process.exit(1);
  });
}
