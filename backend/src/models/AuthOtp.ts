import mongoose, { Schema, Document } from 'mongoose';

export type OtpPurpose = 'PHONE_LOGIN' | 'PHONE_REGISTRATION' | 'EMAIL_REGISTRATION' | 'ACCOUNT_SELECTION' | 'ACCOUNT_DELETION' | 'PHONE_CHANGE';

export interface IAuthOtp extends Document {
  identifier: string; // Sanitized 10-digit phone or lowercase gmail
  otpHash: string;
  purpose: OtpPurpose;
  expiresAt: Date;
  attempts: number;
  verified: boolean;
  verificationToken?: string;
  lastSentAt: Date;
  createdAt: Date;
}

const AuthOtpSchema: Schema = new Schema(
  {
    identifier: { type: String, required: true, trim: true, index: true },
    otpHash: { type: String, required: true },
    purpose: {
      type: String,
      required: true,
      enum: ['PHONE_LOGIN', 'PHONE_REGISTRATION', 'EMAIL_REGISTRATION', 'ACCOUNT_SELECTION', 'ACCOUNT_DELETION', 'PHONE_CHANGE'],
      index: true,
    },
    expiresAt: { type: Date, required: true, index: { expires: 0 } }, // MongoDB TTL auto-cleanup
    attempts: { type: Number, default: 0 },
    verified: { type: Boolean, default: false },
    verificationToken: { type: String, sparse: true, index: true },
    lastSentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model<IAuthOtp>('AuthOtp', AuthOtpSchema);
