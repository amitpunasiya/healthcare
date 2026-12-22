import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { complianceConfig } from '../config';

export interface ComplianceAuthRequest extends Request {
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

function resolveUserFromRequest(req: ComplianceAuthRequest): ComplianceAuthRequest['user'] | undefined {
  const secretHeader = String(req.headers['x-internal-service-secret'] || '');
  const gwUserId = typeof req.headers['x-user-id'] === 'string' ? req.headers['x-user-id'].trim() : '';
  const gwRole = typeof req.headers['x-user-role'] === 'string' ? req.headers['x-user-role'].trim().toUpperCase() : '';

  if (secretHeader && timingSafeMatch(secretHeader, complianceConfig.internalServiceSecret) && gwUserId && gwRole) {
    return {
      id: gwUserId,
      role: gwRole,
      email: typeof req.headers['x-user-email'] === 'string' ? req.headers['x-user-email'] : undefined,
      carePulseId:
        typeof req.headers['x-carepulse-id'] === 'string'
          ? req.headers['x-carepulse-id']
          : typeof req.headers['x-user-carepulse-id'] === 'string'
            ? req.headers['x-user-carepulse-id']
            : undefined,
    };
  }

  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) return undefined;

  try {
    const decoded = jwt.verify(token, complianceConfig.jwtSecret) as {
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

export function authenticateComplianceRequest(req: ComplianceAuthRequest, res: Response, next: NextFunction) {
  const user = resolveUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      success: false,
      requestId: req.requestId,
      message: 'Authentication required to access policies and support.',
    });
  }
  req.user = user;
  return next();
}

export function optionalComplianceAuth(req: ComplianceAuthRequest, _res: Response, next: NextFunction) {
  const user = resolveUserFromRequest(req);
  if (user) req.user = user;
  return next();
}

export function authorizeComplianceRoles(...allowedRoles: string[]) {
  const set = new Set(allowedRoles.map((r) => r.toUpperCase()));
  return (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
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

export function requireInternalServiceSecret(req: ComplianceAuthRequest, res: Response, next: NextFunction) {
  const secretHeader = String(req.headers['x-internal-service-secret'] || '');
  if (!timingSafeMatch(secretHeader, complianceConfig.internalServiceSecret)) {
    return res.status(403).json({
      success: false,
      requestId: req.requestId,
      message: 'Forbidden: invalid internal service credential.',
    });
  }
  return next();
}
