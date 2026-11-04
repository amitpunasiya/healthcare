import mongoose, { Schema, Document } from 'mongoose';

export enum ComplaintType {
  PROVIDER_COMPLAINT = 'PROVIDER_COMPLAINT',
  CUSTOMER_COMPLAINT = 'CUSTOMER_COMPLAINT',
  GENERAL_SUPPORT = 'GENERAL_SUPPORT',
  SAFETY_EMERGENCY = 'SAFETY_EMERGENCY',
}

export enum ComplaintStatus {
  OPEN = 'OPEN',
  UNDER_REVIEW = 'UNDER_REVIEW',
  INVESTIGATING = 'INVESTIGATING',
  RESOLVED = 'RESOLVED',
  REJECTED = 'REJECTED',
  CLOSED = 'CLOSED',
}

export enum ComplaintPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export interface IComplaint extends Document {
  complaintNumber: string; // e.g. CP-2026-000123
  type: ComplaintType;
  reporterId: mongoose.Types.ObjectId;
  reporterRole: 'CUSTOMER' | 'PROVIDER' | 'CLINIC' | 'LAB' | 'ADMIN';
  reporterCarePulseId?: string;
  reportedUserId?: mongoose.Types.ObjectId;
  reportedUserRole?: 'CUSTOMER' | 'PROVIDER' | 'CLINIC' | 'LAB';
  reportedUserCarePulseId?: string;
  bookingId?: mongoose.Types.ObjectId;
  category: string;
  subject: string;
  description: string;
  attachments: string[];
  status: ComplaintStatus;
  priority: ComplaintPriority;
  adminNotes?: string;
  resolutionNotes?: string;
  assignedAdminId?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
  resolvedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ComplaintSchema = new Schema<IComplaint>(
  {
    complaintNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    type: {
      type: String,
      enum: Object.values(ComplaintType),
      default: ComplaintType.PROVIDER_COMPLAINT,
    },
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reporterRole: {
      type: String,
      enum: ['CUSTOMER', 'PROVIDER', 'CLINIC', 'LAB', 'ADMIN'],
      required: true,
    },
    reporterCarePulseId: {
      type: String,
      index: true,
      trim: true,
    },
    reportedUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    reportedUserRole: {
      type: String,
      enum: ['CUSTOMER', 'PROVIDER', 'CLINIC', 'LAB'],
    },
    reportedUserCarePulseId: {
      type: String,
      index: true,
      trim: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    attachments: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: Object.values(ComplaintStatus),
      default: ComplaintStatus.OPEN,
      index: true,
    },
    priority: {
      type: String,
      enum: Object.values(ComplaintPriority),
      default: ComplaintPriority.MEDIUM,
      index: true,
    },
    adminNotes: {
      type: String,
      trim: true,
      default: '',
    },
    resolutionNotes: {
      type: String,
      trim: true,
      default: '',
    },
    assignedAdminId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    resolvedAt: {
      type: Date,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

// Helpful compound index for queries
ComplaintSchema.index({ reporterId: 1, createdAt: -1 });
ComplaintSchema.index({ status: 1, priority: 1, createdAt: -1 });

export const Complaint = mongoose.model<IComplaint>('Complaint', ComplaintSchema);
export default Complaint;
