import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserRole, VerificationStatus } from '../constants/enums';
import User from '../models/User';
import CustomerProfile from '../models/CustomerProfile';
import ProviderProfile from '../models/ProviderProfile';
import ClinicProfile from '../models/ClinicProfile';
import LabProfile from '../models/LabProfile';
import ServiceCategory from '../models/ServiceCategory';
import Invite from '../models/Invite';
import Booking from '../models/Booking';
import DeviceToken from '../models/DeviceToken';
import { recordAuthFailure, recordAuthSuccess } from '../middlewares/rateLimiter';
import { AuthRequest } from '../middlewares/auth';
import { hashPassword, verifyPassword } from '../utils/passwordSecurity';
import { getNextCarePulseId } from '../utils/carePulseIdGenerator';
import AuthOtp from '../models/AuthOtp';
import DiagnosticEmployee from '../models/DiagnosticEmployee';
import { sendPhoneLoginOtp, sendPhoneRegistrationOtp, sendPhoneChangeOtp as sendPhoneChangeOtpSms } from '../services/smsService';
import { resolveProviderPhotoUrl, resolveLabOwnerPhotoUrl } from '../utils/photoUtils';
import { recordInitialPolicyAcceptance } from './policyController';

// Helpers
export const cleanPhoneNumber = (raw: string): string => {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/^\+91/, '').replace(/^0+/, '').replace(/\D/g, '').slice(-10);
};

export const isGmailAddress = (email: string): boolean => {
  if (!email || typeof email !== 'string') return false;
  return /^[a-zA-Z0-9._%+-]+@(gmail|googlemail)\.com$/i.test(email.trim());
};

export const maskEmail = (email: string): string => {
  if (!email || !email.includes('@')) return '***@***.com';
  const [localPart, domain] = email.split('@');
  if (localPart.length <= 2) {
    return `${localPart[0]}***@${domain}`;
  }
  return `${localPart[0]}***${localPart[localPart.length - 1]}@${domain}`;
};

const OTP_COOLDOWN_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;

const checkResendCooldown = async (
  identifier: string,
  purpose: 'PHONE_LOGIN' | 'PHONE_REGISTRATION' | 'EMAIL_REGISTRATION' | 'PHONE_CHANGE'
): Promise<{ allowed: boolean; waitSeconds?: number }> => {
  const existing = await AuthOtp.findOne({ identifier, purpose });
  if (existing && existing.lastSentAt) {
    const elapsedSeconds = Math.floor((Date.now() - existing.lastSentAt.getTime()) / 1000);
    if (elapsedSeconds < OTP_COOLDOWN_SECONDS) {
      return { allowed: false, waitSeconds: OTP_COOLDOWN_SECONDS - elapsedSeconds };
    }
  }
  return { allowed: true };
};

const completeLoginSuccess = async (targetUser: any, res: Response) => {
  if (targetUser.isBlocked) {
    return res.status(403).json({
      success: false,
      message: `Your account has been blocked by an administrator. Reason: ${targetUser.blockedReason || 'Policy violation'}.`,
    });
  }

  targetUser.isPhoneVerified = true;
  targetUser.requiresVerification = false;
  await targetUser.save();

  let profileData: any = {};
  if (targetUser.role === UserRole.CUSTOMER) {
    profileData = await CustomerProfile.findOne({ userId: targetUser._id });
  } else if (targetUser.role === UserRole.PROVIDER) {
    profileData = await ProviderProfile.findOne({ userId: targetUser._id })
      .populate('category')
      .populate('servicesOffered')
      .populate('selfieDocId');
  } else if (targetUser.role === UserRole.CLINIC) {
    profileData = await ClinicProfile.findOne({ userId: targetUser._id }).populate('servicesOffered');
  } else if (targetUser.role === UserRole.LAB) {
    profileData = await LabProfile.findOne({ userId: targetUser._id }).populate('testsOffered');
  } else if (targetUser.role === UserRole.LAB_EMPLOYEE) {
    try {
      const DiagnosticEmployee = (await import('../models/DiagnosticEmployee')).default;
      const empDoc = await DiagnosticEmployee.findOne({ userId: targetUser._id }).populate('labId', 'labName ownerFullName city');
      if (empDoc) {
        if (!targetUser.isPhoneVerified) {
          targetUser.isPhoneVerified = true;
          await targetUser.save().catch(() => {});
        }
        if (empDoc.lifecycleStage === 'PHONE_VERIFICATION_PENDING' || empDoc.lifecycleStage === 'CREATED') {
          empDoc.lifecycleStage = empDoc.idProofDocId || empDoc.dmltCertDocId || empDoc.qualificationDocId ? 'UNDER_REVIEW' : 'DOCUMENTS_PENDING';
          await empDoc.save().catch(() => {});
        }
        profileData = empDoc;
      } else {
        profileData = {};
      }
    } catch (_) {
      profileData = {};
    }
  }

  if (!targetUser.carePulseId) {
    targetUser.carePulseId =
      targetUser.role === UserRole.LAB_EMPLOYEE && profileData?.employeeId
        ? profileData.employeeId
        : await getNextCarePulseId(targetUser.role);
    await targetUser.save();
  }

  const token = generateToken(targetUser._id.toString(), targetUser.role, targetUser.email, targetUser.tokenVersion || 0);

  const resolvedUserPhoto =
    targetUser.role === UserRole.LAB
      ? resolveLabOwnerPhotoUrl(profileData)
      : targetUser.role === UserRole.PROVIDER || targetUser.role === UserRole.LAB_EMPLOYEE
      ? resolveProviderPhotoUrl(profileData)
      : profileData?.photo || null;

  return res.json({
    success: true,
    message: 'Logged in successfully via Phone OTP',
    token,
    user: {
      id: targetUser._id,
      carePulseId: targetUser.carePulseId,
      employeeId: targetUser.role === UserRole.LAB_EMPLOYEE ? profileData?.employeeId : undefined,
      labName: targetUser.role === UserRole.LAB_EMPLOYEE ? (profileData?.labId as any)?.labName : undefined,
      email: targetUser.email,
      phone: targetUser.phone,
      role: targetUser.role,
      fullName: profileData?.ownerFullName || profileData?.fullName || profileData?.name || profileData?.clinicName || profileData?.labName || 'Vitlojas User',
      photo: resolvedUserPhoto,
      verificationStatus:
        targetUser.role === UserRole.LAB_EMPLOYEE
          ? profileData?.verificationStatus || targetUser.verificationStatus
          : targetUser.verificationStatus,
      rejectionReason: targetUser.rejectionReason,
      isAvailable: targetUser.role === UserRole.PROVIDER ? Boolean(profileData?.isAvailable) : undefined,
      availabilityStatus:
        targetUser.role === UserRole.PROVIDER
          ? profileData?.availabilityStatus || (profileData?.isAvailable ? 'available' : 'offline')
          : undefined,
      createdAt: targetUser.createdAt,
      preferences: targetUser.preferences,
      profile: profileData || null,
      isPhoneVerified: true,
      isEmailVerified: targetUser.isEmailVerified,
    },
  });
};

const checkVerificationStatus = async (
  phone: string,
  phoneVerificationToken?: string,
  phoneOtp?: string
): Promise<{ phoneVerified: boolean; verified: boolean; message: string }> => {
  let phoneVerified = false;

  if (phoneVerificationToken) {
    const pRecord = await AuthOtp.findOne({
      identifier: phone,
      verificationToken: phoneVerificationToken,
      purpose: 'PHONE_REGISTRATION',
      verified: true,
    });
    if (pRecord) phoneVerified = true;
  }

  if (!phoneVerified && phoneOtp) {
    const pRecord = await AuthOtp.findOne({
      identifier: phone,
      purpose: 'PHONE_REGISTRATION',
    });
    if (pRecord) {
      const { isValid } = await verifyPassword(phoneOtp.trim(), pRecord.otpHash);
      if (isValid) phoneVerified = true;
    }
  }

  const verified = phoneVerified;
  const message = phoneVerified
    ? ''
    : 'Mobile number must be verified via Phone SMS OTP before completing registration.';

  return { phoneVerified, verified, message };
};

