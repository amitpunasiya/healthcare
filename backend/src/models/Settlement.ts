import mongoose, { Schema, Document } from 'mongoose';
import { UserRole, SettlementStatus, PaymentMethod, PlatformSettlementStatus } from '../constants/enums';

export interface ISettlement extends Document {
  settlementId: string;
  bookingId: mongoose.Types.ObjectId;
  paymentId: mongoose.Types.ObjectId;
  entityRole: UserRole; // PROVIDER, CLINIC, LAB
  entityUserId: mongoose.Types.ObjectId;

  grossAmount: number;
  platformFee: number;
  platformCommission?: number;
  taxAmount: number;
  netEarning: number;
  providerAmount?: number;
  commissionType?: 'PERCENTAGE' | 'FIXED';
  commissionRate?: number;
  commissionFixedAmount?: number;
  categoryName?: string;
  categorySlug?: string;
  bookingPlan?: 'SINGLE' | 'WEEKLY' | 'MONTHLY';
  perVisitAmount?: number;
  perVisitCommission?: number;
  perVisitProviderEarning?: number;

  // Cash Payment & Platform Payable Extensions
  paymentMethod?: PaymentMethod;
  cashCollectedByProvider?: number;
  platformPayableAmount?: number;
  platformSettlementStatus?: PlatformSettlementStatus;
  cashRecordedAt?: Date;
  paymentDeadline?: Date;
  platformPaymentTxnId?: string;
  paidToPlatformAt?: Date;

  // Audit Trail & Gateway Order Verification
  verifiedByAdminId?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  platformOrderId?: string;
  platformOrderAmount?: number;
  platformOrderCurrency?: string;

  status: SettlementStatus;
  settledAt?: Date;
  settlementReference?: string;
  notes?: string;

  createdAt: Date;
  updatedAt: Date;
}

const SettlementSchema: Schema = new Schema(
  {
    settlementId: { type: String, required: true, unique: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', required: true },
    entityRole: { type: String, enum: [UserRole.PROVIDER, UserRole.CLINIC, UserRole.LAB], required: true },
    entityUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    grossAmount: { type: Number, required: true },
    platformFee: { type: Number, required: true, default: 0 },
    platformCommission: { type: Number, default: 0 },
    taxAmount: { type: Number, required: true, default: 0 },
    netEarning: { type: Number, required: true },
    providerAmount: { type: Number, default: 0 },
    commissionType: { type: String, enum: ['PERCENTAGE', 'FIXED'], default: 'PERCENTAGE' },
    commissionRate: { type: Number, default: 0 },
    commissionFixedAmount: { type: Number, default: 0 },
    categoryName: { type: String },
    categorySlug: { type: String },
    bookingPlan: { type: String, enum: ['SINGLE', 'WEEKLY', 'MONTHLY'], default: 'SINGLE', index: true },
    perVisitAmount: { type: Number },
    perVisitCommission: { type: Number },
    perVisitProviderEarning: { type: Number },

    paymentMethod: { type: String, enum: Object.values(PaymentMethod), default: PaymentMethod.RAZORPAY },
    cashCollectedByProvider: { type: Number, default: 0 },
    platformPayableAmount: { type: Number, default: 0 },
    platformSettlementStatus: {
      type: String,
      enum: Object.values(PlatformSettlementStatus),
      default: PlatformSettlementStatus.NOT_APPLICABLE,
      index: true,
    },
    cashRecordedAt: { type: Date },
    paymentDeadline: { type: Date, index: true },
    platformPaymentTxnId: { type: String, index: true },
    paidToPlatformAt: { type: Date },

    // Audit Trail & Order Verification Fields
    verifiedByAdminId: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    platformOrderId: { type: String, index: true },
    platformOrderAmount: { type: Number },
    platformOrderCurrency: { type: String, default: 'INR' },

    status: { type: String, enum: Object.values(SettlementStatus), default: SettlementStatus.PENDING, index: true },
    settledAt: { type: Date },
    settlementReference: { type: String },
    notes: { type: String },
  },
  { timestamps: true }
);

SettlementSchema.index({ entityUserId: 1, status: 1 });
SettlementSchema.index({ entityUserId: 1, platformSettlementStatus: 1 });
SettlementSchema.index({ platformSettlementStatus: 1, paymentDeadline: 1 });

export default mongoose.model<ISettlement>('Settlement', SettlementSchema);
