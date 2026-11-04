import { Response, NextFunction } from 'express';
import crypto from 'crypto';
import { AuthRequest } from '../middlewares/auth';
import User from '../models/User';
import Invite from '../models/Invite';
import CustomerProfile from '../models/CustomerProfile';
import ProviderProfile from '../models/ProviderProfile';
import { env } from '../config/env';

/**
 * Helper to generate a unique readable referral code like CP78K9A
 */
const generateUniqueReferralCode = async (userEmail: string): Promise<string> => {
  let code = '';
  let isUnique = false;
  let attempts = 0;

  while (!isUnique && attempts < 10) {
    attempts++;
    const randomHex = crypto.randomBytes(3).toString('hex').toUpperCase(); // 6 chars
    code = `CP${randomHex}`;
    const existing = await User.findOne({ referralCode: code });
    if (!existing) {
      isUnique = true;
    }
  }

  if (!isUnique) {
    code = `CP${Date.now().toString(36).toUpperCase().slice(-6)}`;
  }
  return code;
};

/**
 * GET /api/v1/invites/my-info
 * Fetches user referral code, configured app links, invite message and tracking stats.
 */
export const getMyInviteInfo = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Ensure user has a referralCode
    if (!user.referralCode) {
      user.referralCode = await generateUniqueReferralCode(user.email);
      await user.save();
    }

    // Count people invited who completed registration
    const totalInvited = await Invite.countDocuments({
      inviterUserId: user._id,
      status: 'REGISTERED',
    });

    // Fetch recent invited users (names masked for privacy)
    const recentInvites = await Invite.find({
      inviterUserId: user._id,
      status: 'REGISTERED',
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('invitedUserId', 'role createdAt');

    const recentList = await Promise.all(
      recentInvites.map(async (inv) => {
        let displayName = 'Vitlojas Member';
        if (inv.invitedUserId) {
          const invUser: any = inv.invitedUserId;
          if (invUser.role === 'PROVIDER') {
            const p = await ProviderProfile.findOne({ userId: invUser._id }).select('fullName');
            if (p?.fullName) displayName = p.fullName;
          } else {
            const c = await CustomerProfile.findOne({ userId: invUser._id }).select('fullName');
            if (c?.fullName) displayName = c.fullName;
          }
        }

        // Mask display name e.g. "Rohit S."
        const parts = displayName.trim().split(' ');
        const masked = parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];

        return {
          id: inv._id,
          name: masked,
          role: inv.invitedUserRole || 'CUSTOMER',
          joinedAt: inv.createdAt,
        };
      })
    );

    const inviteLink = `${env.APP_INVITE_BASE_URL}/${user.referralCode}`;
    const shareMessage = `Vitlojas par trusted healthcare professionals ke saath home healthcare services book karein.\n\nUse my invite code: ${user.referralCode}\n\nDownload Vitlojas App:\nAndroid: ${env.ANDROID_APP_LINK}\n\nOr click here to install: ${inviteLink}`;

    return res.status(200).json({
      success: true,
      data: {
        referralCode: user.referralCode,
        inviteLink,
        androidAppLink: env.ANDROID_APP_LINK,
        iosAppLink: env.IOS_APP_LINK || null,
        shareTitle: 'Join Vitlojas Healthcare',
        shareMessage,
        totalInvited,
        recentInvited: recentList,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/invites/track-share
 * Records that a native share action occurred
 */
export const trackShareAction = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    const { channel = 'NATIVE_SHARE' } = req.body;

    if (userId) {
      const user = await User.findById(userId);
      if (user?.referralCode) {
        await Invite.create({
          inviterUserId: user._id,
          referralCode: user.referralCode,
          status: 'PENDING',
          channel,
        });
      }
    }

    return res.status(200).json({ success: true, message: 'Share action logged' });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/invites/validate/:code
 * Public endpoint to validate a referral code
 */
export const validateReferralCode = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const code = (req.params.code || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ success: false, message: 'Referral code is required' });
    }

    const inviter = await User.findOne({ referralCode: code });
    if (!inviter) {
      return res.status(404).json({ success: false, message: 'Invalid referral code' });
    }

    let inviterName = 'Vitlojas Member';
    if (inviter.role === 'PROVIDER') {
      const p = await ProviderProfile.findOne({ userId: inviter._id }).select('fullName');
      if (p?.fullName) inviterName = p.fullName;
    } else {
      const c = await CustomerProfile.findOne({ userId: inviter._id }).select('fullName');
      if (c?.fullName) inviterName = c.fullName;
    }

    return res.status(200).json({
      success: true,
      valid: true,
      code,
      inviterName,
    });
  } catch (error) {
    next(error);
  }
};
