import { createGatewayApp } from './app';
import { attachSocketUpgradeProxy } from './proxy/httpProxy';

async function start() {
  const { app, redis, config } = createGatewayApp();
  await redis.connect().catch((err) => {
    console.warn('[API Gateway] Starting with Redis fallback:', err?.message || err);
  });

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[API Gateway] Listening on http://0.0.0.0:${config.port}`);
  });
  attachSocketUpgradeProxy(server, config);

  const shutdown = async () => {
    await redis.disconnect();
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

if (require.main === module) {
  start().catch((err) => {
    console.error('[API Gateway Fatal]:', err);
    process.exit(1);
  });
}
