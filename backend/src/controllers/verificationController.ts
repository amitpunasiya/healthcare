import { Request, Response, NextFunction } from 'express';
import User from '../models/User';
import ProviderProfile from '../models/ProviderProfile';
import ClinicProfile from '../models/ClinicProfile';
import LabProfile from '../models/LabProfile';
import { UserRole, VerificationStatus } from '../constants/enums';
import { calculateRegistrationBreakdown } from './providerController';

export const getPendingVerifications = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pendingUsers = await User.find({
      role: { $in: [UserRole.PROVIDER, UserRole.CLINIC, UserRole.LAB] },
      verificationStatus: { $in: [VerificationStatus.PENDING_VERIFICATION, 'PENDING' as any] },
    }).select('-passwordHash');

    const result = await Promise.all(
      pendingUsers.map(async (u) => {
        let profile = null;
        let registrationBreakdown = null;
        if (u.role === UserRole.PROVIDER) {
          profile = await ProviderProfile.findOne({ userId: u._id })
            .populate('category')
            .populate('selfieDocId')
            .populate('profilePhotoDocId')
            .populate('degreeDocId')
            .populate('studentIdDocId')
            .populate('aadhaarDocId')
            .populate('panDocId');

          if (profile) {
            registrationBreakdown = await calculateRegistrationBreakdown(profile, u);
          }
        } else if (u.role === UserRole.CLINIC) {
          profile = await ClinicProfile.findOne({ userId: u._id });
        } else if (u.role === UserRole.LAB) {
          profile = await LabProfile.findOne({ userId: u._id });
        }

        return {
          user: u,
          profile,
          registrationBreakdown,
        };
      })
    );

    const providerCount = result.filter((r) => r.user.role === UserRole.PROVIDER).length;
    const clinicCount = result.filter((r) => r.user.role === UserRole.CLINIC).length;
    const labCount = result.filter((r) => r.user.role === UserRole.LAB).length;

    console.log(
      `[Admin Verification] Found ${result.length} pending applications (${providerCount} Providers, ${clinicCount} Clinics, ${labCount} Labs)`
    );

    return res.json({ success: true, count: result.length, pendingVerifications: result });
  } catch (error) {
    next(error);
  }
};

export const updateVerificationStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = req.params;
    const { status, rejectionReason } = req.body;

    if (![VerificationStatus.VERIFIED, VerificationStatus.REJECTED].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid verification status target' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found' });
    }

    user.verificationStatus = status;
    if (status === VerificationStatus.REJECTED) {
      user.rejectionReason = rejectionReason || 'Information provided did not meet verification standards.';
    } else {
      user.rejectionReason = undefined;
    }

    await user.save();

    if (user.role === UserRole.LAB) {
      await LabProfile.findOneAndUpdate(
        { userId: user._id },
        { isVerifiedByAdmin: status === VerificationStatus.VERIFIED }
      );
    }

    console.log(`[Admin Verification] User ${user.email} (${user.role}) status updated to ${status}`);

    return res.json({
      success: true,
      message: `Account verification status updated to ${status}`,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        verificationStatus: user.verificationStatus,
        rejectionReason: user.rejectionReason,
      },
    });
  } catch (error) {
    next(error);
  }
};
