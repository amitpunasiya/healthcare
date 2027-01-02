import crypto from 'crypto';
import { AuditActionType, PrismaClient, UserRole, VerificationStatus } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { identityConfig } from '../config';
import { IdentityAuthRequest } from '../middlewares/auth';
import { OtpService } from '../services/otpService';
import { TokenService } from '../services/tokenService';
import { nextCarePulseId } from '../utils/carePulseId';
import { hashSecret, verifySecret } from '../utils/passwordSecurity';
import {
  adminBlockSchema,
  adminLoginSchema,
  changePhoneSendSchema,
  changePhoneVerifySchema,
  cleanPhoneNumber,
  refreshTokenSchema,
  registerUserSchema,
  sendOtpSchema,
  verifyLoginOtpSchema,
  verifyRegisterOtpSchema,
} from '../utils/validators';

export class AuthController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly tokenService: TokenService,
    private readonly otpService: OtpService
  ) {}

  private sessionMeta(req: Request) {
    return {
      userAgent: req.headers['user-agent'] || 'Unknown Client',
      ip: req.ip || req.socket.remoteAddress || '127.0.0.1',
    };
  }

  private setRefreshCookie(res: Response, refreshToken: string) {
    res.cookie('vitlojas_rt', refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: identityConfig.nodeEnv === 'production',
      path: '/api/v1/auth',
      maxAge: identityConfig.refreshTokenTtlSeconds * 1000,
    });
  }

  private clearRefreshCookie(res: Response) {
    res.clearCookie('vitlojas_rt', {
      httpOnly: true,
      sameSite: 'lax',
      secure: identityConfig.nodeEnv === 'production',
      path: '/api/v1/auth',
    });
  }

  private readRefreshCookie(req: Request): string | undefined {
    const raw = req.headers.cookie;
    if (!raw) return undefined;
    for (const part of raw.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      if (k === 'vitlojas_rt') {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
    return undefined;
  }

  private sanitizeUser(user: any) {
    return {
      id: user.id,
      carePulseId: user.carePulseId,
      email: user.email,
      phone: user.phone,
      role: user.role,
      verificationStatus: user.verificationStatus,
      rejectionReason: user.rejectionReason,
      reapplyWaitDays: user.reapplyWaitDays ?? null,
      reapplyAfter: user.reapplyAfter ?? null,
      isPhoneVerified: user.isPhoneVerified,
      isEmailVerified: user.isEmailVerified,
      isActive: user.isActive,
      isBlocked: user.isBlocked,
      preferences: user.preferences,
      referralCode: user.referralCode,
      createdAt: user.createdAt,
    };
  }

  sendRegisterPhoneOtp = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = sendOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid phone number.' });
      }
      const phone = parsed.data.phone;
      const existing = await this.prisma.user.findFirst({
        where: { phone, isPhoneVerified: true, isDeleted: false },
      });
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'This mobile number is already registered across the platform. Please log in instead.',
        });
      }

      const result = await this.otpService.sendPhoneOtp(phone, 'PHONE_REGISTRATION');
      return res.json({
        success: true,
        message: 'Registration OTP sent via SMS.',
        provider: result.provider,
        ...(result.devOtp ? { devOtp: result.devOtp } : {}),
      });
    } catch (err) {
      return next(err);
    }
  };

  verifyRegisterPhoneOtp = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = verifyRegisterOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid OTP payload.' });
      }
      const { phone, otp } = parsed.data;
      const check = await this.otpService.verifyPhoneOtp(phone, otp, 'PHONE_REGISTRATION');
      if (!check.verified) {
        return res.status(check.statusCode || 400).json({
          success: false,
          message: check.message,
          remainingAttempts: check.remainingAttempts,
        });
      }
      return res.json({
        success: true,
        message: 'Phone number verified for registration.',
        phoneVerificationToken: check.verificationToken,
      });
    } catch (err) {
      return next(err);
    }
  };

  registerByRole = (role: UserRole) => async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = registerUserSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      }

      const { email, phone, phoneVerificationToken, phoneOtp, referralCode, password, ...profilePayload } = parsed.data;

      if (role !== UserRole.CUSTOMER) {
        const hasNonEmptyString = (val: unknown): boolean => typeof val === 'string' && val.trim().length > 0;
        const p = profilePayload as Record<string, unknown>;
        const hasPartnerPhoto =
          hasNonEmptyString(p.profilePhotoDocId) ||
          hasNonEmptyString(p.ownerPhotoDocId) ||
          hasNonEmptyString(p.selfieDocId) ||
          hasNonEmptyString(p.photoDocId) ||
          hasNonEmptyString(p.photo) ||
          hasNonEmptyString(p.ownerPhoto) ||
          (Array.isArray(p.photos) && p.photos.some(hasNonEmptyString));

        if (!hasPartnerPhoto) {
          return res.status(400).json({
            success: false,
            message: 'Profile photograph is mandatory for provider, clinic, and laboratory registration.',
          });
        }
      }

      const existingPhone = await this.prisma.user.findFirst({
        where: { phone, isPhoneVerified: true, isDeleted: false },
      });
      if (existingPhone) {
        if (
          existingPhone.verificationStatus === VerificationStatus.REJECTED &&
          existingPhone.reapplyAfter &&
          existingPhone.reapplyAfter > new Date()
        ) {
          const reapplyDateStr = existingPhone.reapplyAfter.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
          return res.status(403).json({
            success: false,
            code: 'REAPPLY_COOLDOWN_ACTIVE',
            message: `This mobile number has a rejected application and cannot reapply on any category until ${reapplyDateStr}.`,
            rejectionReason: existingPhone.rejectionReason,
            reapplyAfter: existingPhone.reapplyAfter,
          });
        }
        return res.status(400).json({
          success: false,
          message: 'This mobile number is already registered across the platform. One mobile number = One account.',
        });
      }

      const existingEmail = await this.prisma.user.findUnique({ where: { email } });
      if (existingEmail) {
        return res.status(400).json({
          success: false,
          message: 'This Gmail ID is already registered across the platform. Please log in with your registered mobile number.',
        });
      }

      const verCheck = await this.otpService.consumeRegistrationVerification(phone, phoneVerificationToken, phoneOtp);
      if (!verCheck.verified) {
        return res.status(verCheck.statusCode || 400).json({ success: false, message: verCheck.message });
      }

      const passwordHash = password ? await hashSecret(password) : null;
      const defaultVerificationStatus =
        role === UserRole.CUSTOMER ? VerificationStatus.NOT_REQUIRED : VerificationStatus.PENDING_VERIFICATION;

      const createdUser = await this.prisma.$transaction(async (tx) => {
        const carePulseId = await nextCarePulseId(tx, role);
        let referredByUserId: string | null = null;
        let resolvedInviteCode = '';

        if (referralCode) {
          const inviter = await tx.user.findUnique({ where: { referralCode: referralCode.toUpperCase() } });
          if (inviter) {
            referredByUserId = inviter.id;
            resolvedInviteCode = inviter.referralCode || referralCode.toUpperCase();
          }
        }

        const user = await tx.user.create({
          data: {
            carePulseId,
            email,
            phone,
            isPhoneVerified: true,
            isEmailVerified: false,
            role,
            verificationStatus: defaultVerificationStatus,
            passwordHash,
            referredByUserId,
            referralCode: `VLT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          },
        });

        if (referredByUserId) {
          await tx.invite.create({
            data: {
              inviterUserId: referredByUserId,
              referralCode: resolvedInviteCode,
              invitedUserId: user.id,
              invitedUserRole: user.role,
              status: 'REGISTERED',
            },
          });
        }

        await writeOutboxEvent(tx, {
          eventType: 'identity.user.registered',
          aggregateId: user.id,
          payload: {
            userId: user.id,
            carePulseId: user.carePulseId,
            role: user.role,
            email: user.email,
            phone: user.phone,
            verificationStatus: user.verificationStatus,
            profilePayload,
          },
        });

        return user;
      });

      const tokens = await this.tokenService.issueTokenPair(createdUser, this.sessionMeta(req));
      this.setRefreshCookie(res, tokens.refreshToken);

      return res.status(201).json({
        success: true,
        message: `${role.replace('_', ' ')} account created successfully`,
        token: tokens.token,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: this.sanitizeUser(createdUser),
      });
    } catch (err) {
      return next(err);
    }
  };

  sendLoginOtp = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (req.body?.email || (req.body?.phone && String(req.body.phone).includes('@'))) {
        return res.status(400).json({
          success: false,
          message: 'Gmail ID / Email cannot be used for login. Vitlojas login is permitted only using your registered mobile number.',
        });
      }

      const parsed = sendOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Valid 10-digit mobile number required.' });
      }
      const { phone, expectedRole } = parsed.data;
      const normalizedRole = expectedRole ? String(expectedRole).trim().toUpperCase() : undefined;

      const lockStatus = await this.otpService.checkLoginLockout(`phone:${phone}`);
      if (lockStatus.locked) {
        return res.status(429).json({
          success: false,
          message: 'Too many failed authentication attempts. Account temporarily locked for 15 minutes.',
        });
      }

      const whereClause: any = { phone, isActive: true, isDeleted: false };
      if (normalizedRole && Object.values(UserRole).includes(normalizedRole as UserRole)) {
        whereClause.role = normalizedRole as UserRole;
      }

      const user = await this.prisma.user.findFirst({ where: whereClause });
      if (!user) {
        const inactive = await this.prisma.user.findFirst({
          where: {
            phone,
            ...(normalizedRole && Object.values(UserRole).includes(normalizedRole as UserRole) ? { role: normalizedRole as UserRole } : {}),
          },
        });
        if (inactive && !inactive.isActive) {
          return res.status(403).json({
            success: false,
            message:
              inactive.role === UserRole.LAB_EMPLOYEE
                ? 'Your Lab Employee account is currently inactive or suspended. Please contact your Lab Owner or Vitlojas Admin.'
                : 'Your account is currently deactivated. Please contact Vitlojas Support.',
          });
        }
        if (normalizedRole) {
          const otherRole = await this.prisma.user.findFirst({ where: { phone, isActive: true, isDeleted: false } });
          if (otherRole) {
            return res.status(400).json({
              success: false,
              message: `This mobile number is registered as ${otherRole.role.replace('_', ' ')}, not ${normalizedRole.replace('_', ' ')}.`,
            });
          }
        }
        return res.status(404).json({ success: false, message: 'This mobile number is not registered on Vitlojas.' });
      }

      if (user.isBlocked) {
        return res.status(403).json({
          success: false,
          message: `Your account has been blocked by an administrator. Reason: ${user.blockedReason || 'Policy violation'}.`,
        });
      }

      const delivery = await this.otpService.sendPhoneOtp(phone, 'PHONE_LOGIN');
      return res.json({
        success: true,
        message: 'Login OTP sent to your registered mobile number.',
        provider: delivery.provider,
        ...(delivery.devOtp ? { devOtp: delivery.devOtp } : {}),
      });
    } catch (err) {
      return next(err);
    }
  };

  verifyLoginOtp = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = verifyLoginOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid login OTP payload.' });
      }

      const { phone, otp, expectedRole } = parsed.data;
      const lockStatus = await this.otpService.checkLoginLockout(`phone:${phone}`);
      if (lockStatus.locked) {
        return res.status(429).json({
          success: false,
          message: 'Too many failed login attempts. Account locked for 15 minutes.',
        });
      }

      const normalizedRole = expectedRole ? String(expectedRole).trim().toUpperCase() : undefined;
      const user = await this.prisma.user.findFirst({
        where: {
          phone,
          isActive: true,
          isDeleted: false,
          ...(normalizedRole && Object.values(UserRole).includes(normalizedRole as UserRole)
            ? { role: normalizedRole as UserRole }
            : {}),
        },
      });

      if (!user) {
        return res.status(404).json({ success: false, message: 'Registered user account not found.' });
      }
      if (user.isBlocked) {
        return res.status(403).json({
          success: false,
          message: `Your account has been blocked by an administrator. Reason: ${user.blockedReason || 'Policy violation'}.`,
        });
      }

      const check = await this.otpService.verifyPhoneOtp(phone, otp!, 'PHONE_LOGIN');
      if (!check.verified) {
        await this.otpService.recordAuthFailure(`phone:${phone}`);
        return res.status(check.statusCode || 400).json({
          success: false,
          message: check.message,
          remainingAttempts: check.remainingAttempts,
        });
      }

      await this.otpService.clearAuthFailures(`phone:${phone}`);

      const updatedUser = await this.prisma.$transaction(async (tx) => {
        const cpId = user.carePulseId || (await nextCarePulseId(tx, user.role));
        return tx.user.update({
          where: { id: user.id },
          data: {
            isPhoneVerified: true,
            requiresVerification: false,
            carePulseId: cpId,
          },
        });
      });

      const tokens = await this.tokenService.issueTokenPair(updatedUser, this.sessionMeta(req));
      this.setRefreshCookie(res, tokens.refreshToken);

      return res.json({
        success: true,
        message: 'Logged in successfully via Phone OTP',
        token: tokens.token,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: this.sanitizeUser(updatedUser),
      });
    } catch (err) {
      return next(err);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = adminLoginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid login request.' });
      }

      const { email, password, phone, otp } = parsed.data;

      if (email && !phone) {
        const cleanEmail = email.toLowerCase().trim();
        if (/@(gmail|googlemail)\.com$/i.test(cleanEmail)) {
          return res.status(400).json({
            success: false,
            message: 'Gmail ID / Email cannot be used for login. Vitlojas login is strictly permitted via registered mobile number OTP.',
          });
        }

        const lock = await this.otpService.checkLoginLockout(`admin:${cleanEmail}`);
        if (lock.locked) {
          return res.status(429).json({
            success: false,
            message: 'Too many failed login attempts. Account locked for 15 minutes.',
          });
        }

        const adminUser = await this.prisma.user.findFirst({
          where: { email: cleanEmail, role: UserRole.ADMIN, isDeleted: false },
        });

        if (!adminUser) {
          await this.otpService.recordAuthFailure(`admin:${cleanEmail}`);
          return res.status(401).json({ success: false, message: 'Invalid administrator credentials.' });
        }
        if (!adminUser.isActive || adminUser.isBlocked) {
          return res.status(403).json({ success: false, message: 'Administrator account is currently inactive or suspended.' });
        }
        if (!password || !adminUser.passwordHash) {
          await this.otpService.recordAuthFailure(`admin:${cleanEmail}`);
          return res.status(401).json({ success: false, message: 'Invalid administrator credentials.' });
        }

        const { isValid, needsRehash } = await verifySecret(password, adminUser.passwordHash);
        if (!isValid) {
          await this.otpService.recordAuthFailure(`admin:${cleanEmail}`);
          return res.status(401).json({ success: false, message: 'Invalid administrator credentials.' });
        }

        await this.otpService.clearAuthFailures(`admin:${cleanEmail}`);
        if (needsRehash) {
          const strongerHash = await hashSecret(password);
          await this.prisma.user.update({ where: { id: adminUser.id }, data: { passwordHash: strongerHash } });
        }

        const tokens = await this.tokenService.issueTokenPair(adminUser, this.sessionMeta(req));
        this.setRefreshCookie(res, tokens.refreshToken);
        return res.json({
          success: true,
          message: 'Administrator logged in successfully.',
          token: tokens.token,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          user: this.sanitizeUser(adminUser),
        });
      }

      if (password && !otp) {
        return res.status(400).json({
          success: false,
          message: 'Password login is disabled for customers/partners. Please log in via registered mobile number OTP.',
        });
      }

      if (phone && otp) {
        return this.verifyLoginOtp(req, res, next);
      }
      if (phone) {
        return this.sendLoginOtp(req, res, next);
      }

      return res.status(400).json({ success: false, message: 'Registered mobile number OTP or Admin email/password required.' });
    } catch (err) {
      return next(err);
    }
  };

  refreshToken = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bodyToken = typeof req.body?.refreshToken === 'string' && req.body.refreshToken.trim()
        ? req.body.refreshToken.trim()
        : undefined;
      const rawToken = bodyToken || this.readRefreshCookie(req);
      if (!rawToken) {
        return res.status(401).json({ success: false, message: 'Refresh token is required.' });
      }
      const rotated = await this.tokenService.rotateRefreshToken(rawToken, this.sessionMeta(req));
      if (!rotated.success || !rotated.tokens) {
        this.clearRefreshCookie(res);
        return res.status(rotated.statusCode || 401).json({ success: false, message: rotated.message });
      }
      this.setRefreshCookie(res, rotated.tokens.refreshToken);
      return res.json({
        success: true,
        token: rotated.tokens.token,
        accessToken: rotated.tokens.accessToken,
        refreshToken: rotated.tokens.refreshToken,
      });
    } catch (err) {
      return next(err);
    }
  };

  logout = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const refreshToken =
        (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined) ||
        this.readRefreshCookie(req);
      await this.tokenService.revokeSingleSession(req.user?.jti, refreshToken);
      this.clearRefreshCookie(res);
      return res.json({ success: true, message: 'Logged out cleanly.' });
    } catch (err) {
      return next(err);
    }
  };

  logoutAll = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const updated = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: userId },
          data: {
            tokenVersion: { increment: 1 },
            lastLogoutAllAt: new Date(),
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'identity.user.logged_out_all',
          aggregateId: userId,
          payload: { userId, tokenVersion: user.tokenVersion, revokedAt: user.lastLogoutAllAt },
        });
        return user;
      });

      await this.tokenService.revokeAllUserSessions(userId, updated.tokenVersion);
      this.clearRefreshCookie(res);

      return res.json({
        success: true,
        message: 'Logged out from all devices successfully.',
        tokenVersion: updated.tokenVersion,
      });
    } catch (err) {
      return next(err);
    }
  };

  getActiveSessions = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const sessions = await this.tokenService.listUserSessions(userId);
      return res.json({
        success: true,
        tokenVersion: req.user!.tokenVersion,
        activeSessionsCount: sessions.length,
        sessions,
      });
    } catch (err) {
      return next(err);
    }
  };

  getMe = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const user = await this.prisma.user.findUnique({ where: { id: req.user!.id } });
      if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
      return res.json({ success: true, user: this.sanitizeUser(user) });
    } catch (err) {
      return next(err);
    }
  };

  sendPhoneChangeOtp = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = changePhoneSendSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Valid 10-digit mobile number required.' });
      }
      const newPhone = parsed.data.newPhone;
      const conflict = await this.prisma.user.findFirst({
        where: { phone: newPhone, isPhoneVerified: true, id: { not: req.user!.id }, isDeleted: false },
      });
      if (conflict) {
        return res.status(409).json({ success: false, message: 'This mobile number is already registered with another account.' });
      }
      const delivery = await this.otpService.sendPhoneOtp(newPhone, 'PHONE_CHANGE');
      return res.json({
        success: true,
        message: `Verification OTP sent to +91 ${newPhone}.`,
        provider: delivery.provider,
        ...(delivery.devOtp ? { devOtp: delivery.devOtp } : {}),
      });
    } catch (err) {
      return next(err);
    }
  };

  verifyPhoneChangeOtp = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = changePhoneVerifySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid phone change OTP payload.' });
      }
      const { newPhone, otp } = parsed.data;
      const conflict = await this.prisma.user.findFirst({
        where: { phone: newPhone, isPhoneVerified: true, id: { not: req.user!.id }, isDeleted: false },
      });
      if (conflict) {
        return res.status(409).json({ success: false, message: 'This mobile number is already registered with another account.' });
      }

      const check = await this.otpService.verifyPhoneOtp(newPhone, otp, 'PHONE_CHANGE');
      if (!check.verified) {
        return res.status(check.statusCode || 400).json({
          success: false,
          message: check.message,
          remainingAttempts: check.remainingAttempts,
        });
      }

      const updated = await this.prisma.$transaction(async (tx) => {
        const u = await tx.user.update({
          where: { id: req.user!.id },
          data: { phone: newPhone, isPhoneVerified: true },
        });
        await writeOutboxEvent(tx, {
          eventType: 'identity.user.phone_changed',
          aggregateId: u.id,
          payload: { userId: u.id, role: u.role, phone: newPhone },
        });
        return u;
      });

      return res.json({
        success: true,
        message: 'Registered mobile number updated successfully.',
        phone: updated.phone,
        user: this.sanitizeUser(updated),
      });
    } catch (err) {
      return next(err);
    }
  };

  adminBlockUser = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = adminBlockSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Block reason is required.' });
      }
      const targetId = req.params.id;
      const updated = await this.prisma.$transaction(async (tx) => {
        const target = await tx.user.update({
          where: { id: targetId },
          data: {
            isBlocked: true,
            blockedAt: new Date(),
            blockedReason: parsed.data.reason,
            blockedByUserId: req.user!.id,
            tokenVersion: { increment: 1 },
          },
        });
        await tx.auditLog.create({
          data: {
            adminId: req.user!.id,
            targetUserId: target.id,
            action: 'BLOCK',
            reason: parsed.data.reason,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'identity.user.blocked',
          aggregateId: target.id,
          payload: { userId: target.id, reason: parsed.data.reason, adminId: req.user!.id },
        });
        return target;
      });

      await this.tokenService.revokeAllUserSessions(updated.id, updated.tokenVersion);
      return res.json({ success: true, message: 'User blocked and active sessions revoked.', user: this.sanitizeUser(updated) });
    } catch (err) {
      return next(err);
    }
  };

  adminUnblockUser = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const targetId = req.params.id;
      const reason = String(req.body?.reason || 'Administrative review cleared').trim();
      const updated = await this.prisma.$transaction(async (tx) => {
        const target = await tx.user.update({
          where: { id: targetId },
          data: {
            isBlocked: false,
            blockedAt: null,
            blockedReason: null,
          },
        });
        await tx.auditLog.create({
          data: {
            adminId: req.user!.id,
            targetUserId: target.id,
            action: 'UNBLOCK',
            reason,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'identity.user.unblocked',
          aggregateId: target.id,
          payload: { userId: target.id, adminId: req.user!.id },
        });
        return target;
      });

      return res.json({ success: true, message: 'User unblocked.', user: this.sanitizeUser(updated) });
    } catch (err) {
      return next(err);
    }
  };

  introspect = async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const rawToken =
      typeof req.body?.token === 'string'
        ? req.body.token
        : authHeader?.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';

    if (!rawToken) {
      return res.status(401).json({ active: false, message: 'Token missing.' });
    }

    const result = await this.tokenService.verifyAccessToken(rawToken);
    if (!result.valid || !result.user) {
      return res.status(result.statusCode || 401).json({ active: false, message: result.reason });
    }
    return res.json({ active: true, user: result.user });
  };

  internalCreateLabEmployee = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const phone = cleanPhoneNumber(String(req.body?.phone || ''));
      if (!phone || phone.length !== 10) {
        return res.status(400).json({ success: false, message: 'Valid 10-digit Indian mobile number required.' });
      }

      const conflict = await this.prisma.user.findFirst({ where: { phone, isDeleted: false } });
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: 'This mobile number is already registered on Vitlojas.',
        });
      }

      const rawEmail = req.body?.email ? String(req.body.email).trim().toLowerCase() : '';
      if (rawEmail) {
        const emailConflict = await this.prisma.user.findUnique({ where: { email: rawEmail } });
        if (emailConflict) {
          return res.status(409).json({ success: false, message: 'Email address already linked to another Vitlojas account.' });
        }
      }

      const tempPasswordHash = await hashSecret(`VitEmp#${crypto.randomBytes(8).toString('hex')}`);
      const created = await this.prisma.$transaction(async (tx) => {
        const carePulseId = await nextCarePulseId(tx, UserRole.LAB_EMPLOYEE);
        const cleanEmail =
          rawEmail || `${carePulseId.toLowerCase().replace(/[^a-z0-9]/g, '')}_${Date.now()}@vitlojas.internal`;

        const user = await tx.user.create({
          data: {
            carePulseId,
            email: cleanEmail,
            phone,
            isPhoneVerified: true,
            isEmailVerified: false,
            role: UserRole.LAB_EMPLOYEE,
            verificationStatus: VerificationStatus.PENDING_VERIFICATION,
            isActive: true,
            passwordHash: tempPasswordHash,
            referralCode: `VLT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'identity.user.registered',
          aggregateId: user.id,
          payload: {
            userId: user.id,
            carePulseId: user.carePulseId,
            role: user.role,
            email: user.email,
            phone: user.phone,
            verificationStatus: user.verificationStatus,
          },
        });

        return user;
      });

      return res.status(201).json({ success: true, user: this.sanitizeUser(created) });
    } catch (err) {
      return next(err);
    }
  };

  internalSyncUserVerification = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetId = req.params.id;
      const status = String(req.body?.status || '').toUpperCase();
      if (!['VERIFIED', 'REJECTED', 'PENDING_VERIFICATION'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid verification status.' });
      }

      const existing = await this.prisma.user.findUnique({ where: { id: targetId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      const updated = await this.prisma.user.update({
        where: { id: targetId },
        data: {
          verificationStatus: status as VerificationStatus,
          rejectionReason: status === 'REJECTED' ? String(req.body?.rejectionReason || '') : null,
          reapplyWaitDays: status === 'REJECTED' && req.body?.reapplyWaitDays != null ? Number(req.body.reapplyWaitDays) : null,
          reapplyAfter:
            status === 'REJECTED' && req.body?.reapplyAfter ? new Date(String(req.body.reapplyAfter)) : null,
        },
      });

      return res.json({ success: true, user: this.sanitizeUser(updated) });
    } catch (err) {
      return next(err);
    }
  };

  internalSyncUserStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetId = req.params.id;
      const existing = await this.prisma.user.findUnique({ where: { id: targetId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      const data: any = {};
      if (req.body?.isActive !== undefined) data.isActive = Boolean(req.body.isActive);
      if (req.body?.isBlocked !== undefined) {
        data.isBlocked = Boolean(req.body.isBlocked);
        data.blockedAt = data.isBlocked ? new Date() : null;
        data.blockedReason = data.isBlocked ? String(req.body?.blockedReason || 'Blocked by administrator') : null;
      }

      const shouldRevoke = data.isBlocked === true || data.isActive === false;
      if (shouldRevoke) {
        data.tokenVersion = { increment: 1 };
      }

      const updated = await this.prisma.user.update({
        where: { id: targetId },
        data,
      });

      if (shouldRevoke) {
        await this.tokenService.revokeAllUserSessions(updated.id, updated.tokenVersion);
      }

      return res.json({ success: true, user: this.sanitizeUser(updated) });
    } catch (err) {
      return next(err);
    }
  };

  deactivateAccount = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }
      if (req.user?.role === UserRole.ADMIN) {
        return res.status(403).json({
          success: false,
          message: 'Administrator accounts cannot be self-deactivated.',
        });
      }

      const existing = await this.prisma.user.findUnique({ where: { id: userId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      const updated = await this.prisma.$transaction(async (tx) => {
        const u = await tx.user.update({
          where: { id: userId },
          data: {
            isActive: false,
            blockedReason: 'User voluntarily requested account deactivation',
            tokenVersion: { increment: 1 },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'identity.user.status_updated',
          aggregateId: u.id,
          payload: {
            userId: u.id,
            isActive: false,
            reason: 'User voluntarily requested account deactivation',
          },
        });

        return u;
      });

      await this.tokenService.revokeAllUserSessions(updated.id, updated.tokenVersion);

      return res.json({
        success: true,
        message: 'Your account has been deactivated successfully.',
      });
    } catch (err) {
      return next(err);
    }
  };

  private async checkUserHasActiveBookings(userId: string): Promise<boolean> {
    const bookingBase = process.env.BOOKING_SERVICE_URL?.trim();
    if (!bookingBase) return false;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2500);
      const res = await fetch(`${bookingBase.replace(/\/$/, '')}/api/v1/bookings/internal/user-active-count/${encodeURIComponent(userId)}`, {
        headers: { 'x-internal-service-secret': identityConfig.internalServiceSecret },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return false;
      const json: any = await res.json().catch(() => null);
      return Number(json?.activeCount || 0) > 0;
    } catch {
      return false;
    }
  }

  private async executeAccountDeletionTransaction(userId: string, reason?: string): Promise<{ referenceId: string }> {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing || existing.isDeleted) {
      const err: any = new Error('User account not found or already deleted.');
      err.statusCode = 404;
      throw err;
    }
    if (existing.role === UserRole.ADMIN) {
      const err: any = new Error('Administrator accounts cannot be self-deleted.');
      err.statusCode = 403;
      throw err;
    }

    const hasActive = await this.checkUserHasActiveBookings(userId);
    if (hasActive) {
      const err: any = new Error(
        'Cannot delete account while an active service booking is in progress. Please complete or cancel all active appointments first.'
      );
      err.statusCode = 400;
      throw err;
    }

    const ts = Date.now();
    const shortId = existing.id.replace(/-/g, '').slice(-8);
    const referenceId = `VTL-DEL-${ts.toString(36).toUpperCase()}`;
    const cleanReason = String(reason || 'User requested permanent account deletion').slice(0, 400);

    const updated = await this.prisma.$transaction(async (tx) => {
      // Preserve User.id row so bookings, payments, settlements, and audit logs remain intact for statutory retention
      const tombstoned = await tx.user.update({
        where: { id: userId },
        data: {
          email: `del_${ts}_${shortId}@deleted.vitlojas.com`,
          phone: `del_${ts}_${shortId}`.slice(0, 20),
          isPhoneVerified: false,
          isEmailVerified: false,
          isActive: false,
          isBlocked: true,
          isDeleted: true,
          deletedAt: new Date(),
          blockedReason: `${cleanReason} (Ref: ${referenceId})`,
          passwordHash: null,
          resetPasswordTokenHash: null,
          resetPasswordExpires: null,
          tokenVersion: { increment: 1 },
        },
      });

      await tx.auditLog.create({
        data: {
          adminId: userId,
          targetUserId: userId,
          action: AuditActionType.STATUS_CHANGE,
          reason: `Account tombstoned upon user request (${referenceId}): ${cleanReason}`,
          metadata: {
            previousStatus: existing.isActive ? 'ACTIVE' : 'INACTIVE',
            newStatus: 'DELETED',
            referenceId,
          },
        },
      });

      await writeOutboxEvent(tx, {
        eventType: 'identity.user.deleted',
        aggregateId: userId,
        payload: {
          userId,
          referenceId,
          role: existing.role,
          deletedAt: tombstoned.deletedAt?.toISOString(),
          anonymizePii: true,
        },
      });

      return tombstoned;
    });

    await this.tokenService.revokeAllUserSessions(updated.id, updated.tokenVersion);
    return { referenceId };
  }

  deleteAccount = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }
      const { referenceId } = await this.executeAccountDeletionTransaction(userId, req.body?.reason);
      return res.json({
        success: true,
        referenceId,
        message: 'Your Vitlojas account and associated personal data have been permanently deleted.',
      });
    } catch (err) {
      return next(err);
    }
  };

  requestPublicAccountDeletion = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const identifier = req.body?.identifier ?? req.body?.phone ?? req.body?.email;
      if (!identifier || typeof identifier !== 'string' || !identifier.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Registered mobile number or email address is required.',
        });
      }

      const cleanInput = identifier.trim().toLowerCase();
      const cleanPhone = cleanPhoneNumber(cleanInput);

      const orFilters: any[] = [];
      if (cleanPhone) orFilters.push({ phone: cleanPhone });
      if (cleanInput.includes('@')) orFilters.push({ email: cleanInput });

      const targetUser =
        orFilters.length > 0
          ? await this.prisma.user.findFirst({
              where: {
                OR: orFilters,
                isDeleted: false,
              },
            })
          : null;

      if (!targetUser) {
        return res.json({
          success: true,
          message: 'If an active account exists with the provided contact information, a verification code has been dispatched.',
        });
      }
      if (!targetUser.phone) {
        return res.status(400).json({
          success: false,
          message: 'A registered mobile number is required to receive the deletion verification OTP via SMS.',
        });
      }

      const delivery = await this.otpService.sendPhoneOtp(targetUser.phone, 'ACCOUNT_DELETION');

      return res.json({
        success: true,
        message: 'A 6-digit deletion verification code has been dispatched to your registered contact.',
        target: `+91 ******${targetUser.phone.slice(-4)}`,
        ...(delivery.devOtp ? { devOtp: delivery.devOtp } : {}),
      });
    } catch (err) {
      return next(err);
    }
  };

  confirmPublicAccountDeletion = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const identifier = req.body?.identifier ?? req.body?.phone ?? req.body?.email;
      const { otp, reason } = req.body || {};
      if (!identifier || !otp) {
        return res.status(400).json({
          success: false,
          message: 'Both registered contact and verification code are required.',
        });
      }

      const cleanInput = String(identifier).trim().toLowerCase();
      const cleanPhone = cleanPhoneNumber(cleanInput);

      const orFilters: any[] = [];
      if (cleanPhone) orFilters.push({ phone: cleanPhone });
      if (cleanInput.includes('@')) orFilters.push({ email: cleanInput });
      if (orFilters.length === 0) {
        return res.status(400).json({ success: false, message: 'Valid registered mobile number or email is required.' });
      }

      const targetUser = await this.prisma.user.findFirst({
        where: {
          OR: orFilters,
          isDeleted: false,
        },
      });
      if (!targetUser || !targetUser.phone) {
        return res.status(404).json({
          success: false,
          message: 'Target user account not found or already deleted.',
        });
      }

      const verified = await this.otpService.verifyPhoneOtp(targetUser.phone, String(otp).trim(), 'ACCOUNT_DELETION');
      if (!verified.verified) {
        return res.status(verified.statusCode || 400).json({
          success: false,
          message: verified.message || 'Invalid or expired verification code.',
        });
      }

      const { referenceId } = await this.executeAccountDeletionTransaction(targetUser.id, reason);

      return res.json({
        success: true,
        referenceId,
        message: 'Your Vitlojas account and associated personal data have been permanently deleted.',
      });
    } catch (err) {
      return next(err);
    }
  };

  verifySelf = async (_req: IdentityAuthRequest, res: Response) => {
    // Closed unconditionally: no provider/lab/clinic can ever self-approve without explicit Admin review (Item 6).
    return res.status(403).json({
      success: false,
      code: 'SELF_VERIFICATION_DISABLED',
      message: 'Self-verification is disabled. Account activation requires explicit administrator approval.',
    });
  };

  sendRegisterEmailOtp = async (_req: Request, res: Response) => {
    return res.status(400).json({
      success: false,
      code: 'EMAIL_OTP_DISABLED',
      message: 'Gmail OTP verification is disabled. OTP is sent exclusively to your registered mobile number via SMS.',
    });
  };

  verifyRegisterEmailOtp = async (_req: Request, res: Response) => {
    return res.status(400).json({
      success: false,
      code: 'EMAIL_OTP_DISABLED',
      message: 'Gmail OTP verification is not required. Registration is authenticated exclusively via SMS OTP.',
    });
  };

  retiredPasswordRoute = async (_req: Request, res: Response) => {
    return res.status(410).json({
      success: false,
      code: 'PASSWORD_AUTH_RETIRED',
      message: 'Password-based authentication is retired. Vitlojas uses Mobile Number + SMS OTP authentication.',
    });
  };
}
