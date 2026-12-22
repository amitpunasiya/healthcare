import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { PrismaClient, UserRole } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { identityConfig } from '../config';
import { IdentityRedisStore } from './redisStore';

export interface AccessTokenPayload {
  id: string;
  role: UserRole;
  email: string;
  carePulseId?: string | null;
  tokenVersion: number;
  tokenType: 'access';
  jti: string;
}

export interface SessionMetadata {
  userAgent?: string;
  ip?: string;
}

interface StoredRefreshSession {
  userId: string;
  tokenHash: string;
  tokenVersion: number;
  createdAt: string;
  userAgent: string;
  ip: string;
}

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export class TokenService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: IdentityRedisStore
  ) {}

  private versionKey(userId: string): string {
    return `vitlojas:auth:token_version:${userId}`;
  }

  private blacklistKey(jti: string): string {
    return `vitlojas:auth:blacklist:${jti}`;
  }

  private refreshKey(tokenHash: string): string {
    return `vitlojas:auth:refresh:${tokenHash}`;
  }

  private userSessionsKey(userId: string): string {
    return `vitlojas:auth:user_sessions:${userId}`;
  }

  async issueTokenPair(
    user: { id: string; role: UserRole; email: string; carePulseId?: string | null; tokenVersion: number },
    meta: SessionMetadata = {}
  ): Promise<{ token: string; accessToken: string; refreshToken: string; jti: string }> {
    const jti = uuidv4();
    const payload: AccessTokenPayload = {
      id: user.id,
      role: user.role,
      email: user.email,
      carePulseId: user.carePulseId || null,
      tokenVersion: user.tokenVersion,
      tokenType: 'access',
      jti,
    };

    const accessToken = jwt.sign(payload, identityConfig.jwtSecret, {
      expiresIn: identityConfig.jwtAccessExpiresIn as any,
    });

    const rawRefresh = `vlt_r_${crypto.randomBytes(36).toString('hex')}`;
    const tokenHash = sha256(rawRefresh);
    const sessionRecord: StoredRefreshSession = {
      userId: user.id,
      tokenHash,
      tokenVersion: user.tokenVersion,
      createdAt: new Date().toISOString(),
      userAgent: (meta.userAgent || 'Unknown Client').slice(0, 180),
      ip: meta.ip || '127.0.0.1',
    };

    // Sync tokenVersion cache and store opaque refresh session in Redis
    await this.redis.safeSetEx(this.versionKey(user.id), identityConfig.refreshTokenTtlSeconds, String(user.tokenVersion));
    await this.redis.safeSetEx(
      this.refreshKey(tokenHash),
      identityConfig.refreshTokenTtlSeconds,
      JSON.stringify(sessionRecord)
    );
    await this.redis.safeSAdd(this.userSessionsKey(user.id), tokenHash, identityConfig.refreshTokenTtlSeconds);

    return {
      token: accessToken, // Backwards compatible field expected by existing Web/Admin/Mobile clients
      accessToken,
      refreshToken: rawRefresh,
      jti,
    };
  }

  async verifyAccessToken(rawToken: string): Promise<{
    valid: boolean;
    reason?: string;
    statusCode?: number;
    user?: { id: string; role: UserRole; email: string; carePulseId?: string | null; tokenVersion: number; jti: string };
  }> {
    let decoded: AccessTokenPayload;
    try {
      decoded = jwt.verify(rawToken, identityConfig.jwtSecret) as AccessTokenPayload;
    } catch {
      return { valid: false, statusCode: 401, reason: 'Invalid or expired session token.' };
    }

    if (!decoded?.id) {
      return { valid: false, statusCode: 401, reason: 'Malformed token payload.' };
    }

    // 1. Check explicit per-token JTI revocation in Redis
    if (decoded.jti) {
      const revoked = await this.redis.safeGet(this.blacklistKey(decoded.jti));
      if (revoked === '1') {
        return { valid: false, statusCode: 401, reason: 'Token has been logged out. Please login again.' };
      }
    }

    // 2. Check cached tokenVersion in Redis first; fall back to PostgreSQL on cache miss OR Redis outage
    const tokenVer = typeof decoded.tokenVersion === 'number' ? decoded.tokenVersion : 0;
    const cachedVersionStr = await this.redis.safeGet(this.versionKey(decoded.id));
    if (cachedVersionStr !== null) {
      const cachedVersion = Number(cachedVersionStr);
      if (tokenVer < cachedVersion) {
        return {
          valid: false,
          statusCode: 401,
          reason: 'Session invalidated. You have logged out from all devices. Please login again.',
        };
      }
    }

    // Always verify authoritative user status & tokenVersion in PostgreSQL for strong identity safety
    const dbUser = await this.prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        role: true,
        email: true,
        carePulseId: true,
        tokenVersion: true,
        isActive: true,
        isBlocked: true,
        blockedReason: true,
        isDeleted: true,
      },
    });

    if (!dbUser || !dbUser.isActive || dbUser.isDeleted) {
      return { valid: false, statusCode: 401, reason: 'Account not found or deactivated.' };
    }

    if (dbUser.isBlocked) {
      return {
        valid: false,
        statusCode: 403,
        reason: `Your account has been blocked by an administrator. Reason: ${dbUser.blockedReason || 'Policy violation'}.`,
      };
    }

    await this.redis.safeSetEx(this.versionKey(dbUser.id), identityConfig.refreshTokenTtlSeconds, String(dbUser.tokenVersion));

    if (tokenVer < dbUser.tokenVersion) {
      return {
        valid: false,
        statusCode: 401,
        reason: 'Session invalidated. You have logged out from all devices. Please login again.',
      };
    }

    return {
      valid: true,
      user: {
        id: dbUser.id,
        role: dbUser.role,
        email: dbUser.email,
        carePulseId: dbUser.carePulseId,
        tokenVersion: dbUser.tokenVersion,
        jti: decoded.jti || '',
      },
    };
  }

  async rotateRefreshToken(
    rawRefreshToken: string,
    meta: SessionMetadata = {}
  ): Promise<{
    success: boolean;
    statusCode?: number;
    message?: string;
    tokens?: { token: string; accessToken: string; refreshToken: string };
  }> {
    const tokenHash = sha256(rawRefreshToken);
    const rawSession = await this.redis.safeGet(this.refreshKey(tokenHash));
    if (!rawSession) {
      return { success: false, statusCode: 401, message: 'Refresh token is invalid, expired, or revoked.' };
    }

    const session = JSON.parse(rawSession) as StoredRefreshSession;
    // Consume single-use refresh token immediately
    await this.redis.safeDel(this.refreshKey(tokenHash));

    const user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    if (!user || !user.isActive || user.isDeleted) {
      return { success: false, statusCode: 401, message: 'Account not found or deactivated.' };
    }
    if (user.isBlocked) {
      return { success: false, statusCode: 403, message: 'Account is blocked by administrator.' };
    }
    if (session.tokenVersion < user.tokenVersion) {
      return { success: false, statusCode: 401, message: 'Session revoked via logout-all. Please login again.' };
    }

    const tokens = await this.issueTokenPair(user, meta);
    return { success: true, tokens };
  }

  async revokeSingleSession(accessJti?: string, refreshToken?: string): Promise<void> {
    if (accessJti) {
      await this.redis.safeSetEx(this.blacklistKey(accessJti), 24 * 60 * 60, '1');
    }
    if (refreshToken) {
      await this.redis.safeDel(this.refreshKey(sha256(refreshToken)));
    }
  }

  async revokeAllUserSessions(userId: string, newTokenVersion: number): Promise<void> {
    await this.redis.safeSetEx(this.versionKey(userId), identityConfig.refreshTokenTtlSeconds, String(newTokenVersion));
    const hashes = await this.redis.safeSMembers(this.userSessionsKey(userId));
    if (hashes.length > 0) {
      await this.redis.safeDel(...hashes.map((h) => this.refreshKey(h)), this.userSessionsKey(userId));
    }
  }

  async listUserSessions(userId: string): Promise<Array<{ createdAt: string; userAgent: string; ip: string }>> {
    const hashes = await this.redis.safeSMembers(this.userSessionsKey(userId));
    const sessions: Array<{ createdAt: string; userAgent: string; ip: string }> = [];
    for (const h of hashes) {
      const raw = await this.redis.safeGet(this.refreshKey(h));
      if (!raw) continue;
      const parsed = JSON.parse(raw) as StoredRefreshSession;
      sessions.push({ createdAt: parsed.createdAt, userAgent: parsed.userAgent, ip: parsed.ip });
    }
    return sessions;
  }
}
