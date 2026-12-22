import mongoose, { Schema, Document } from 'mongoose';

export type PolicyAudience = 'PATIENT' | 'PROVIDER' | 'LAB' | 'ALL';

export interface IPolicy extends Document {
  audience: PolicyAudience;
  slug: string;
  title: string;
  category: string;
  icon: string;
  summary: string;
  content: string;
  bulletPoints: string[];
  order: number;
  version: string;
  effectiveDate: Date;
  lastUpdatedAt: Date;
  isActive: boolean;
  requiresReacceptance: boolean;
  updatedByAdminId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PolicySchema: Schema = new Schema(
  {
    audience: {
      type: String,
      enum: ['PATIENT', 'CUSTOMER', 'PROVIDER', 'LAB', 'ALL'],
      required: true,
      index: true,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      default: 'GENERAL',
      trim: true,
    },
    icon: {
      type: String,
      default: 'file-text',
      trim: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    bulletPoints: {
      type: [String],
      default: [],
    },
    order: {
      type: Number,
      default: 0,
      index: true,
    },
    version: {
      type: String,
      required: true,
      default: '1.0',
      trim: true,
    },
    effectiveDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    lastUpdatedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    requiresReacceptance: {
      type: Boolean,
      default: false,
    },
    updatedByAdminId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

PolicySchema.index({ audience: 1, slug: 1 }, { unique: true });
PolicySchema.index({ audience: 1, isActive: 1, order: 1 });

export default mongoose.model<IPolicy>('Policy', PolicySchema);
