import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { mediaConfig } from '../config';

export interface MediaAuthRequest extends Request {
  user?: {
    id: string;
    role: string;
    email?: string;
    scope?: string;
  };
  requestId?: string;
  file?: Express.Multer.File;
}

const STREAM_VIEW_PATH_RE = /^\/api\/v1\/(?:reports\/[0-9a-f-]+\/(?:download|preview)|documents\/view\/[0-9a-f-]+)$/i;

function timingSafeMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function isMediaReadPathAllowed(req: MediaAuthRequest): boolean {
  if (req.method !== 'GET') return false;
  const cleanPath = String(req.originalUrl || req.path || '').split('?')[0];
  return STREAM_VIEW_PATH_RE.test(cleanPath);
}

function resolveUserFromRequest(req: MediaAuthRequest): { id: string; role: string; email?: string; scope?: string } | null {
  // 1. Trust Gateway-injected identity ONLY when INTERNAL_SERVICE_SECRET validates
  const secretHeader = String(req.headers['x-internal-service-secret'] || '');
  const gwUserId = typeof req.headers['x-user-id'] === 'string' ? req.headers['x-user-id'].trim() : '';
  const gwRole = typeof req.headers['x-user-role'] === 'string' ? req.headers['x-user-role'].trim().toUpperCase() : '';
  const gwScope = typeof req.headers['x-token-scope'] === 'string' ? req.headers['x-token-scope'].trim() : undefined;

  if (secretHeader && timingSafeMatch(secretHeader, mediaConfig.internalServiceSecret) && gwUserId && gwRole) {
    if (gwScope === 'media_read' && !isMediaReadPathAllowed(req)) {
      return null;
    }
    return {
      id: gwUserId,
      role: gwRole,
      email: typeof req.headers['x-user-email'] === 'string' ? req.headers['x-user-email'] : undefined,
      scope: gwScope,
    };
  }

  // 2. Direct JWT fallback for isolated service calls / tests
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query?.token === 'string' ? req.query.token : null;
  const token = (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null) || queryToken;
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, mediaConfig.jwtSecret) as { id: string; role: string; email?: string; scope?: string };
    if (!decoded?.id || !decoded?.role) return null;
    if ((decoded.scope === 'media_read' || queryToken) && !isMediaReadPathAllowed(req)) {
      return null;
    }
    return {
      id: String(decoded.id),
      role: String(decoded.role).toUpperCase(),
      email: decoded.email,
      scope: decoded.scope,
    };
  } catch {
    return null;
  }
}

export function authenticateMediaRequest(req: MediaAuthRequest, res: Response, next: NextFunction) {
  const user = resolveUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      success: false,
      requestId: req.requestId,
      message: 'Authentication required to access protected media.',
    });
  }
  req.user = user;
  return next();
}

export function optionalMediaAuth(req: MediaAuthRequest, _res: Response, next: NextFunction) {
  const user = resolveUserFromRequest(req);
  if (user) req.user = user;
  return next();
}

export function authorizeMediaRoles(...allowedRoles: string[]) {
  const set = new Set(allowedRoles.map((r) => r.toUpperCase()));
  return (req: MediaAuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, requestId: req.requestId, message: 'Authentication required.' });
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

export function requireInternalServiceSecret(req: MediaAuthRequest, res: Response, next: NextFunction) {
  const secretHeader = String(req.headers['x-internal-service-secret'] || '');
  if (!secretHeader || !timingSafeMatch(secretHeader, mediaConfig.internalServiceSecret)) {
    return res.status(403).json({
      success: false,
      requestId: req.requestId,
      message: 'Forbidden: Invalid internal service secret.',
    });
  }
  return next();
}
