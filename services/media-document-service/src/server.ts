import { createMediaApp } from './app';
import { mediaConfig } from './config';

async function start() {
  const { app, prisma } = createMediaApp();

  const server = app.listen(mediaConfig.port, '0.0.0.0', () => {
    console.log(`[${mediaConfig.serviceName}] Listening on http://0.0.0.0:${mediaConfig.port}`);
  });

  const shutdown = async () => {
    await prisma.$disconnect();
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
