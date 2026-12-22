import mongoose, { Schema, Document } from 'mongoose';
import { ServiceMode, EngagementType } from '../constants/enums';

export interface IPlanPricingDetail {
  customerPrice: number;
  platformCommission: number;
  providerPayout: number;
  discountPercent?: number;
  isActive?: boolean;
}

export interface IService extends Document {
  categoryId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  basePrice: number;
  durationMinutes: number;
  serviceModesSupported: ServiceMode[];
  engagementTypesSupported: EngagementType[];
  prepInstructions?: string;
  sampleCollectionInfo?: string;
  originalPrice?: number;
  discountPercent?: number;
  testCategory?: string;
  visitChargeType?: 'FREE' | 'PAID';
  visitChargeAmount?: number;
  isActive: boolean;
  // Financial & Commission Management Fields
  commissionType?: 'PERCENTAGE' | 'FIXED' | 'MANUAL_COMMISSION' | 'MANUAL_PROVIDER' | 'INDEPENDENT';
  commissionValue?: number;
  platformCommission?: number;
  providerPayout?: number;
  pricingEffectiveDate?: Date;
  pricingVersion?: number;
  planPricing?: {
    SINGLE?: IPlanPricingDetail;
    WEEKLY?: IPlanPricingDetail;
    MONTHLY?: IPlanPricingDetail;
  };
  createdAt: Date;
  updatedAt: Date;
}

const PlanPricingDetailSchema = new Schema(
  {
    customerPrice: { type: Number, required: true },
    platformCommission: { type: Number, required: true },
    providerPayout: { type: Number, required: true },
    discountPercent: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const ServiceSchema: Schema = new Schema(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: 'ServiceCategory', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    basePrice: { type: Number, required: true, default: 0 },
    originalPrice: { type: Number },
    discountPercent: { type: Number, default: 0 },
    testCategory: { type: String },
    visitChargeType: { type: String, enum: ['FREE', 'PAID'], default: 'FREE' },
    visitChargeAmount: { type: Number, default: 0 },
    durationMinutes: { type: Number, default: 45 },
    serviceModesSupported: [
      {
        type: String,
        enum: Object.values(ServiceMode),
        required: true,
      },
    ],
    engagementTypesSupported: [
      {
        type: String,
        enum: Object.values(EngagementType),
        default: [EngagementType.ONE_TIME],
      },
    ],
    prepInstructions: { type: String },
    sampleCollectionInfo: { type: String },
    isActive: { type: Boolean, default: true },
    // Financial & Commission Management Fields
    commissionType: {
      type: String,
      enum: ['PERCENTAGE', 'FIXED', 'MANUAL_COMMISSION', 'MANUAL_PROVIDER', 'INDEPENDENT'],
      default: 'PERCENTAGE',
    },
    commissionValue: { type: Number },
    platformCommission: { type: Number },
    providerPayout: { type: Number },
    pricingEffectiveDate: { type: Date, default: Date.now },
    pricingVersion: { type: Number, default: 1 },
    planPricing: {
      SINGLE: { type: PlanPricingDetailSchema },
      WEEKLY: { type: PlanPricingDetailSchema },
      MONTHLY: { type: PlanPricingDetailSchema },
    },
  },
  { timestamps: true }
);

export default mongoose.model<IService>('Service', ServiceSchema);
