import mongoose, { Schema, Document } from 'mongoose';
import { PolicyAudience } from './Policy';

export interface IPolicyAcceptance extends Document {
  userId: mongoose.Types.ObjectId;
  role: string;
  audience: PolicyAudience;
  policyId: mongoose.Types.ObjectId;
  policySlug: string;
  policyVersion: string;
  status: string;
  effectiveDate: Date;
  acceptedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PolicyAcceptanceSchema: Schema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      required: true,
      trim: true,
    },
    audience: {
      type: String,
      enum: ['PATIENT', 'CUSTOMER', 'PROVIDER', 'LAB', 'ALL'],
      required: true,
      index: true,
    },
    policyId: {
      type: Schema.Types.ObjectId,
      ref: 'Policy',
      required: true,
      index: true,
    },
    policySlug: {
      type: String,
      required: true,
      trim: true,
    },
    policyVersion: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      default: 'ACCEPTED',
      trim: true,
    },
    effectiveDate: {
      type: Date,
      default: Date.now,
    },
    acceptedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { timestamps: true }
);

PolicyAcceptanceSchema.index({ userId: 1, policyId: 1, policyVersion: 1 }, { unique: true });
PolicyAcceptanceSchema.index({ userId: 1, audience: 1, acceptedAt: -1 });

export default mongoose.model<IPolicyAcceptance>('PolicyAcceptance', PolicyAcceptanceSchema);
