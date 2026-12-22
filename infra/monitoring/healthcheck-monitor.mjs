import net from 'node:net';
import { URL } from 'node:url';

const RABBIT_URL = process.env.RABBITMQ_MGMT_URL || 'http://127.0.0.1:15672';
const RABBIT_USER = process.env.RABBITMQ_DEFAULT_USER || 'vitlojas_rmq';
const RABBIT_PASS = process.env.RABBITMQ_DEFAULT_PASS || 'vitlojas_rmq_dev_pw';
const REDIS_URL = process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379';
const PG_HOST = process.env.POSTGRES_HOST || '127.0.0.1';
const PG_PORT = Number(process.env.POSTGRES_PORT || 5432);
const S3_HEALTH_URL = process.env.S3_HEALTH_URL || 'http://127.0.0.1:9000/health';
const ALERT_WEBHOOK_URL = (process.env.ALERT_WEBHOOK_URL || '').trim();

const SERVICE_ENDPOINTS = [
  { name: 'api-gateway', url: process.env.GATEWAY_HEALTH_URL || 'http://127.0.0.1:5000/api/v1/health' },
  { name: 'identity-service', url: 'http://127.0.0.1:4001/health' },
  { name: 'directory-service', url: 'http://127.0.0.1:4002/health' },
  { name: 'catalog-pricing-service', url: 'http://127.0.0.1:4003/health' },
  { name: 'booking-dispatch-service', url: 'http://127.0.0.1:4004/health' },
  { name: 'payment-ledger-service', url: 'http://127.0.0.1:4005/health' },
  { name: 'media-document-service', url: 'http://127.0.0.1:4006/health' },
  { name: 'notification-realtime-service', url: 'http://127.0.0.1:4007/health' },
  { name: 'compliance-support-service', url: 'http://127.0.0.1:4008/health' },
];

function checkTcpConnect(host, port, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port });
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error(`TCP timeout after ${timeoutMs}ms`));
    }, timeoutMs);
    sock.once('connect', () => {
      clearTimeout(timer);
      sock.end();
      resolve(true);
    });
    sock.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function checkRedisAuthPing(redisUrlStr, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(redisUrlStr);
    const host = parsed.hostname || '127.0.0.1';
    const port = Number(parsed.port || 6379);
    const password = decodeURIComponent(parsed.password || '');
    const sock = net.createConnection({ host, port });
    let data = '';
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error('Redis PING timeout'));
    }, timeoutMs);

    sock.once('connect', () => {
      const cmd = password
        ? `*2\r\n$4\r\nAUTH\r\n$${Buffer.byteLength(password)}\r\n${password}\r\n*1\r\n$4\r\nPING\r\n`
        : `*1\r\n$4\r\nPING\r\n`;
      sock.write(cmd);
    });
    sock.on('data', (chunk) => {
      data += chunk.toString('utf8');
      if (data.includes('+PONG')) {
        clearTimeout(timer);
        sock.end();
        resolve('PONG');
      } else if (data.includes('-ERR') || data.includes('-WRONGPASS') || data.includes('-NOAUTH')) {
        clearTimeout(timer);
        sock.end();
        reject(new Error(`Redis auth error: ${data.trim()}`));
      }
    });
    sock.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export async function sendAlert(alerts) {
  if (!ALERT_WEBHOOK_URL || alerts.length === 0) return;
  try {
    await fetch(ALERT_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'vitlojas-healthcheck-monitor',
        severity: 'CRITICAL',
        timestamp: new Date().toISOString(),
        alerts,
      }),
    });
  } catch (err) {
    console.error('[Monitor] Failed sending webhook alert:', err?.message || err);
  }
}

