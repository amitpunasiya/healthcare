import mongoose, { Schema, Document } from 'mongoose';
import { UserRole, VerificationStatus } from '../constants/enums';

export interface IUserPreferences {
  notifications: {
    email: boolean;
    sms: boolean;
    push?: boolean;
  };
  language: string;
  theme: string;
}

export interface IUser extends Document {
  authProviderId?: string; // Managed Provider UID (Firebase / Supabase / Clerk)
  email: string;
  phone?: string;
  isPhoneVerified: boolean;
  isEmailVerified: boolean;
  role: UserRole;
  plan: string;
  preferences: IUserPreferences;
  verificationStatus: VerificationStatus;
  rejectionReason?: string;
  isGuest: boolean;
  isActive: boolean;
  isBlocked: boolean;
  blockedAt?: Date | null;
  blockedReason?: string | null;
  blockedBy?: mongoose.Types.ObjectId | null;
  tokenVersion?: number;
  lastLogoutAllAt?: Date | null;
  passwordHash?: string;
  resetPasswordTokenHash?: string;
  resetPasswordExpires?: Date;
  referralCode?: string;
  referredBy?: mongoose.Types.ObjectId | null;
  carePulseId?: string;
  isLegacyAccount?: boolean;
  requiresVerification?: boolean;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema: Schema = new Schema(
  {
    carePulseId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
      trim: true,
    },
    authProviderId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
      trim: true,
    },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    isPhoneVerified: { type: Boolean, default: false },
    isEmailVerified: { type: Boolean, default: false },
    role: { type: String, enum: Object.values(UserRole), required: true, default: UserRole.CUSTOMER },
    plan: { type: String, default: 'standard' },
    preferences: {
      notifications: {
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: true },
        push: { type: Boolean, default: true },
      },
      language: { type: String, default: 'en' },
      theme: { type: String, default: 'light' },
    },
    verificationStatus: {
      type: String,
      enum: Object.values(VerificationStatus),
      default: function (this: IUser) {
        if (this.role === UserRole.CUSTOMER || this.role === UserRole.ADMIN) {
          return VerificationStatus.NOT_REQUIRED;
        }
        return VerificationStatus.PENDING_VERIFICATION;
      },
    },
    rejectionReason: { type: String, default: null },
    isGuest: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isBlocked: { type: Boolean, default: false, index: true },
    blockedAt: { type: Date, default: null },
    blockedReason: { type: String, default: null },
    blockedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isLegacyAccount: { type: Boolean, default: false, index: true },
    requiresVerification: { type: Boolean, default: false },
    tokenVersion: { type: Number, default: 0 },
    lastLogoutAllAt: { type: Date, default: null },
    passwordHash: { type: String, default: null },
    resetPasswordTokenHash: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    referralCode: { type: String, unique: true, sparse: true, index: true, uppercase: true, trim: true },
    referredBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

// Database-level uniqueness: Ensures that no two verified accounts can share the same mobile number.
// Legacy unverified/duplicate accounts (isPhoneVerified: false) are preserved safely without blocking new unique registrations.
UserSchema.index(
  { phone: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isPhoneVerified: true,
      phone: { $type: 'string', $gt: '' },
    },
  }
);

export default mongoose.model<IUser>('User', UserSchema);