export const sendLoginOtp = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { phone, expectedRole } = req.body;
    if (req.body.email || (phone && String(phone).includes('@'))) {
      return res.status(400).json({
        success: false,
        message: 'Gmail ID / Email cannot be used for login. Vitlojas login is permitted only using your registered mobile number.',
      });
    }

    const cPhone = cleanPhoneNumber(phone);
    if (!cPhone || cPhone.length !== 10) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid 10-digit registered Indian mobile number.',
      });
    }

    const normalizedExpected = expectedRole ? String(expectedRole).toUpperCase().trim() : '';
    const query: any = { phone: cPhone };
    if (normalizedExpected && Object.values(UserRole).includes(normalizedExpected as UserRole)) {
      query.role = normalizedExpected;
    }

    let user = await User.findOne({ ...query, isActive: true });
    if (!user) {
      // Check if an inactive or different-role account exists so we give clear, helpful feedback
      const inactiveMatch = await User.findOne(query);
      if (inactiveMatch && !inactiveMatch.isActive) {
        return res.status(403).json({
          success: false,
          message:
            inactiveMatch.role === UserRole.LAB_EMPLOYEE
              ? 'Your Lab Employee account is currently inactive or suspended. Please contact your Lab Owner or Vitlojas Admin.'
              : 'Your account is currently deactivated. Please contact Vitlojas Support.',
        });
      }
      if (normalizedExpected) {
        const anyRoleMatch = await User.findOne({ phone: cPhone, isActive: true });
        if (anyRoleMatch) {
          return res.status(400).json({
            success: false,
            message: `This mobile number is registered as ${anyRoleMatch.role.replace('_', ' ')}, not ${normalizedExpected.replace('_', ' ')}. Please select the matching account type.`,
          });
        }
      }
      return res.status(404).json({
        success: false,
        message:
          normalizedExpected === UserRole.LAB_EMPLOYEE
            ? 'No Lab Employee account is registered with this mobile number. Ask your Lab Owner to add you in Phlebotomist Fleet first.'
            : 'This mobile number is not registered on Vitlojas. Please register first.',
      });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: `Your account has been blocked by an administrator. Reason: ${user.blockedReason || 'Policy violation'}. Contact support.`,
      });
    }

    // Cooldown check (60 seconds)
    const cooldown = await checkResendCooldown(cPhone, 'PHONE_LOGIN');
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        message: `Please wait ${cooldown.waitSeconds} seconds before requesting a new login OTP.`,
        waitSeconds: cooldown.waitSeconds,
      });
    }

    // Generate secure 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await hashPassword(otp);

    await AuthOtp.deleteMany({ identifier: cPhone, purpose: 'PHONE_LOGIN' });
    await AuthOtp.create({
      identifier: cPhone,
      otpHash,
      purpose: 'PHONE_LOGIN',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      attempts: 0,
      lastSentAt: new Date(),
    });

    await sendPhoneLoginOtp(cPhone, otp);

    return res.json({
      success: true,
      message: 'Login OTP sent to your registered mobile number.',
      devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
    });
  } catch (err) {
    next(err);
  }
};

export const verifyLoginOtp = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { phone, otp, accountId, accountSelectionToken, expectedRole } = req.body;
    if (req.body.email || (phone && String(phone).includes('@'))) {
      return res.status(400).json({
        success: false,
        message: 'Gmail ID / Email cannot be used for login. Vitlojas login is strictly via registered mobile number OTP.',
      });
    }

    const cPhone = cleanPhoneNumber(phone);
    if (!cPhone) {
      return res.status(400).json({
        success: false,
        message: 'A valid 10-digit registered Indian mobile number is required.',
      });
    }

    const normalizedExpected = expectedRole ? String(expectedRole).toUpperCase().trim() : '';
    const matchFilter: any = { phone: cPhone, isActive: true };
    if (normalizedExpected && Object.values(UserRole).includes(normalizedExpected as UserRole)) {
      matchFilter.role = normalizedExpected;
    }

    const matchingUsers = await User.find(matchFilter);
    if (matchingUsers.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No active account found for this mobile number and selected account type.',
      });
    }

    // Branch 1: Legacy account selection via verified single-use accountSelectionToken
    if (accountSelectionToken) {
      const selectionRecord = await AuthOtp.findOne({
        identifier: cPhone,
        verificationToken: accountSelectionToken,
        purpose: 'ACCOUNT_SELECTION',
      });

      if (!selectionRecord) {
        return res.status(400).json({
          success: false,
          message: 'Account selection session expired or invalid. Please log in again with OTP.',
        });
      }

      if (selectionRecord.expiresAt && selectionRecord.expiresAt < new Date()) {
        await AuthOtp.deleteOne({ _id: selectionRecord._id });
        return res.status(400).json({
          success: false,
          message: 'Account selection session expired. Please log in again with OTP.',
        });
      }

      // Invalidate single-use token immediately
      await AuthOtp.deleteOne({ _id: selectionRecord._id });

      if (!accountId) {
        return res.status(400).json({
          success: false,
          message: 'Please choose which profile to sign into.',
        });
      }

      const targetUser = matchingUsers.find((u) => u._id.toString() === accountId);
      if (!targetUser) {
        return res.status(403).json({
          success: false,
          message: 'Unauthorized account access. The selected profile does not belong to this verified mobile number.',
        });
      }

      return await completeLoginSuccess(targetUser, res);
    }

    // Branch 2: Standard OTP verification
    if (!otp) {
      return res.status(400).json({
        success: false,
        message: 'Both registered mobile number and OTP are required.',
      });
    }

    const otpRecord = await AuthOtp.findOne({ identifier: cPhone, purpose: 'PHONE_LOGIN' });
    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: 'OTP has expired or was not requested. Please request a new OTP.',
      });
    }

    if (otpRecord.expiresAt && otpRecord.expiresAt < new Date()) {
      await AuthOtp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({
        success: false,
        message: 'OTP has expired. Please request a new OTP.',
      });
    }

    if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
      await AuthOtp.deleteOne({ _id: otpRecord._id });
      return res.status(429).json({
        success: false,
        message: 'Maximum OTP verification attempts exceeded. This OTP has been invalidated. Please request a new OTP.',
      });
    }

    const { isValid } = await verifyPassword(String(otp).trim(), otpRecord.otpHash);
    if (!isValid) {
      otpRecord.attempts += 1;
      const remainingAttempts = MAX_OTP_ATTEMPTS - otpRecord.attempts;
      if (remainingAttempts <= 0) {
        await AuthOtp.deleteOne({ _id: otpRecord._id });
        return res.status(429).json({
          success: false,
          message: 'Maximum verification attempts exceeded. This OTP has been invalidated. Please request a new OTP.',
        });
      }
      await otpRecord.save();
      return res.status(400).json({
        success: false,
        message: `Invalid OTP. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
        remainingAttempts,
      });
    }

    // Valid OTP - remove from database
    await AuthOtp.deleteOne({ _id: otpRecord._id });

    // Safe resolution for legacy accounts with duplicate phone numbers without auto-merging:
    if (matchingUsers.length > 1) {
      if (accountId) {
        const targetUser = matchingUsers.find((u) => u._id.toString() === accountId);
        if (!targetUser) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized account access. The selected profile does not belong to this verified mobile number.',
          });
        }
        return await completeLoginSuccess(targetUser, res);
      }

      // Issue single-use cryptographically secure accountSelectionToken (5 min expiry)
      const secSelectionToken = 'ast_' + crypto.randomBytes(24).toString('hex');
      await AuthOtp.deleteMany({ identifier: cPhone, purpose: 'ACCOUNT_SELECTION' });
      await AuthOtp.create({
        identifier: cPhone,
        otpHash: 'SELECTION_TOKEN',
        purpose: 'ACCOUNT_SELECTION',
        verificationToken: secSelectionToken,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        lastSentAt: new Date(),
      });

      const accountsList = await Promise.all(
        matchingUsers.map(async (u) => {
          let fullName = maskEmail(u.email);
          if (u.role === UserRole.CUSTOMER) {
            const p = await CustomerProfile.findOne({ userId: u._id });
            if (p?.fullName) fullName = p.fullName;
          } else if (u.role === UserRole.PROVIDER) {
            const p = await ProviderProfile.findOne({ userId: u._id });
            if (p?.fullName) fullName = p.fullName;
          } else if (u.role === UserRole.CLINIC) {
            const p = await ClinicProfile.findOne({ userId: u._id });
            if (p?.clinicName) fullName = p.clinicName;
          } else if (u.role === UserRole.LAB) {
            const p = await LabProfile.findOne({ userId: u._id });
            if (p?.labName) fullName = p.labName;
          }
          return {
            id: u._id,
            role: u.role,
            email: maskEmail(u.email),
            fullName,
            carePulseId: u.carePulseId || 'CP-LEGACY',
          };
        })
      );

      return res.json({
        success: true,
        requiresAccountSelection: true,
        accountSelectionToken: secSelectionToken,
        message: 'Multiple existing profiles found for this phone number. Please choose which account to sign into.',
        accounts: accountsList,
      });
    }

    const targetUser = matchingUsers[0];
    return await completeLoginSuccess(targetUser, res);
  } catch (err) {
    next(err);
  }
};

export const sendRegisterPhoneOtp = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { phone } = req.body;
    const cPhone = cleanPhoneNumber(phone);
    if (!cPhone || cPhone.length !== 10) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid 10-digit Indian mobile number.',
      });
    }

    // MANDATORY GLOBAL UNIQUENESS CHECK
    const existing = await User.findOne({ phone: cPhone });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'This mobile number is already registered across the platform. One mobile number = One account. Please log in instead.',
      });
    }

    // Cooldown check (60 seconds)
    const cooldown = await checkResendCooldown(cPhone, 'PHONE_REGISTRATION');
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        message: `Please wait ${cooldown.waitSeconds} seconds before requesting a new verification OTP.`,
        waitSeconds: cooldown.waitSeconds,
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await hashPassword(otp);

    await AuthOtp.deleteMany({ identifier: cPhone, purpose: 'PHONE_REGISTRATION' });
    await AuthOtp.create({
      identifier: cPhone,
      otpHash,
      purpose: 'PHONE_REGISTRATION',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      attempts: 0,
      lastSentAt: new Date(),
    });

    await sendPhoneRegistrationOtp(cPhone, otp);

    return res.json({
      success: true,
      message: 'Phone verification OTP sent successfully.',
      devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
    });
  } catch (err) {
    next(err);
  }
};

export const verifyRegisterPhoneOtp = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { phone, otp } = req.body;
    const cPhone = cleanPhoneNumber(phone);
    if (!cPhone || !otp) {
      return res.status(400).json({ success: false, message: 'Both mobile number and OTP are required.' });
    }

    const record = await AuthOtp.findOne({ identifier: cPhone, purpose: 'PHONE_REGISTRATION' });
    if (!record) {
      return res.status(400).json({ success: false, message: 'Phone verification OTP expired or not found. Please request a new OTP.' });
    }

    if (record.expiresAt && record.expiresAt < new Date()) {
      await AuthOtp.deleteOne({ _id: record._id });
      return res.status(400).json({ success: false, message: 'Phone verification OTP has expired. Please request a new OTP.' });
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await AuthOtp.deleteOne({ _id: record._id });
      return res.status(429).json({ success: false, message: 'Maximum verification attempts exceeded. Please request a new OTP.' });
    }

    const { isValid } = await verifyPassword(String(otp).trim(), record.otpHash);
    if (!isValid) {
      record.attempts += 1;
      const remainingAttempts = MAX_OTP_ATTEMPTS - record.attempts;
      if (remainingAttempts <= 0) {
        await AuthOtp.deleteOne({ _id: record._id });
        return res.status(429).json({ success: false, message: 'Maximum verification attempts exceeded. This OTP has been invalidated. Please request a new OTP.' });
      }
      await record.save();
      return res.status(400).json({
        success: false,
        message: `Invalid phone OTP. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
        remainingAttempts,
      });
    }

    const phoneVerificationToken = 'pv_' + crypto.randomBytes(24).toString('hex');
    record.verified = true;
    record.verificationToken = phoneVerificationToken;
    await record.save();

    return res.json({
      success: true,
      message: 'Mobile number verified successfully!',
      phoneVerificationToken,
    });
  } catch (err) {
    next(err);
  }
};