export async function runHealthMonitor({ fullStack = process.argv.includes('--full-stack') } = {}) {
  const alerts = [];
  const summary = {
    mode: fullStack ? 'full-stack' : 'infra-only',
    timestamp: new Date().toISOString(),
    postgres: 'unknown',
    redis: 'unknown',
    storage: 'unknown',
    rabbitmq: { ok: false, dlqMessages: 0, unconsumedAuditLag: 0, queues: 0 },
    services: [],
    alerts,
  };

  // 1. PostgreSQL TCP Listener Check
  try {
    await checkTcpConnect(PG_HOST, PG_PORT);
    summary.postgres = 'healthy';
  } catch (err) {
    summary.postgres = 'down';
    alerts.push({ component: 'postgres', message: `PostgreSQL unreachable: ${err?.message}` });
  }

  // 2. Redis Authenticated PING Check
  try {
    const pong = await checkRedisAuthPing(REDIS_URL);
    summary.redis = pong === 'PONG' ? 'healthy' : 'degraded';
  } catch (err) {
    summary.redis = 'down';
    alerts.push({ component: 'redis', message: `Redis check failed: ${err?.message}` });
  }

  // 3. Object Storage /health Check (RustFS dev or AWS S3 probe)
  if ((process.env.S3_ENDPOINT || '').includes('amazonaws.com')) {
    summary.storage = 'aws-s3-configured';
  } else {
    try {
      const s3Res = await fetch(S3_HEALTH_URL, { signal: AbortSignal.timeout(4000) });
      summary.storage = s3Res.ok ? 'healthy' : `http_${s3Res.status}`;
      if (!s3Res.ok) alerts.push({ component: 'storage', message: `RustFS health HTTP ${s3Res.status}` });
    } catch (err) {
      summary.storage = 'down';
      alerts.push({ component: 'storage', message: `RustFS health unreachable: ${err?.message}` });
    }
  }

  // 4. RabbitMQ Queues, DLQ Depth & Consumer Lag Check
  try {
    const auth = Buffer.from(`${RABBIT_USER}:${RABBIT_PASS}`).toString('base64');
    const qRes = await fetch(`${RABBIT_URL}/api/queues/%2F`, { headers: { Authorization: `Basic ${auth}` } });
    if (!qRes.ok) throw new Error(`HTTP ${qRes.status}`);
    const queues = await qRes.json();
    const dlqs = queues.filter((q) => String(q.name).startsWith('dlq.'));
    const dlqTotal = dlqs.reduce((acc, q) => acc + Number(q.messages || 0), 0);
    const auditQ = queues.find((q) => q.name === 'q.audit.events');
    const auditLag = Number(auditQ?.messages || 0);
    const auditConsumers = Number(auditQ?.consumers || 0);

    summary.rabbitmq = {
      ok: dlqTotal === 0 && (auditLag === 0 || auditConsumers > 0),
      dlqMessages: dlqTotal,
      unconsumedAuditLag: auditConsumers === 0 ? auditLag : 0,
      queues: queues.length,
    };

    if (dlqTotal > 0) {
      alerts.push({
        component: 'rabbitmq-dlq',
        message: `${dlqTotal} dead-letter messages detected across DLQ queues`,
        queues: dlqs.filter((q) => Number(q.messages || 0) > 0).map((q) => ({ name: q.name, messages: q.messages })),
      });
    }
    if (auditLag > 0 && auditConsumers === 0) {
      alerts.push({
        component: 'rabbitmq-audit',
        message: `q.audit.events has ${auditLag} queued messages with 0 active consumers`,
      });
    }
  } catch (err) {
    alerts.push({ component: 'rabbitmq', message: `RabbitMQ check failed: ${err?.message}` });
  }

  // 5. HTTP Microservice /health Checks (when --full-stack flag enabled)
  if (fullStack) {
    for (const svc of SERVICE_ENDPOINTS) {
      try {
        const res = await fetch(svc.url, { signal: AbortSignal.timeout(4000) });
        summary.services.push({ name: svc.name, status: res.status, healthy: res.ok });
        if (!res.ok) {
          alerts.push({ component: svc.name, message: `Health check failed with HTTP ${res.status}` });
        }
      } catch (err) {
        summary.services.push({ name: svc.name, status: 0, healthy: false, error: err?.message });
        alerts.push({ component: svc.name, message: `Service health unreachable: ${err?.message}` });
      }
    }
  }

  await sendAlert(alerts);
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

const invokedPath = process.argv[1] ? new URL(`file:///${process.argv[1].replace(/\\/g, '/').replace(/^\/+/, '')}`).href : '';
if (import.meta.url === invokedPath) {
  runHealthMonitor()
    .then((res) => {
      process.exitCode = res.alerts.length === 0 ? 0 : 1;
    })
    .catch((err) => {
      console.error('[HealthMonitor Fatal]:', err);
      process.exitCode = 1;
    });
}
