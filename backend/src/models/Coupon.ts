import mongoose, { Schema, Document } from 'mongoose';

export interface ICoupon extends Document {
  code: string;
  description: string;
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: number;
  maxDiscount?: number;
  minBookingAmount?: number;
  startDate?: Date;
  expiryDate?: Date;
  usageLimit?: number;
  usedCount: number;
  perCustomerLimit: number;
  applicableCategories?: string[]; // category IDs or slugs
  applicableServices?: mongoose.Types.ObjectId[];
  applicablePlans?: ('SINGLE' | 'WEEKLY' | 'MONTHLY')[];
  financialAllocation: 'CAREPULSE' | 'PROVIDER' | 'PROPORTIONAL';
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CouponSchema: Schema = new Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    description: { type: String, default: '' },
    discountType: {
      type: String,
      enum: ['PERCENTAGE', 'FIXED'],
      required: true,
      default: 'PERCENTAGE',
    },
    discountValue: { type: Number, required: true, min: 1 },
    maxDiscount: { type: Number, min: 0 },
    minBookingAmount: { type: Number, default: 0, min: 0 },
    startDate: { type: Date, default: Date.now },
    expiryDate: { type: Date },
    usageLimit: { type: Number, default: 1000 },
    usedCount: { type: Number, default: 0 },
    perCustomerLimit: { type: Number, default: 1 },
    applicableCategories: [{ type: String }],
    applicableServices: [{ type: Schema.Types.ObjectId, ref: 'Service' }],
    applicablePlans: [
      {
        type: String,
        enum: ['SINGLE', 'WEEKLY', 'MONTHLY'],
      },
    ],
    financialAllocation: {
      type: String,
      enum: ['CAREPULSE', 'PROVIDER', 'PROPORTIONAL'],
      default: 'CAREPULSE',
      required: true,
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model<ICoupon>('Coupon', CouponSchema);