export const sendRegisterEmailOtp = async (req: Request, res: Response) => {
  return res.status(400).json({
    success: false,
    message: 'Gmail OTP verification is disabled. OTP is sent exclusively to your registered mobile number via SMS. Please enter your Gmail ID and verify your mobile number via SMS OTP.',
  });
};

export const verifyRegisterEmailOtp = async (req: Request, res: Response) => {
  return res.status(400).json({
    success: false,
    message: 'Gmail OTP verification is not required. Registration is authenticated exclusively via SMS OTP sent to your registered mobile number.',
  });
};

const generateToken = (userId: string, role: UserRole, email: string, tokenVersion: number = 0) => {
  return jwt.sign({ id: userId, role, email, tokenVersion }, env.JWT_SECRET, {
    expiresIn: '1d' as any,
  });
};

export const registerCustomer = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password, fullName, phone, gender, dob, referralCode, phoneVerificationToken, emailVerificationToken, phoneOtp, emailOtp } = req.body;

    if (!phone || !email) {
      return res.status(400).json({ success: false, message: 'Both mobile number and Gmail ID are mandatory for registration.' });
    }

    const cPhone = cleanPhoneNumber(phone);
    if (!cPhone || cPhone.length !== 10) {
      return res.status(400).json({ success: false, message: 'Please provide a valid 10-digit Indian mobile number.' });
    }

    const cEmail = email.trim().toLowerCase();
    if (!isGmailAddress(cEmail)) {
      return res.status(400).json({ success: false, message: 'Gmail ID is mandatory. Only valid Gmail addresses (@gmail.com) are accepted for registration.' });
    }

    // MANDATORY GLOBAL UNIQUENESS CHECKS
    const existingPhone = await User.findOne({ phone: cPhone });
    if (existingPhone) {
      return res.status(400).json({
        success: false,
        message: 'This mobile number is already registered across the platform. One mobile number = One account. Please log in instead.',
      });
    }

    const existingEmail = await User.findOne({ email: cEmail });
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        message: 'This Gmail ID is already registered across the platform. One Gmail ID = One account. Please log in using your registered mobile number.',
      });
    }

    // MANDATORY SMS PHONE OTP VERIFICATION CHECK
    const verificationCheck = await checkVerificationStatus(
      cPhone,
      phoneVerificationToken,
      phoneOtp
    );
    if (!verificationCheck.verified) {
      return res.status(400).json({
        success: false,
        message: verificationCheck.message,
      });
    }

    // Check optional referral code
    let referredByUserId: any = null;
    let inviterCode: string = '';
    if (referralCode && typeof referralCode === 'string') {
      const inviter = await User.findOne({ referralCode: referralCode.trim().toUpperCase() });
      if (inviter) {
        referredByUserId = inviter._id;
        inviterCode = inviter.referralCode || referralCode.trim().toUpperCase();
      }
    }

    const carePulseId = await getNextCarePulseId(UserRole.CUSTOMER);
    const user = await User.create({
      carePulseId,
      email: cEmail,
      phone: cPhone,
      isPhoneVerified: true,
      isEmailVerified: false,
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.NOT_REQUIRED,
      isGuest: false,
      referredBy: referredByUserId,
    });

    if (referredByUserId) {
      await Invite.create({
        inviterUserId: referredByUserId,
        referralCode: inviterCode,
        invitedUserId: user._id,
        invitedUserRole: user.role,
        status: 'REGISTERED',
      });
    }

    const profile = await CustomerProfile.create({
      userId: user._id,
      fullName,
      gender,
      dob,
      addresses: [],
    });

    await recordInitialPolicyAcceptance(user._id, user.role);

    const token = generateToken(user._id.toString(), user.role, user.email, user.tokenVersion || 0);

    return res.status(201).json({
      success: true,
      message: 'Customer account created successfully',
      token,
      user: {
        id: user._id,
        carePulseId: user.carePulseId,
        email: user.email,
        phone: user.phone,
        role: user.role,
        fullName: profile.fullName,
        verificationStatus: user.verificationStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const registerProvider = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      email,
      password,
      fullName,
      phone,
      category,
      qualification,
      experienceYears,
      experienceType,
      experienceValue,
      education,
      degreeDocId,
      studentIdDocId,
      experienceWorkplaces,
      aadhaarDocId,
      panDocId,
      isNurse,
      nursingDetails,
      bio,
      chargesPerSession,
      homeVisitAvailable,
      clinicVisitAvailable,
      serviceLocations,
      phoneVerificationToken,
      emailVerificationToken,
      phoneOtp,
      emailOtp,
    } = req.body;

    if (!email || !fullName || !phone) {
      return res.status(400).json({ success: false, message: 'Missing required basic fields: email, fullName, phone' });
    }

    // Clean & Validate Mobile Number
    const cPhone = cleanPhoneNumber(phone);
    if (!cPhone || cPhone.length !== 10) {
      return res.status(400).json({
        success: false,
        message: 'A valid 10-digit Indian mobile number is mandatory.',
      });
    }

    // Clean & Validate Gmail ID
    const cEmail = email.trim().toLowerCase();
    if (!isGmailAddress(cEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Gmail ID is mandatory. Only valid Gmail addresses (@gmail.com) are accepted for registration.',
      });
    }

    // MANDATORY GLOBAL UNIQUENESS CHECK
    const existingPhone = await User.findOne({ phone: cPhone });
    if (existingPhone) {
      return res.status(400).json({
        success: false,
        message: 'This mobile number is already registered across the platform. One mobile number = One account. Please log in instead.',
      });
    }

    const existingEmail = await User.findOne({ email: cEmail });
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        message: 'This Gmail ID is already registered across the platform. One Gmail ID = One account. Please log in using your registered mobile number.',
      });
    }

    // MANDATORY SMS PHONE OTP VERIFICATION CHECK
    const verificationCheck = await checkVerificationStatus(
      cPhone,
      phoneVerificationToken,
      phoneOtp
    );
    if (!verificationCheck.verified) {
      return res.status(400).json({
        success: false,
        message: verificationCheck.message,
      });
    }

    // Validate category exists and is active (supports ObjectId, slug, or name fallback)
    let selectedCategory: any = null;
    let categoryQuery = category ? category.toString().trim() : '';
    if (/^adult[_-]?care/i.test(categoryQuery)) {
      categoryQuery = 'elder-care';
    }

    if (categoryQuery && mongoose.Types.ObjectId.isValid(categoryQuery)) {
      selectedCategory = await ServiceCategory.findById(categoryQuery);
    }
    if (!selectedCategory && categoryQuery) {
      selectedCategory = await ServiceCategory.findOne({
        $or: [
          { slug: categoryQuery.toLowerCase() },
          { name: new RegExp(categoryQuery, 'i') },
        ],
        isActive: true,
      });
    }
    if (!selectedCategory) {
      selectedCategory = await ServiceCategory.findOne({ isActive: true }).sort({ displayOrder: 1 });
    }

    if (!selectedCategory) {
      return res.status(400).json({ success: false, message: 'No active service category found. Please contact support.' });
    }

    // Education details (support both structured and simplified mobile registration)
    const cleanEducation = {
      collegeName: education?.collegeName || req.body.collegeName || 'Healthcare Medical Institute',
      courseName: education?.courseName || qualification || selectedCategory.name || 'Medical Care',
      startYear: Number(education?.startYear || 2020),
      completionYear: Number(education?.completionYear || 2024),
      courseStatus: education?.courseStatus || 'COMPLETED',
      studentIdNumber: education?.studentIdNumber || '',
    };

    // Experience details
    const totalExp = Number(experienceValue || experienceYears || 1);

    // Nurse details if applicable
    const isElderCare = selectedCategory.slug === 'elder-care' || /elder/i.test(selectedCategory.name);
    const cleanNursingDetails = isElderCare && Boolean(isNurse) ? nursingDetails : undefined;

    // Check optional referral code
    let referredByUserId: any = null;
    let inviterCode: string = '';
    const referralCode = req.body.referralCode;
    if (referralCode && typeof referralCode === 'string') {
      const inviter = await User.findOne({ referralCode: referralCode.trim().toUpperCase() });
      if (inviter) {
        referredByUserId = inviter._id;
        inviterCode = inviter.referralCode || referralCode.trim().toUpperCase();
      }
    }

    const carePulseId = await getNextCarePulseId(UserRole.PROVIDER);
    const user = await User.create({
      carePulseId,
      email: cEmail,
      phone: cPhone,
      isPhoneVerified: true,
      isEmailVerified: false,
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.PENDING_VERIFICATION,
      isGuest: false,
      referredBy: referredByUserId,
    });

    if (referredByUserId) {
      await Invite.create({
        inviterUserId: referredByUserId,
        referralCode: inviterCode,
        invitedUserId: user._id,
        invitedUserRole: user.role,
        status: 'REGISTERED',
      });
    }

    const defaultSchedule = [
      { day: 'Monday', available: true, startTime: '09:00', endTime: '18:00' },
      { day: 'Tuesday', available: true, startTime: '09:00', endTime: '18:00' },
      { day: 'Wednesday', available: true, startTime: '09:00', endTime: '18:00' },
      { day: 'Thursday', available: true, startTime: '09:00', endTime: '18:00' },
      { day: 'Friday', available: true, startTime: '09:00', endTime: '18:00' },
      { day: 'Saturday', available: true, startTime: '09:00', endTime: '14:00' },
      { day: 'Sunday', available: false, startTime: '09:00', endTime: '14:00' },
    ];

    let providerGender: 'MALE' | 'FEMALE' | 'UNDISCLOSED' = 'UNDISCLOSED';
    if (req.body.gender) {
      const g = String(req.body.gender).trim().toUpperCase();
      if (['MALE', 'FEMALE', 'UNDISCLOSED'].includes(g)) {
        providerGender = g as any;
      }
    }

    const profile = await ProviderProfile.create({
      userId: user._id,
      fullName,
      gender: providerGender,
      category: selectedCategory._id,
      qualification: qualification || selectedCategory.name,
      experienceYears: totalExp,
      experienceType: experienceType || 'YEARS',
      experienceValue: totalExp,
      education: cleanEducation,
      degreeDocId: degreeDocId || null,
      studentIdDocId: studentIdDocId || null,
      profilePhotoDocId: req.body.profilePhotoDocId || null,
      selfieDocId: req.body.selfieDocId || req.body.selfie || null,
      experienceCertDocId: req.body.experienceCertDocId || null,
      labCertDocId: req.body.labCertDocId || null,
      experienceWorkplaces: Array.isArray(experienceWorkplaces) ? experienceWorkplaces : [],
      aadhaarDocId: aadhaarDocId || null,
      panDocId: panDocId || null,
      aadhaarNumber: req.body.aadhaarNumber || null,
      panNumber: req.body.panNumber || null,
      isNurse: Boolean(isNurse),
      nursingDetails: cleanNursingDetails || {},
      bio: bio || '',
      chargesPerSession: chargesPerSession ? Number(chargesPerSession) : 500,
      homeVisitAvailable: homeVisitAvailable ?? true,
      clinicVisitAvailable: clinicVisitAvailable ?? false,
      serviceLocations:
        Array.isArray(serviceLocations) && serviceLocations.length > 0
          ? serviceLocations
          : [req.body.city?.trim() || 'Indore'],
      workingHours: defaultSchedule,
    });

    // Associate any pre-uploaded temporary documents with this newly created user ID
    const attachedDocIds = [
      req.body.profilePhotoDocId,
      req.body.selfieDocId,
      req.body.selfie,
      degreeDocId,
      studentIdDocId,
      req.body.experienceCertDocId,
      req.body.labCertDocId,
      aadhaarDocId,
      panDocId,
      nursingDetails?.degreeDocId,
      nursingDetails?.registrationDocId,
      ...(Array.isArray(experienceWorkplaces) ? experienceWorkplaces.map((w: any) => w.certificateDocId) : []),
    ].filter(Boolean);

    if (attachedDocIds.length > 0) {
      await mongoose.model('Document').updateMany(
        { _id: { $in: attachedDocIds } },
        { $set: { userId: user._id } }
      );
    }

    await recordInitialPolicyAcceptance(user._id, user.role);

    const token = generateToken(user._id.toString(), user.role, user.email, user.tokenVersion || 0);

    return res.status(201).json({
      success: true,
      message: 'Provider registration submitted with documents. Your account is pending Admin Verification.',
      token,
      user: {
        id: user._id,
        carePulseId: user.carePulseId,
        email: user.email,
        phone: user.phone,
        role: user.role,
        fullName: profile.fullName,
        verificationStatus: user.verificationStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const registerClinic = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      email,
      password,
      clinicName,
      ownerContactPerson,
      phone,
      addressLine1,
      city,
      state,
      pincode,
      description,
      googleMapsUrl,
      homeVisitAvailable,
      phoneVerificationToken,
      emailVerificationToken,
      phoneOtp,
      emailOtp,
    } = req.body;

    if (!email || !phone || !clinicName) {
      return res.status(400).json({ success: false, message: 'Missing required basic fields: email, phone, clinicName' });
    }

    // Clean & Validate Mobile Number
    const cPhone = cleanPhoneNumber(phone);
    if (!cPhone || cPhone.length !== 10) {
      return res.status(400).json({
        success: false,
        message: 'A valid 10-digit Indian mobile number is mandatory.',
      });
    }

    // Clean & Validate Gmail ID
    const cEmail = email.trim().toLowerCase();
    if (!isGmailAddress(cEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Gmail ID is mandatory. Only valid Gmail addresses (@gmail.com) are accepted for registration.',
      });
    }

    // MANDATORY GLOBAL UNIQUENESS CHECK
    const existingPhone = await User.findOne({ phone: cPhone });
    if (existingPhone) {
      return res.status(400).json({
        success: false,
        message: 'This mobile number is already registered across the platform. One mobile number = One account. Please log in instead.',
      });
    }

    const existingEmail = await User.findOne({ email: cEmail });
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        message: 'This Gmail ID is already registered across the platform. One Gmail ID = One account. Please log in using your registered mobile number.',
      });
    }

    // MANDATORY SMS PHONE OTP VERIFICATION CHECK
    const verificationCheck = await checkVerificationStatus(
      cPhone,
      phoneVerificationToken,
      phoneOtp
    );
    if (!verificationCheck.verified) {
      return res.status(400).json({
        success: false,
        message: verificationCheck.message,
      });
    }

    const carePulseId = await getNextCarePulseId(UserRole.CLINIC);
    const user = await User.create({
      carePulseId,
      email: cEmail,
      phone: cPhone,
      isPhoneVerified: true,
      isEmailVerified: false,
      role: UserRole.CLINIC,
      verificationStatus: VerificationStatus.PENDING_VERIFICATION,
      isGuest: false,
    });

    const profile = await ClinicProfile.create({
      userId: user._id,
      clinicName,
      ownerContactPerson,
      phone: cPhone,
      email: cEmail,
      addressLine1,
      city,
      state,
      pincode,
      description,
      googleMapsUrl,
      homeVisitAvailable,
    });

    const token = generateToken(user._id.toString(), user.role, user.email, user.tokenVersion || 0);

    return res.status(201).json({
      success: true,
      message: 'Clinic registration submitted. Your account is pending Admin Verification.',
      token,
      user: {
        id: user._id,
        carePulseId: user.carePulseId,
        email: user.email,
        phone: user.phone,
        role: user.role,
        clinicName: profile.clinicName,
        verificationStatus: user.verificationStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const registerLab = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      email,
      password,
      labName,
      diagnosticCenterName,
      businessType,
      contactPerson,
      fullName,
      phone,
      labCertNumber,
      labCertDocId,
      labLicenseNumber,
      labLicenseDocId,
      addressLine1,
      addressLine2,
      landmark,
      labAddress,
      city,
      district,
      state,
      pincode,
      latitude,
      longitude,
      ownerFullName,
      ownerDob,
      ownerPhoto,
      ownerPhotoDocId,
      profilePhotoDocId,
      ownerAadhaarDocId,
      ownerPanDocId,
      dmltQualification,
      dmltCertNumber,
      dmltCertDocId,
      ownershipProofDocId,
      addressProofDocId,
      gstNumber,
      gstCertDocId,
      otherDocIds,
      description,
      homeSampleCollectionAvailable,
      labVisitAvailable,
      homeCollectionFee,
      phoneVerificationToken,
      emailVerificationToken,
      phoneOtp,
      emailOtp,
    } = req.body;

    const finalLabName = (labName || diagnosticCenterName || '').trim();
    const finalContactPerson = (contactPerson || fullName || ownerFullName || '').trim();
    const finalAddress = (addressLine1 || labAddress || '').trim();
    const finalCity = (city || '').trim();
    const finalDistrict = (district || city || '').trim();
    const finalState = (state || '').trim();
    const finalPincode = (pincode || '').trim();

    if (!email || !phone) {
      return res.status(400).json({ success: false, message: 'Missing basic credentials: email, phone' });
    }
    if (!finalLabName) {
      return res.status(400).json({ success: false, message: 'Lab name is mandatory' });
    }
    if (!labCertNumber || !labCertDocId) {
      return res.status(400).json({ success: false, message: 'Laboratory License/Registration Number and Certificate Document are mandatory' });
    }
    if (!finalAddress || !finalCity || !finalState || !finalPincode) {
      return res.status(400).json({ success: false, message: 'Complete laboratory address details (Address, City, State, Pincode) are mandatory' });
    }
    if (!ownerFullName || !ownerAadhaarDocId || !ownerPanDocId) {
      return res.status(400).json({ success: false, message: 'Lab Owner Name, Owner Aadhaar Document, and Owner PAN Document are mandatory' });
    }
    if (!dmltQualification || !dmltCertNumber || !dmltCertDocId) {
      return res.status(400).json({ success: false, message: 'DMLT Qualification, Certificate Number, and DMLT Certificate Document are mandatory' });
    }

    // Clean & Validate Mobile Number
    const cPhone = cleanPhoneNumber(phone);
    if (!cPhone || cPhone.length !== 10) {
      return res.status(400).json({
        success: false,
        message: 'A valid 10-digit Indian mobile number is mandatory.',
      });
    }

    // Clean & Validate Gmail ID
    const cEmail = email.trim().toLowerCase();
    if (!isGmailAddress(cEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Gmail ID is mandatory. Only valid Gmail addresses (@gmail.com) are accepted for registration.',
      });
    }

    // MANDATORY GLOBAL UNIQUENESS CHECK
    const existingPhone = await User.findOne({ phone: cPhone });
    if (existingPhone) {
      return res.status(400).json({
        success: false,
        message: 'This mobile number is already registered across the platform. One mobile number = One account. Please log in instead.',
      });
    }

    const existingEmail = await User.findOne({ email: cEmail });
    if (existingEmail) {
      return res.status(400).json({
        success: false,
        message: 'This Gmail ID is already registered across the platform. One Gmail ID = One account. Please log in using your registered mobile number.',
      });
    }

    // MANDATORY SMS PHONE OTP VERIFICATION CHECK
    const verificationCheck = await checkVerificationStatus(
      cPhone,
      phoneVerificationToken,
      phoneOtp
    );
    if (!verificationCheck.verified) {
      return res.status(400).json({
        success: false,
        message: verificationCheck.message,
      });
    }

    const carePulseId = await getNextCarePulseId(UserRole.LAB);
    const user = await User.create({
      carePulseId,
      email: cEmail,
      phone: cPhone,
      isPhoneVerified: true,
      isEmailVerified: false,
      role: UserRole.LAB,
      verificationStatus: VerificationStatus.PENDING_VERIFICATION,
      isGuest: false,
    });

    const resolvedOwnerPhotoDocId = ownerPhotoDocId || profilePhotoDocId || undefined;
    const resolvedOwnerPhotoUrl =
      (ownerPhoto && String(ownerPhoto).trim()) ||
      (resolvedOwnerPhotoDocId ? `/api/v1/documents/profile-photo/${String(resolvedOwnerPhotoDocId).trim()}` : undefined);

    const profile = await LabProfile.create({
      userId: user._id,
      labName: finalLabName,
      businessType: businessType || 'Diagnostic Pathology Laboratory',
      contactPerson: finalContactPerson,
      phone: cPhone,
      email: cEmail,
      labCertNumber,
      labCertDocId,
      labLicenseNumber: labLicenseNumber || undefined,
      labLicenseDocId: labLicenseDocId || undefined,
      addressLine1: finalAddress,
      addressLine2: addressLine2 || undefined,
      landmark: landmark || undefined,
      city: finalCity,
      district: finalDistrict,
      state: finalState,
      pincode: finalPincode,
      latitude: latitude != null ? Number(latitude) : undefined,
      longitude: longitude != null ? Number(longitude) : undefined,
      ownerFullName,
      ownerDob: ownerDob || undefined,
      ownerPhoto: resolvedOwnerPhotoUrl,
      ownerPhotoDocId: resolvedOwnerPhotoDocId,
      ownerAadhaarDocId,
      ownerPanDocId,
      dmltQualification,
      dmltCertNumber,
      dmltCertDocId,
      ownershipProofDocId: ownershipProofDocId || undefined,
      addressProofDocId: addressProofDocId || undefined,
      gstNumber: gstNumber || undefined,
      gstCertDocId: gstCertDocId || undefined,
      otherDocIds: Array.isArray(otherDocIds) ? otherDocIds.filter(Boolean) : [],
      registrationProgress: 100,
      currentRegistrationStep: 4,
      completedSteps: ['personal', 'business', 'documents', 'submitted'],
      registrationCompletedAt: new Date(),
      description,
      homeSampleCollectionAvailable: homeSampleCollectionAvailable ?? true,
      labVisitAvailable: labVisitAvailable ?? true,
      homeCollectionFee: homeCollectionFee ?? 150,
    });

    // Associate any pre-uploaded temporary documents (including owner profile photo) with this newly created user ID
    const attachedDocIds = [
      labCertDocId,
      labLicenseDocId,
      ownerAadhaarDocId,
      ownerPanDocId,
      dmltCertDocId,
      resolvedOwnerPhotoDocId,
      ownershipProofDocId,
      addressProofDocId,
      gstCertDocId,
      ...(Array.isArray(otherDocIds) ? otherDocIds : []),
    ].filter(Boolean);

    if (attachedDocIds.length > 0) {
      await mongoose.model('Document').updateMany(
        { _id: { $in: attachedDocIds } },
        { $set: { userId: user._id } }
      );
    }

    await recordInitialPolicyAcceptance(user._id, user.role);

    const token = generateToken(user._id.toString(), user.role, user.email, user.tokenVersion || 0);

    return res.status(201).json({
      success: true,
      message: 'Diagnostic Lab registration submitted. Your account is pending Admin Verification.',
      token,
      user: {
        id: user._id,
        carePulseId: user.carePulseId,
        email: user.email,
        phone: user.phone,
        role: user.role,
        fullName: profile.ownerFullName || profile.labName,
        labName: profile.labName,
        photo: resolveLabOwnerPhotoUrl(profile),
        verificationStatus: user.verificationStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password, phone, otp, accountId } = req.body;

    // Admin Command Center Authentication (Email + Password permitted strictly for system ADMIN role)
    if (email) {
      const cleanEmail = String(email).toLowerCase().trim();
      const isAdminEmail = cleanEmail === 'admin@vitlojas.com' || cleanEmail === 'admin@healthcare.com' || cleanEmail.startsWith('admin@');

      let adminUser = await User.findOne({
        email: cleanEmail,
        role: UserRole.ADMIN,
      });

      if (!adminUser && cleanEmail.includes('@vitlojas.com')) {
        adminUser = await User.findOne({
          email: cleanEmail.replace('@vitlojas.com', '@healthcare.com'),
          role: UserRole.ADMIN,
        });
      }

      if (!adminUser && cleanEmail.includes('@healthcare.com')) {
        adminUser = await User.findOne({
          email: cleanEmail.replace('@healthcare.com', '@vitlojas.com'),
          role: UserRole.ADMIN,
        });
      }

      if (adminUser || isAdminEmail) {
        if (!password) {
          return res.status(400).json({
            success: false,
            message: 'Password is required for administrator login.',
          });
        }

        if (!adminUser) {
          return res.status(401).json({
            success: false,
            message: 'Invalid administrator credentials.',
          });
        }

        if (!adminUser.isActive || adminUser.isBlocked) {
          return res.status(403).json({
            success: false,
            message: 'Administrator account is currently inactive or suspended.',
          });
        }

        if (!adminUser.passwordHash) {
          return res.status(401).json({
            success: false,
            message: 'Invalid administrator credentials.',
          });
        }

        const { isValid } = await verifyPassword(password, adminUser.passwordHash);
        if (!isValid) {
          return res.status(401).json({
            success: false,
            message: 'Invalid administrator credentials.',
          });
        }

        recordAuthSuccess(cleanEmail);
        return await completeLoginSuccess(adminUser, res);
      }
    }

    // RULE: Gmail ID must NEVER be accepted as a customer/provider login identifier
    if (email || (phone && String(phone).includes('@'))) {
      return res.status(400).json({
        success: false,
        message: 'Gmail ID / Email cannot be used for login. Vitlojas login is strictly permitted via registered mobile number OTP.',
      });
    }

    // RULE: No password login for customer / provider
    if (password && !otp) {
      return res.status(400).json({
        success: false,
        message: 'Password login is disabled. Please log in using your registered mobile number via Phone OTP.',
      });
    }

    // If OTP provided, verify login OTP
    if (phone && otp) {
      return verifyLoginOtp(req, res, next);
    }

    // If only phone provided, send login OTP
    if (phone) {
      return sendLoginOtp(req, res, next);
    }

    return res.status(400).json({
      success: false,
      message: 'Vitlojas login requires your registered mobile number. Please provide your phone number to receive an OTP.',
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Ensure CarePulse ID exists
    if (!user.carePulseId) {
      user.carePulseId = await getNextCarePulseId(user.role);
      await user.save();
    }

    let profileData: any = {};
    if (user.role === UserRole.CUSTOMER) {
      profileData = await CustomerProfile.findOne({ userId: user._id });
    } else if (user.role === UserRole.PROVIDER) {
      profileData = await ProviderProfile.findOne({ userId: user._id })
        .populate('category')
        .populate('servicesOffered')
        .populate('selfieDocId');
    } else if (user.role === UserRole.CLINIC) {
      profileData = await ClinicProfile.findOne({ userId: user._id }).populate('servicesOffered');
    } else if (user.role === UserRole.LAB) {
      profileData = await LabProfile.findOne({ userId: user._id }).populate('testsOffered');
    } else if (user.role === UserRole.LAB_EMPLOYEE) {
      try {
        const DiagnosticEmployee = (await import('../models/DiagnosticEmployee')).default;
        profileData = await DiagnosticEmployee.findOne({ userId: user._id }).populate('labId', 'labName ownerFullName city');
      } catch (_) {
        profileData = {};
      }
    }

    const resolvedMePhoto =
      user.role === UserRole.LAB
        ? resolveLabOwnerPhotoUrl(profileData)
        : user.role === UserRole.PROVIDER || user.role === UserRole.LAB_EMPLOYEE
        ? resolveProviderPhotoUrl(profileData)
        : profileData?.photo || null;

    return res.json({
      success: true,
      user: {
        id: user._id,
        carePulseId: user.carePulseId,
        employeeId: user.role === UserRole.LAB_EMPLOYEE ? profileData?.employeeId : undefined,
        labName: user.role === UserRole.LAB_EMPLOYEE ? (profileData?.labId as any)?.labName : undefined,
        email: user.email,
        phone: user.phone,
        role: user.role,
        fullName: profileData?.ownerFullName || profileData?.fullName || profileData?.name || profileData?.clinicName || profileData?.labName || '',
        photo: resolvedMePhoto,
        verificationStatus:
          user.role === UserRole.LAB_EMPLOYEE
            ? profileData?.verificationStatus || user.verificationStatus
            : user.verificationStatus,
        rejectionReason: user.rejectionReason,
        isAvailable: user.role === UserRole.PROVIDER ? Boolean(profileData?.isAvailable) : undefined,
        availabilityStatus:
          user.role === UserRole.PROVIDER
            ? profileData?.availabilityStatus || (profileData?.isAvailable ? 'available' : 'offline')
            : undefined,
        createdAt: user.createdAt,
        preferences: user.preferences,
        profile: profileData,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const verifySelf = async (req: any, res: Response, next: NextFunction) => {
  try {
    const isDevEnvironment =
      process.env.NODE_ENV === 'development' ||
      process.env.ALLOW_DEV_SELF_VERIFICATION === 'true';

    if (!isDevEnvironment) {
      return res.status(403).json({
        success: false,
        message: 'Self-verification is disabled in production environment. Account verification requires administrator approval.',
      });
    }

    const userId = req.user.id;
    const userRole = req.user.role;

    if (userRole === UserRole.CUSTOMER) {
      return res.status(403).json({
        success: false,
        message: 'Customer accounts do not require professional verification.',
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found' });
    }

    user.verificationStatus = VerificationStatus.VERIFIED;
    user.rejectionReason = undefined;
    await user.save();

    return res.json({
      success: true,
      message: 'Account auto-verified successfully for local development/testing',
      user: {
        id: user._id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        verificationStatus: user.verificationStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Forgot Password Request (Generates secure single-use token)
export const forgotPassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email } = req.body;
    const normalizedEmail = (email || '').toLowerCase().trim();

    // Security: Generic response to prevent account enumeration
    const genericResponse = {
      success: true,
      message: 'If an account exists with this email, a password reset link has been sent.',
    };

    const user = await User.findOne({ email: normalizedEmail, isActive: true });
    if (!user) {
      return res.json(genericResponse);
    }

    // Generate cryptographically secure random token
    const resetToken = crypto.randomBytes(32).toString('hex');

    // Store SHA-256 hash of token in DB
    const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetPasswordTokenHash = resetTokenHash;
    user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour expiration
    await user.save();

    const devResetUrl = `http://localhost:5173/auth/reset-password/${resetToken}`;

    return res.json({
      ...genericResponse,
      ...(process.env.NODE_ENV !== 'production' ? { devResetUrl, resetToken } : {}),
    });
  } catch (error) {
    next(error);
  }
};

// Reset Password Handler (Validates token hash, updates password)
export const resetPassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token, newPassword } = req.body;

    const resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      resetPasswordTokenHash: resetTokenHash,
      resetPasswordExpires: { $gt: new Date() },
      isActive: true,
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Password reset link is invalid or has expired. Please request a new password reset link.',
      });
    }

    const passwordHash = await hashPassword(newPassword);
    user.passwordHash = passwordHash;
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    return res.json({
      success: true,
      message: 'Password has been reset successfully. Please log in with your new password.',
    });
  } catch (error) {
    next(error);
  }
};

// Change Password for authenticated user
export const changePassword = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const { currentPassword, newPassword } = req.body;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      return res.status(404).json({ success: false, message: 'User account not found or deactivated' });
    }

    // Verify current password against stored hash (constant-time verification)
    const { isValid: isMatch } = await verifyPassword(currentPassword, user.passwordHash || '');
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Incorrect current password' });
    }

    // Securely hash new password with bcrypt cost factor >= 12
    const newPasswordHash = await hashPassword(newPassword);
    user.passwordHash = newPasswordHash;
    await user.save();

    return res.json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const updateCustomerProfile = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;

    if (userRole !== UserRole.CUSTOMER && userRole !== UserRole.ADMIN) {
      return res.status(403).json({ success: false, message: 'Only customer accounts can update customer profile' });
    }

    const { fullName, gender, dob, emergencyContact, emergencyContactDetails, photo, addresses } = req.body;

    let profile = await CustomerProfile.findOne({ userId });
    if (!profile) {
      profile = new CustomerProfile({ userId, fullName: fullName || 'Customer' });
    }

    if (fullName !== undefined && String(fullName).trim()) {
      profile.fullName = String(fullName).trim();
    }
    if (gender !== undefined) {
      profile.gender = String(gender).trim();
    }
    if (dob !== undefined) {
      profile.dob = String(dob).trim();
    }
    if (photo !== undefined) {
      profile.photo = photo;
    }
    if (emergencyContact !== undefined) {
      profile.emergencyContact = String(emergencyContact).trim();
    }
    if (emergencyContactDetails !== undefined) {
      profile.emergencyContactDetails = emergencyContactDetails;
    }
    if (addresses !== undefined && Array.isArray(addresses)) {
      profile.addresses = addresses;
    }

    await profile.save();

    const user = await User.findById(userId);

    return res.json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: user!._id,
        carePulseId: user!.carePulseId,
        email: user!.email,
        phone: user!.phone,
        role: user!.role,
        fullName: profile.fullName,
        photo: profile.photo || null,
        verificationStatus: user!.verificationStatus,
        rejectionReason: user!.rejectionReason,
        createdAt: user!.createdAt,
        preferences: user!.preferences,
        profile,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAccountInternal = async (userId: string | mongoose.Types.ObjectId): Promise<{ referenceId: string }> => {
  const user = await User.findById(userId);
  if (!user) {
    throw new Error('User account not found');
  }

  // 1. Guard: Check for ongoing active bookings
  const activeBookings = await Booking.countDocuments({
    $or: [{ customerId: userId }, { providerId: userId }],
    status: { $in: ['PENDING', 'CONFIRMED', 'ACCEPTED', 'IN_PROGRESS'] },
  });

  if (activeBookings > 0) {
    throw new Error(
      'Cannot delete account while an active service booking is in progress. Please complete or cancel all active appointments first.'
    );
  }

  // 2. Remove all push notification device tokens
  await DeviceToken.deleteMany({ userId });

  // 3. Purge one-time authentication records
  await AuthOtp.deleteMany({ identifier: { $in: [user.phone, user.email].filter(Boolean) } });

  // 4. Anonymize personal profile data
  await CustomerProfile.findOneAndUpdate(
    { userId },
    {
      fullName: 'Deleted User',
      photo: null,
      addresses: [],
      emergencyContact: '',
      emergencyContactDetails: null,
    }
  );

  await ProviderProfile.findOneAndUpdate(
    { userId },
    {
      isAvailable: false,
      bio: 'Account Closed',
      photo: null,
      selfieDocId: null,
      idProofDocId: null,
      qualificationDocId: null,
    }
  );

  await ClinicProfile.findOneAndUpdate({ userId }, { clinicName: 'Closed Facility', phone: '', address: '' });
  await LabProfile.findOneAndUpdate({ userId }, { labName: 'Closed Facility', phone: '', address: '' });

  // 5. Permanently scramble and tombstone User record (Financial ledger preserved strictly for statutory tax/GST audit compliance)
  const tombstone = `del_${Date.now()}_${user._id.toString().slice(-6)}`;
  user.email = `${tombstone}@deleted.vitlojas.com`;
  user.phone = `del_${Date.now()}`;
  user.isPhoneVerified = false;
  user.isEmailVerified = false;
  user.isActive = false;
  user.isBlocked = true;
  user.isDeleted = true;
  user.deletedAt = new Date();
  user.blockedReason = 'Account and personal identifying data permanently deleted upon user request';
  user.passwordHash = undefined;
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  return { referenceId: `VTL-DEL-${Date.now().toString(36).toUpperCase()}` };
};

export const deleteAccount = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { referenceId } = await deleteAccountInternal(userId);

    return res.json({
      success: true,
      referenceId,
      message: 'Your Vitlojas account and associated personal data have been permanently deleted.',
    });
  } catch (error: any) {
    if (error.message && error.message.includes('active service booking')) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
};

export const requestPublicAccountDeletion = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { identifier } = req.body;
    if (!identifier || typeof identifier !== 'string' || !identifier.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Registered mobile number or email address is required.',
      });
    }

    const cleanInput = identifier.trim().toLowerCase();
    const cleanPhone = cleanPhoneNumber(cleanInput);

    const targetUser = await User.findOne({
      $or: [
        { phone: cleanPhone },
        { email: cleanInput },
      ],
      isDeleted: { $ne: true },
    });

    if (!targetUser) {
      // Return neutral success message to prevent user enumeration attacks
      return res.json({
        success: true,
        message: 'If an active account exists with the provided contact information, a verification code has been dispatched.',
      });
    }

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await hashPassword(otp);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    const targetIdentifier = cleanPhone || targetUser.phone || targetUser.email;

    await AuthOtp.deleteMany({ identifier: targetIdentifier, purpose: 'ACCOUNT_DELETION' });
    await AuthOtp.create({
      identifier: targetIdentifier,
      otpHash,
      purpose: 'ACCOUNT_DELETION',
      expiresAt,
      lastSentAt: new Date(),
    });

    if (cleanPhone || targetUser.phone) {
      await sendPhoneLoginOtp(cleanPhone || targetUser.phone!, otp);
    } else {
      return res.status(400).json({
        success: false,
        message: 'A registered mobile number is required to receive the deletion verification OTP via SMS.',
      });
    }

    return res.json({
      success: true,
      message: 'A 6-digit deletion verification code has been dispatched to your registered contact.',
      target: targetIdentifier.length === 10 ? `+91 ******${targetIdentifier.slice(-4)}` : maskEmail(targetIdentifier),
    });
  } catch (error) {
    next(error);
  }
};

