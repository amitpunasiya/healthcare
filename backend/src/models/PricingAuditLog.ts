import mongoose, { Schema, Document } from 'mongoose';

export interface IPricingAuditLog extends Document {
  adminId?: mongoose.Types.ObjectId;
  adminName: string;
  adminEmail?: string;
  targetType: 'SERVICE' | 'CATEGORY' | 'COUPON';
  targetId?: mongoose.Types.ObjectId | string;
  targetName: string;
  categoryName?: string;
  oldValues: Record<string, any>;
  newValues: Record<string, any>;
  reason?: string;
  version?: number;
  ipAddress?: string;
  createdAt: Date;
}

const PricingAuditLogSchema: Schema = new Schema(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'User' },
    adminName: { type: String, required: true },
    adminEmail: { type: String },
    targetType: {
      type: String,
      enum: ['SERVICE', 'CATEGORY', 'COUPON'],
      required: true,
    },
    targetId: { type: Schema.Types.Mixed },
    targetName: { type: String, required: true },
    categoryName: { type: String },
    oldValues: { type: Schema.Types.Mixed, default: {} },
    newValues: { type: Schema.Types.Mixed, default: {} },
    reason: { type: String, default: 'Admin updated pricing configuration' },
    version: { type: Number, default: 1 },
    ipAddress: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.model<IPricingAuditLog>('PricingAuditLog', PricingAuditLogSchema);
