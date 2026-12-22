import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { catalogConfig } from '../config';

export interface CatalogAuthRequest extends Request {
  user?: {
    id: string;
    role: string;
    email?: string;
    carePulseId?: string;
  };
  requestId?: string;
}

function timingSafeMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function resolveUserFromRequest(req: CatalogAuthRequest): CatalogAuthRequest['user'] | undefined {
  // 1. Trust Gateway-injected headers ONLY when x-internal-service-secret verifies
  const secretHeader = String(req.headers['x-internal-service-secret'] || '');
  const gwUserId = typeof req.headers['x-user-id'] === 'string' ? req.headers['x-user-id'].trim() : '';
  const gwRole = typeof req.headers['x-user-role'] === 'string' ? req.headers['x-user-role'].trim().toUpperCase() : '';

  if (secretHeader && timingSafeMatch(secretHeader, catalogConfig.internalServiceSecret) && gwUserId && gwRole) {
    return {
      id: gwUserId,
      role: gwRole,
      email: typeof req.headers['x-user-email'] === 'string' ? req.headers['x-user-email'] : undefined,
      carePulseId: typeof req.headers['x-user-carepulse-id'] === 'string' ? req.headers['x-user-carepulse-id'] : undefined,
    };
  }

  // 2. Direct JWT fallback for isolated service execution / tests
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) return undefined;

  try {
    const decoded = jwt.verify(token, catalogConfig.jwtSecret) as {
      id?: string;
      role?: string;
      email?: string;
      carePulseId?: string;
    };
    if (!decoded?.id || !decoded?.role) return undefined;
    return {
      id: String(decoded.id),
      role: String(decoded.role).toUpperCase(),
      email: decoded.email,
      carePulseId: decoded.carePulseId,
    };
  } catch {
    return undefined;
  }
}

export function authenticateCatalogRequest(req: CatalogAuthRequest, res: Response, next: NextFunction) {
  const user = resolveUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      success: false,
      requestId: req.requestId,
      message: 'Authentication required to access this catalog/pricing resource.',
    });
  }
  req.user = user;
  return next();
}

export function optionalCatalogAuth(req: CatalogAuthRequest, _res: Response, next: NextFunction) {
  const user = resolveUserFromRequest(req);
  if (user) req.user = user;
  return next();
}

export function authorizeCatalogRoles(...allowedRoles: string[]) {
  const set = new Set(allowedRoles.map((r) => r.toUpperCase()));
  return (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        requestId: req.requestId,
        message: 'Authentication required.',
      });
    }
    if (!set.has(req.user.role)) {
      return res.status(403).json({
        success: false,
        requestId: req.requestId,
        message: `Access denied for role '${req.user.role}'.`,
      });
    }
    return next();
  };
}

export function requireInternalServiceSecret(req: CatalogAuthRequest, res: Response, next: NextFunction) {
  const secretHeader = String(req.headers['x-internal-service-secret'] || '');
  if (!timingSafeMatch(secretHeader, catalogConfig.internalServiceSecret)) {
    return res.status(403).json({
      success: false,
      requestId: req.requestId,
      message: 'Forbidden: valid internal service secret required.',
    });
  }
  return next();
}