export const confirmPublicAccountDeletion = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { identifier, otp, reason } = req.body;

    if (!identifier || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Both registered contact and verification code are required.',
      });
    }

    const cleanInput = String(identifier).trim().toLowerCase();
    const cleanPhone = cleanPhoneNumber(cleanInput);
    const targetIdentifier = cleanPhone || cleanInput;

    const otpRecord = await AuthOtp.findOne({
      identifier: targetIdentifier,
      purpose: 'ACCOUNT_DELETION',
    });

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: 'No pending deletion request found or verification code expired. Please request a new code.',
      });
    }

    if (new Date() > otpRecord.expiresAt) {
      await AuthOtp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new code.',
      });
    }

    const { isValid } = await verifyPassword(String(otp).trim(), otpRecord.otpHash);
    if (!isValid) {
      otpRecord.attempts = (otpRecord.attempts || 0) + 1;
      await otpRecord.save();
      if (otpRecord.attempts >= 5) {
        await AuthOtp.deleteOne({ _id: otpRecord._id });
        return res.status(400).json({
          success: false,
          message: 'Too many incorrect attempts. Deletion request invalidated.',
        });
      }
      return res.status(400).json({
        success: false,
        message: 'Incorrect verification code. Please try again.',
      });
    }

    const targetUser = await User.findOne({
      $or: [{ phone: cleanPhone }, { email: cleanInput }],
      isDeleted: { $ne: true },
    });

    if (!targetUser) {
      await AuthOtp.deleteOne({ _id: otpRecord._id });
      return res.status(404).json({
        success: false,
        message: 'Target user account not found or already deleted.',
      });
    }

    const { referenceId } = await deleteAccountInternal(targetUser._id);
    await AuthOtp.deleteOne({ _id: otpRecord._id });

    return res.json({
      success: true,
      referenceId,
      message: 'Your Vitlojas account and associated personal data have been permanently deleted.',
    });
  } catch (error: any) {
    if (error.message && error.message.includes('active service booking')) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
};

