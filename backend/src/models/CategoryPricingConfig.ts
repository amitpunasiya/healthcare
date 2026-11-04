import mongoose, { Schema, Document } from 'mongoose';

export interface ICategoryPlanDefault {
  customerPrice?: number;
  platformCommission?: number;
  providerPayout?: number;
  commissionType?: 'PERCENTAGE' | 'FIXED' | 'MANUAL_COMMISSION' | 'MANUAL_PROVIDER' | 'INDEPENDENT';
  commissionValue?: number;
  discountPercent?: number;
  isActive?: boolean;
}

export interface ICategoryPricingConfig extends Document {
  categoryId: mongoose.Types.ObjectId;
  categorySlug: string;
  defaultCommissionType: 'PERCENTAGE' | 'FIXED' | 'MANUAL_COMMISSION' | 'MANUAL_PROVIDER' | 'INDEPENDENT';
  defaultCommissionValue: number;
  defaultPlatformCommission?: number;
  defaultProviderPayoutShare?: number; // e.g. 80 for 80% or fixed
  plans?: {
    SINGLE?: ICategoryPlanDefault;
    WEEKLY?: ICategoryPlanDefault;
    MONTHLY?: ICategoryPlanDefault;
  };
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CategoryPlanDefaultSchema = new Schema(
  {
    customerPrice: { type: Number },
    platformCommission: { type: Number },
    providerPayout: { type: Number },
    commissionType: {
      type: String,
      enum: ['PERCENTAGE', 'FIXED', 'MANUAL_COMMISSION', 'MANUAL_PROVIDER', 'INDEPENDENT'],
      default: 'PERCENTAGE',
    },
    commissionValue: { type: Number },
    discountPercent: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const CategoryPricingConfigSchema: Schema = new Schema(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: 'ServiceCategory', required: true, unique: true },
    categorySlug: { type: String, required: true, unique: true, trim: true },
    defaultCommissionType: {
      type: String,
      enum: ['PERCENTAGE', 'FIXED', 'MANUAL_COMMISSION', 'MANUAL_PROVIDER', 'INDEPENDENT'],
      default: 'PERCENTAGE',
      required: true,
    },
    defaultCommissionValue: { type: Number, required: true, default: 20 },
    defaultPlatformCommission: { type: Number },
    defaultProviderPayoutShare: { type: Number },
    plans: {
      SINGLE: { type: CategoryPlanDefaultSchema },
      WEEKLY: { type: CategoryPlanDefaultSchema },
      MONTHLY: { type: CategoryPlanDefaultSchema },
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model<ICategoryPricingConfig>('CategoryPricingConfig', CategoryPricingConfigSchema);
