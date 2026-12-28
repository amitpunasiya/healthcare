import http, { IncomingMessage } from 'http';
import https from 'https';
import { Duplex } from 'stream';
import { URL } from 'url';
import { NextFunction, Response } from 'express';
import { ZodTypeAny } from 'zod';
import { GatewayConfig } from '../config';
import { GatewayRequest } from '../middlewares/security';

export function validateBody(schema: ZodTypeAny) {
  return (req: GatewayRequest, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        requestId: req.requestId,
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Request validation failed.',
        details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    return next();
  };
}

/**
 * Streams HTTP requests verbatim (preserving multipart/form-data boundaries, raw webhook bytes, and binary file streams)
 * to the target domain microservice, injecting verified identity context headers signed by INTERNAL_SERVICE_SECRET.
 */
export function forwardToService(targetBaseUrl: string, cfg: GatewayConfig) {
  return (req: GatewayRequest, res: Response) => {
    const parsedTarget = new URL(req.originalUrl, targetBaseUrl);
    const isHttps = parsedTarget.protocol === 'https:';
    const transport = isHttps ? https : http;

    const outgoingHeaders: Record<string, string | string[] | undefined> = {
      ...req.headers,
      host: parsedTarget.host,
      'x-request-id': req.requestId || '',
      'x-internal-service-secret': cfg.internalServiceSecret,
      'x-forwarded-host': req.headers.host || '',
      'x-forwarded-proto': req.protocol,
    };

    if (req.user) {
      outgoingHeaders['x-user-id'] = req.user.id;
      outgoingHeaders['x-user-role'] = req.user.role;
      outgoingHeaders['x-user-email'] = req.user.email;
      if (req.user.carePulseId) outgoingHeaders['x-carepulse-id'] = req.user.carePulseId;
      if (req.user.scope) outgoingHeaders['x-token-scope'] = req.user.scope;
    }

    const proxyReq = transport.request(
      {
        hostname: parsedTarget.hostname,
        port: parsedTarget.port || (isHttps ? 443 : 80),
        path: `${parsedTarget.pathname}${parsedTarget.search}`,
        method: req.method,
        headers: outgoingHeaders,
        timeout: cfg.proxyTimeoutMs,
      },
      (proxyRes) => {
        if (res.headersSent) return;
        const headersCopy = { ...proxyRes.headers };
        if (req.requestId) headersCopy['x-request-id'] = req.requestId;
        res.writeHead(proxyRes.statusCode || 502, headersCopy);
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('timeout', () => {
      proxyReq.destroy(new Error('Upstream service timed out'));
    });

    proxyReq.on('error', (err) => {
      if (res.headersSent) return;
      res.status(502).json({
        success: false,
        requestId: req.requestId,
        error: 'BAD_GATEWAY',
        message: 'Upstream domain service unavailable.',
        detail: cfg.nodeEnv === 'production' ? undefined : err.message,
      });
    });

    req.pipe(proxyReq);
  };
}

/**
 * Proxies WebSocket upgrade handshakes (e.g. /socket.io/*) through API Gateway
 * to notification-realtime-service without buffering or altering Socket.IO frames.
 */
export function attachSocketUpgradeProxy(server: http.Server, cfg: GatewayConfig, targetBaseUrl = cfg.services.notification) {
  server.on('upgrade', (req: IncomingMessage, clientSocket: Duplex, head: Buffer) => {
    const reqUrl = req.url || '';
    if (!reqUrl.startsWith('/socket.io')) {
      clientSocket.destroy();
      return;
    }

    const parsedTarget = new URL(reqUrl, targetBaseUrl);
    const isHttps = parsedTarget.protocol === 'https:';
    const transport = isHttps ? https : http;

    const outgoingHeaders: Record<string, string | string[] | undefined> = {
      ...req.headers,
      host: parsedTarget.host,
      'x-internal-service-secret': cfg.internalServiceSecret,
      'x-forwarded-host': req.headers.host || '',
    };

    const proxyReq = transport.request({
      hostname: parsedTarget.hostname,
      port: parsedTarget.port || (isHttps ? 443 : 80),
      path: `${parsedTarget.pathname}${parsedTarget.search}`,
      method: req.method || 'GET',
      headers: outgoingHeaders,
    });

    proxyReq.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
      const statusLine = `HTTP/${proxyRes.httpVersion || '1.1'} ${proxyRes.statusCode || 101} ${proxyRes.statusMessage || 'Switching Protocols'}\r\n`;
      let rawHeaders = '';
      for (let i = 0; i < proxyRes.rawHeaders.length; i += 2) {
        rawHeaders += `${proxyRes.rawHeaders[i]}: ${proxyRes.rawHeaders[i + 1]}\r\n`;
      }
      clientSocket.write(`${statusLine}${rawHeaders}\r\n`);
      if (proxyHead && proxyHead.length > 0) clientSocket.write(proxyHead);
      if (head && head.length > 0) proxySocket.write(head);

      proxySocket.pipe(clientSocket);
      clientSocket.pipe(proxySocket);

      proxySocket.on('error', () => clientSocket.destroy());
      clientSocket.on('error', () => proxySocket.destroy());
    });

    proxyReq.on('response', (proxyRes) => {
      const lines = [`HTTP/1.1 ${proxyRes.statusCode || 502} ${proxyRes.statusMessage || 'Bad Gateway'}\r\n\r\n`];
      clientSocket.write(lines.join(''));
      proxyRes.pipe(clientSocket);
    });

    proxyReq.on('error', () => {
      clientSocket.destroy();
    });

    proxyReq.end();
  });
}
