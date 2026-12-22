import mongoose, { Schema, Document } from 'mongoose';

export interface IDiagnosticCartItem {
  serviceId: mongoose.Types.ObjectId;
  name: string;
  serviceName?: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  testCategory?: string;
}

export interface IDiagnosticCart extends Document {
  customerId: mongoose.Types.ObjectId;
  labId: mongoose.Types.ObjectId; // Strict single-centre constraint
  items: IDiagnosticCartItem[];
  subtotal: number;
  visitingCharge: number;
  couponCode?: string;
  couponDiscount: number;
  totalAmount: number;
  createdAt: Date;
  updatedAt: Date;
}

const DiagnosticCartItemSchema = new Schema(
  {
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
    name: { type: String, required: true },
    serviceName: { type: String },
    price: { type: Number, required: true },
    originalPrice: { type: Number },
    discountPercent: { type: Number, default: 0 },
    testCategory: { type: String },
  },
  { _id: false }
);

const DiagnosticCartSchema: Schema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    labId: { type: Schema.Types.ObjectId, ref: 'LabProfile', required: true },
    items: [DiagnosticCartItemSchema],
    subtotal: { type: Number, required: true, default: 0 },
    visitingCharge: { type: Number, required: true, default: 0 },
    couponCode: { type: String, trim: true },
    couponDiscount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model<IDiagnosticCart>('DiagnosticCart', DiagnosticCartSchema);

