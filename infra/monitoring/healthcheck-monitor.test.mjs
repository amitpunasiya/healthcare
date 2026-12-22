import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { sendAlert } from './healthcheck-monitor.mjs';

test('sendAlert posts structured CRITICAL webhook payload without crashing on down targets', async () => {
  const received = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString('utf8');
    });
    req.on('end', () => {
      received.push(JSON.parse(body));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    // Re-import with ALERT_WEBHOOK_URL set for live alert POST verification
    process.env.ALERT_WEBHOOK_URL = `http://127.0.0.1:${port}/alert`;
    const mod = await import(`./healthcheck-monitor.mjs?test=${Date.now()}`);
    await mod.sendAlert([
      { component: 'rabbitmq-dlq', message: '1 dead-letter message detected' },
      { component: 'booking-dispatch-service', message: 'Health check failed with HTTP 503' },
    ]);

    assert.equal(received.length, 1);
    assert.equal(received[0].source, 'vitlojas-healthcheck-monitor');
    assert.equal(received[0].severity, 'CRITICAL');
    assert.equal(received[0].alerts.length, 2);
  } finally {
    delete process.env.ALERT_WEBHOOK_URL;
    server.close();
  }
});

test('sendAlert is a safe no-op when ALERT_WEBHOOK_URL is unset and alerts list is empty', async () => {
  await sendAlert([]);
});
