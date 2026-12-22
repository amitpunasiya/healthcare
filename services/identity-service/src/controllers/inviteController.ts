import crypto from 'crypto';
import { InviteStatus, PrismaClient } from '@prisma/client';
import { NextFunction, Response } from 'express';
import { IdentityAuthRequest } from '../middlewares/auth';

export class InviteController {
  constructor(private readonly prisma: PrismaClient) {}

  private async generateUniqueReferralCode(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidate = `CP${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const existing = await this.prisma.user.findUnique({ where: { referralCode: candidate } });
      if (!existing) return candidate;
    }
    return `CP${Date.now().toString(36).toUpperCase().slice(-6)}`;
  }

  getMyInviteInfo = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      let user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      if (!user.referralCode) {
        const referralCode = await this.generateUniqueReferralCode();
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: { referralCode },
        });
      }

      const [totalInvited, recentInvites] = await Promise.all([
        this.prisma.invite.count({
          where: { inviterUserId: user.id, status: InviteStatus.REGISTERED },
        }),
        this.prisma.invite.findMany({
          where: { inviterUserId: user.id, status: InviteStatus.REGISTERED },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { invitedUser: { select: { id: true, role: true, createdAt: true } } },
        }),
      ]);

      const appBase = (process.env.APP_INVITE_BASE_URL || 'https://vitlojas.com/invite').replace(/\/$/, '');
      const androidLink =
        process.env.ANDROID_APP_LINK || 'https://play.google.com/store/apps/details?id=com.vitlojas.healthcare';
      const iosLink = process.env.IOS_APP_LINK || null;
      const inviteLink = `${appBase}/${user.referralCode}`;
      const shareMessage = `Vitlojas par trusted healthcare professionals ke saath home healthcare services book karein.\n\nUse my invite code: ${user.referralCode}\n\nDownload Vitlojas App:\nAndroid: ${androidLink}\n\nOr click here to install: ${inviteLink}`;

      return res.json({
        success: true,
        data: {
          referralCode: user.referralCode,
          inviteLink,
          androidAppLink: androidLink,
          iosAppLink: iosLink,
          shareTitle: 'Join Vitlojas Healthcare',
          shareMessage,
          totalInvited,
          recentInvited: recentInvites.map((inv) => ({
            id: inv.id,
            name: 'Vitlojas Member',
            role: inv.invitedUserRole || inv.invitedUser?.role || 'CUSTOMER',
            joinedAt: inv.createdAt,
          })),
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  trackShareAction = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      const channel = String(req.body?.channel || 'NATIVE_SHARE').slice(0, 64);

      if (userId) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (user?.referralCode) {
          await this.prisma.invite.create({
            data: {
              inviterUserId: user.id,
              referralCode: user.referralCode,
              status: InviteStatus.PENDING,
              channel,
            },
          });
        }
      }

      return res.json({ success: true, message: 'Share action logged' });
    } catch (err) {
      return next(err);
    }
  };

  validateReferralCode = async (req: IdentityAuthRequest, res: Response, next: NextFunction) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!code) {
        return res.status(400).json({ success: false, message: 'Referral code is required' });
      }

      const inviter = await this.prisma.user.findUnique({ where: { referralCode: code } });
      if (!inviter) {
        return res.status(404).json({ success: false, message: 'Invalid referral code' });
      }

      return res.json({
        success: true,
        valid: true,
        code,
        inviterName: 'Vitlojas Member',
      });
    } catch (err) {
      return next(err);
    }
  };
}
