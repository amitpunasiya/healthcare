import crypto from 'crypto';
import cors from 'cors';
import { NextFunction, Request, Response } from 'express';
import { GatewayConfig } from '../config';

export interface GatewayRequest extends Request {
  requestId?: string;
  user?: {
    id: string;
    role: string;
    email: string;
    carePulseId?: string | null;
    tokenVersion: number;
    jti: string;
    scope?: string;
  };
}

/**
 * Assigns X-Request-ID and strips untrusted client identity/internal headers before auth.
 */
export function requestContextMiddleware(req: GatewayRequest, res: Response, next: NextFunction) {
  delete req.headers['x-user-id'];
  delete req.headers['x-user-role'];
  delete req.headers['x-user-email'];
  delete req.headers['x-carepulse-id'];
  delete req.headers['x-token-scope'];
  delete req.headers['x-internal-service-secret'];

  const incoming = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
  const reqId = incoming && incoming.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(incoming) ? incoming : crypto.randomUUID();
  req.requestId = reqId;
  req.headers['x-request-id'] = reqId;
  res.setHeader('X-Request-ID', reqId);
  next();
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self)');
  next();
}

export function buildCorsMiddleware(cfg: GatewayConfig) {
  return cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (cfg.corsOrigins.includes(origin)) return callback(null, true);
      if (cfg.nodeEnv !== 'production') {
        const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin);
        if (isLocal) return callback(null, true);
      }
      const err: any = new Error('CORS origin denied.');
      err.statusCode = 403;
      return callback(err);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Accept',
      'Origin',
      'x-razorpay-signature',
      'X-Request-ID',
    ],
    exposedHeaders: ['X-Request-ID', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
    optionsSuccessStatus: 204,
  });
}
