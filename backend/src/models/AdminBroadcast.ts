import mongoose, { Schema, Document } from 'mongoose';

export interface IAdminBroadcastRecipient {
  userId: mongoose.Types.ObjectId;
  name: string;
  carePulseId?: string;
  role: string;
  status: 'DELIVERED' | 'FAILED';
  error?: string;
}

export interface IAdminBroadcast extends Document {
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
  targetAudience: 'PATIENTS' | 'PROVIDERS';
  selectionType: 'ALL' | 'CATEGORY' | 'CUSTOM';
  categorySlug?: string;
  categoryName?: string;
  recipientCount: number;
  successfulSends: number;
  failedSends: number;
  deliveryStatus: 'QUEUED' | 'SENT' | 'PARTIALLY_FAILED' | 'FAILED';
  channels: {
    inApp: { sent: number; failed: number };
    socket: { sent: number; failed: number };
    push: { sent: number; skipped: number; failed?: number; reason: string };
  };
  recipientsSummary: IAdminBroadcastRecipient[];
  createdBy: {
    adminId: mongoose.Types.ObjectId;
    name: string;
    email: string;
  };
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const AdminBroadcastSchema: Schema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 600 },
    actionLabel: { type: String, trim: true, maxlength: 50 },
    actionUrl: { type: String, trim: true, maxlength: 150 },
    targetAudience: {
      type: String,
      enum: ['PATIENTS', 'PROVIDERS'],
      required: true,
      index: true,
    },
    selectionType: {
      type: String,
      enum: ['ALL', 'CATEGORY', 'CUSTOM'],
      required: true,
      default: 'ALL',
    },
    categorySlug: { type: String, trim: true },
    categoryName: { type: String, trim: true },
    recipientCount: { type: Number, required: true, default: 0 },
    successfulSends: { type: Number, required: true, default: 0 },
    failedSends: { type: Number, required: true, default: 0 },
    deliveryStatus: {
      type: String,
      enum: ['QUEUED', 'SENT', 'PARTIALLY_FAILED', 'FAILED'],
      required: true,
      default: 'QUEUED',
      index: true,
    },
    channels: {
      inApp: {
        sent: { type: Number, default: 0 },
        failed: { type: Number, default: 0 },
      },
      socket: {
        sent: { type: Number, default: 0 },
        failed: { type: Number, default: 0 },
      },
      push: {
        sent: { type: Number, default: 0 },
        skipped: { type: Number, default: 0 },
        failed: { type: Number, default: 0 },
        reason: { type: String, default: '' },
      },
    },
    recipientsSummary: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User' },
        name: { type: String, default: 'User' },
        carePulseId: { type: String },
        role: { type: String },
        status: { type: String, enum: ['DELIVERED', 'FAILED'], default: 'DELIVERED' },
        error: { type: String },
      },
    ],
    createdBy: {
      adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
      name: { type: String, default: 'Admin' },
      email: { type: String, default: '' },
    },
    idempotencyKey: { type: String, sparse: true, index: true },
  },
  { timestamps: true }
);

AdminBroadcastSchema.index({ createdAt: -1 });

export default mongoose.model<IAdminBroadcast>('AdminBroadcast', AdminBroadcastSchema);
