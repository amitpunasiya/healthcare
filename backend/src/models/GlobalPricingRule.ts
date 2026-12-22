import mongoose, { Schema, Document } from 'mongoose';

export interface IGlobalPricingRule extends Document {
  ruleName: string;
  defaultCommissionType: 'PERCENTAGE' | 'FIXED';
  defaultCommissionValue: number;
  freeVisitingThreshold: number; // strictly > threshold is FREE (default ₹350)
  defaultVisitCharge: number; // applied when <= threshold (default ₹30)
  packageDiscounts: {
    WEEKLY: number;
    MONTHLY: number;
  };
  isActive: boolean;
  version: number;
  updatedBy?: mongoose.Types.ObjectId;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const GlobalPricingRuleSchema: Schema = new Schema(
  {
    ruleName: { type: String, required: true, default: 'Default Global Rule' },
    defaultCommissionType: {
      type: String,
      enum: ['PERCENTAGE', 'FIXED'],
      default: 'PERCENTAGE',
      required: true,
    },
    defaultCommissionValue: { type: Number, default: 20, required: true },
    freeVisitingThreshold: { type: Number, default: 350, required: true },
    defaultVisitCharge: { type: Number, default: 30, required: true },
    packageDiscounts: {
      WEEKLY: { type: Number, default: 5 },
      MONTHLY: { type: Number, default: 8 },
    },
    isActive: { type: Boolean, default: true },
    version: { type: Number, default: 1 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String },
  },
  { timestamps: true }
);

export default mongoose.model<IGlobalPricingRule>('GlobalPricingRule', GlobalPricingRuleSchema);

