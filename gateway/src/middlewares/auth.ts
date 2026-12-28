import { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { GatewayConfig } from '../config';
import { GatewayRedisClient } from './rateLimiter';
import { GatewayRequest } from './security';

interface JwtPayload {
  id: string;
  role: string;
  email: string;
  carePulseId?: string | null;
  tokenVersion?: number;
  jti?: string;
  scope?: string;
}

const MEDIA_READ_ONLY_PATH_RE = /^\/api\/v1\/(?:reports\/[0-9a-f-]+\/(?:download|preview)|documents\/view\/[0-9a-f-]+)$/i;

export function createGatewayAuth(cfg: GatewayConfig, redis: GatewayRedisClient) {
  const verifyBearer = async (bearer: string) => {
    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(bearer, cfg.jwtSecret) as JwtPayload;
    } catch {
      return { ok: false as const, statusCode: 401, message: 'Invalid or expired session token.' };
    }

    if (!decoded?.id || !decoded?.role) {
      return { ok: false as const, statusCode: 401, message: 'Malformed authentication token.' };
    }

    // 1. Check Redis blacklist for single-session logout
    if (decoded.jti) {
      const revoked = await redis.get(`vitlojas:auth:blacklist:${decoded.jti}`);
      if (revoked === '1') {
        return { ok: false as const, statusCode: 401, message: 'Session has been logged out. Please login again.' };
      }
    }

    // 2. Check cached tokenVersion in Redis
    const tokenVer = typeof decoded.tokenVersion === 'number' ? decoded.tokenVersion : 0;
    const cachedVersion = await redis.get(`vitlojas:auth:token_version:${decoded.id}`);
    if (cachedVersion !== null) {
      if (tokenVer < Number(cachedVersion)) {
        return {
          ok: false as const,
          statusCode: 401,
          message: 'Session invalidated. You have logged out from all devices. Please login again.',
        };
      }
      return {
        ok: true as const,
        user: {
          id: decoded.id,
          role: String(decoded.role).toUpperCase(),
          email: decoded.email || '',
          carePulseId: decoded.carePulseId || null,
          tokenVersion: tokenVer,
          jti: decoded.jti || '',
          scope: decoded.scope,
        },
      };
    }

    // 3. Cache miss or Redis degraded: introspect against Identity Service (preserves tokenVersion & block status)
    try {
      const resp = await fetch(`${cfg.services.identity}/api/v1/auth/internal/introspect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-service-secret': cfg.internalServiceSecret,
        },
        body: JSON.stringify({ token: bearer }),
      });
      const json: any = await resp.json().catch(() => ({}));
      if (!resp.ok || !json?.active || !json?.user) {
        return {
          ok: false as const,
          statusCode: resp.status === 403 ? 403 : 401,
          message: json?.message || 'Session is no longer active.',
        };
      }
      return {
        ok: true as const,
        user: {
          id: String(json.user.id),
          role: String(json.user.role).toUpperCase(),
          email: String(json.user.email || ''),
          carePulseId: json.user.carePulseId || null,
          tokenVersion: Number(json.user.tokenVersion || 0),
          jti: String(json.user.jti || decoded.jti || ''),
          scope: decoded.scope,
        },
      };
    } catch {
      return { ok: false as const, statusCode: 503, message: 'Identity verification temporarily unavailable.' };
    }
  };

  const authenticate = async (req: GatewayRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    const queryToken = typeof req.query?.token === 'string' ? req.query.token : null;
    const token =
      (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null) || queryToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        requestId: req.requestId,
        error: 'UNAUTHORIZED',
        message: 'Authentication token is required.',
      });
    }

    const resAuth = await verifyBearer(token);
    if (!resAuth.ok) {
      return res.status(resAuth.statusCode).json({
        success: false,
        requestId: req.requestId,
        error: resAuth.statusCode === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        message: resAuth.message,
      });
    }

    const cleanPath = String(req.originalUrl || req.path || '').split('?')[0];
    if ((resAuth.user.scope === 'media_read' || queryToken) && (req.method !== 'GET' || !MEDIA_READ_ONLY_PATH_RE.test(cleanPath))) {
      return res.status(403).json({
        success: false,
        requestId: req.requestId,
        error: 'FORBIDDEN',
        message: 'View-only media token cannot access this endpoint.',
      });
    }

    req.user = resAuth.user;
    return next();
  };

  const optionalAuthenticate = async (req: GatewayRequest, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) return next();
    const resAuth = await verifyBearer(token);
    if (resAuth.ok) req.user = resAuth.user;
    return next();
  };

  const requireRoles = (...allowedRoles: string[]) => {
    const normalized = allowedRoles.map((r) => r.toUpperCase());
    return (req: GatewayRequest, res: Response, next: NextFunction) => {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          requestId: req.requestId,
          error: 'UNAUTHORIZED',
          message: 'Authentication required.',
        });
      }
      if (!normalized.includes(req.user.role.toUpperCase())) {
        return res.status(403).json({
          success: false,
          requestId: req.requestId,
          error: 'FORBIDDEN',
          message: `Access denied. Role '${req.user.role}' is not authorized for this resource.`,
        });
      }
      return next();
    };
  };

  return { authenticate, optionalAuthenticate, requireRoles };
}