export const deactivateAccount = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.isActive = false;
    user.blockedReason = 'User voluntarily requested account deactivation';
    await user.save();

    return res.json({
      success: true,
      message: 'Your account has been deactivated successfully.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Change Mobile Number - Send OTP to New Phone
 * Requires Bearer Token Authentication.
 */
export const sendPhoneChangeOtp = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { newPhone } = req.body;
    if (!newPhone) {
      return res.status(400).json({ success: false, message: 'New mobile number is required.' });
    }

    const cPhone = cleanPhoneNumber(newPhone);
    if (!cPhone || cPhone.length !== 10) {
      return res.status(400).json({ success: false, message: 'Please provide a valid 10-digit Indian mobile number.' });
    }

    const currentUser = await User.findById(userId);
    if (!currentUser || !currentUser.isActive) {
      return res.status(404).json({ success: false, message: 'User account not found or deactivated.' });
    }

    if (currentUser.phone === cPhone) {
      return res.status(400).json({ success: false, message: 'New mobile number cannot be the same as your current registered number.' });
    }

    // Check if new phone is already registered and verified by another user
    const existingWithPhone = await User.findOne({
      phone: cPhone,
      isPhoneVerified: true,
      _id: { $ne: currentUser._id },
    });
    if (existingWithPhone) {
      return res.status(409).json({ success: false, message: 'This mobile number is already registered with another account.' });
    }

    // Cooldown check
    const cooldown = await checkResendCooldown(cPhone, 'PHONE_CHANGE');
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        message: `Please wait ${cooldown.waitSeconds} seconds before requesting a new OTP.`,
        retryAfter: cooldown.waitSeconds,
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await hashPassword(otp);

    await AuthOtp.deleteMany({ identifier: cPhone, purpose: 'PHONE_CHANGE' });
    await AuthOtp.create({
      identifier: cPhone,
      otpHash,
      purpose: 'PHONE_CHANGE',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 mins
      attempts: 0,
      lastSentAt: new Date(),
    });

    await sendPhoneChangeOtpSms(cPhone, otp);

    return res.json({
      success: true,
      message: `Verification OTP sent successfully via SMS to +91 ${cPhone}. Valid for 10 minutes.`,
      devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Change Mobile Number - Verify OTP & Update Phone
 * Updates User record and role-specific profile phone.
 */
export const verifyPhoneChangeOtp = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { newPhone, otp } = req.body;
    if (!newPhone || !otp) {
      return res.status(400).json({ success: false, message: 'Both new mobile number and OTP are required.' });
    }

    const cPhone = cleanPhoneNumber(newPhone);
    if (!cPhone || cPhone.length !== 10) {
      return res.status(400).json({ success: false, message: 'Invalid 10-digit mobile number.' });
    }

    const currentUser = await User.findById(userId);
    if (!currentUser || !currentUser.isActive) {
      return res.status(404).json({ success: false, message: 'User account not found or deactivated.' });
    }

    // Uniqueness double check
    const existingWithPhone = await User.findOne({
      phone: cPhone,
      isPhoneVerified: true,
      _id: { $ne: currentUser._id },
    });
    if (existingWithPhone) {
      return res.status(409).json({ success: false, message: 'This mobile number is already registered with another account.' });
    }

    const otpRecord = await AuthOtp.findOne({ identifier: cPhone, purpose: 'PHONE_CHANGE' });
    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: 'Phone change OTP expired or not found. Please request a new OTP.',
      });
    }

    if (otpRecord.expiresAt && otpRecord.expiresAt < new Date()) {
      await AuthOtp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({
        success: false,
        message: 'Phone change OTP has expired. Please request a new OTP.',
      });
    }

    if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
      await AuthOtp.deleteOne({ _id: otpRecord._id });
      return res.status(429).json({
        success: false,
        message: 'Maximum verification attempts exceeded. This OTP has been invalidated. Please request a new OTP.',
      });
    }

    const { isValid } = await verifyPassword(String(otp).trim(), otpRecord.otpHash);
    if (!isValid) {
      otpRecord.attempts += 1;
      const remainingAttempts = MAX_OTP_ATTEMPTS - otpRecord.attempts;
      if (remainingAttempts <= 0) {
        await AuthOtp.deleteOne({ _id: otpRecord._id });
        return res.status(429).json({
          success: false,
          message: 'Maximum verification attempts exceeded. Please request a new OTP.',
        });
      }
      await otpRecord.save();
      return res.status(400).json({
        success: false,
        message: `Invalid phone OTP. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
        remainingAttempts,
      });
    }

    // OTP verified successfully - cleanup record
    await AuthOtp.deleteOne({ _id: otpRecord._id });

    // Update User
    currentUser.phone = cPhone;
    currentUser.isPhoneVerified = true;
    await currentUser.save();

    // Sync corresponding profile record
    if (currentUser.role === UserRole.CUSTOMER) {
      await CustomerProfile.findOneAndUpdate({ userId: currentUser._id }, { phone: cPhone });
    } else if (currentUser.role === UserRole.PROVIDER) {
      await ProviderProfile.findOneAndUpdate({ userId: currentUser._id }, { phone: cPhone });
    } else if (currentUser.role === UserRole.LAB) {
      await LabProfile.findOneAndUpdate({ userId: currentUser._id }, { phone: cPhone, contactNumber: cPhone });
    } else if (currentUser.role === UserRole.LAB_EMPLOYEE) {
      await DiagnosticEmployee.findOneAndUpdate({ userId: currentUser._id }, { phone: cPhone });
    }

    return res.json({
      success: true,
      message: 'Registered mobile number updated successfully.',
      phone: cPhone,
      user: {
        id: currentUser._id,
        email: currentUser.email,
        phone: currentUser.phone,
        role: currentUser.role,
        isPhoneVerified: currentUser.isPhoneVerified,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get Active Sessions for current authenticated user
 */
export const getActiveSessions = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const userAgent = req.headers['user-agent'] || 'Unknown Browser / Device';
    const isMobile = /mobile|iphone|android/i.test(userAgent);
    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';

    return res.json({
      success: true,
      currentSession: {
        deviceType: isMobile ? 'Mobile Device' : 'Desktop Browser',
        client: userAgent.substring(0, 100),
        ip,
        isCurrent: true,
        lastActive: new Date(),
        status: 'Active Now',
      },
      tokenVersion: user.tokenVersion || 0,
      lastLogoutAllAt: user.lastLogoutAllAt || null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Logout From All Devices
 * Increments user.tokenVersion so all previously issued JWTs fail verification.
 */
export const logoutAllDevices = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.lastLogoutAllAt = new Date();
    await user.save();

    return res.json({
      success: true,
      message: 'You have been successfully logged out from all devices and sessions.',
      tokenVersion: user.tokenVersion,
      loggedOutAt: user.lastLogoutAllAt,
    });
  } catch (error) {
    next(error);
  }
};
