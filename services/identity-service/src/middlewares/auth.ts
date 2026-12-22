import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { identityConfig } from '../config';
import { TokenService } from '../services/tokenService';

export interface IdentityAuthRequest extends Request {
  user?: {
    id: string;
    role: UserRole;
    email: string;
    carePulseId?: string | null;
    tokenVersion: number;
    jti: string;
  };
  requestId?: string;
}

export function createAuthMiddleware(tokenService: TokenService) {
  return async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    const bearer = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!bearer) {
      return res.status(401).json({
        success: false,
        requestId: req.requestId,
        message: 'Authentication token is required.',
      });
    }

    const result = await tokenService.verifyAccessToken(bearer);
    if (!result.valid || !result.user) {
      return res.status(result.statusCode || 401).json({
        success: false,
        requestId: req.requestId,
        isBlocked: result.statusCode === 403 ? true : undefined,
        message: result.reason || 'Invalid or expired session token.',
      });
    }

    req.user = result.user;
    return next();
  };
}

export const authorizeRoles = (...allowedRoles: UserRole[]) => {
  return (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'User not authenticated.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Role '${req.user.role}' is not authorized for this resource.`,
      });
    }
    return next();
  };
};

export const requireInternalServiceSecret = (req: Request, res: Response, next: NextFunction) => {
  const provided = String(req.headers['x-internal-service-secret'] || '');
  const expected = identityConfig.internalServiceSecret;
  if (!provided || !expected) {
    return res.status(403).json({ success: false, message: 'Forbidden internal call.' });
  }
  const hashA = crypto.createHash('sha256').update(provided).digest();
  const hashB = crypto.createHash('sha256').update(expected).digest();
  if (!crypto.timingSafeEqual(hashA, hashB)) {
    return res.status(403).json({ success: false, message: 'Forbidden internal call.' });
  }
  return next();
};
