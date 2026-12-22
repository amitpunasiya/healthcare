import mongoose, { Schema, Document } from 'mongoose';

export type EmployeeLifecycleStage =
  | 'CREATED'
  | 'PHONE_VERIFICATION_PENDING'
  | 'DOCUMENTS_PENDING'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'ACTIVE'
  | 'REJECTED'
  | 'INACTIVE'
  | 'SUSPENDED';

export interface IDiagnosticEmployee extends Document {
  labId: mongoose.Types.ObjectId;
  labOwnerUserId?: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  employeeId: string; // Globally unique Vitlojas Employee ID e.g. VIT-LAB-0001
  fullName: string;
  phone: string;
  email?: string;
  dob?: string;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  photo: string; // Mandatory real photograph
  photoDocId?: mongoose.Types.ObjectId;
  professionalCategory?: string;
  qualification?: string;
  experienceYears?: number;
  specialization?: string;
  previousWorkExperience?: string;
  dmltCertDocId?: mongoose.Types.ObjectId;
  qualificationDocId?: mongoose.Types.ObjectId;
  idProofDocId?: mongoose.Types.ObjectId;
  otherDocIds?: mongoose.Types.ObjectId[];
  verificationStatus: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
  lifecycleStage: EmployeeLifecycleStage;
  rejectionReason?: string;
  role: 'PHLEBOTOMIST' | 'LAB_TECHNICIAN' | 'SAMPLE_COLLECTOR' | 'COORDINATOR';
  isActive: boolean;
  isSuspended?: boolean;
  isAvailable?: boolean;
  joiningDate?: Date;
  rating?: number;
  reviewCount?: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DiagnosticEmployeeSchema: Schema = new Schema(
  {
    labId: { type: Schema.Types.ObjectId, ref: 'LabProfile', required: true, index: true },
    labOwnerUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    employeeId: { type: String, required: true, unique: true, trim: true, index: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true },
    dob: { type: String, trim: true },
    gender: { type: String, enum: ['MALE', 'FEMALE', 'OTHER'], default: 'OTHER' },
    photo: { type: String, required: true }, // Mandatory real profile photo
    photoDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    professionalCategory: { type: String, trim: true, default: 'Phlebotomist' },
    qualification: { type: String, trim: true, default: 'DMLT / Certified Phlebotomist' },
    experienceYears: { type: Number, default: 1, min: 0 },
    specialization: { type: String, trim: true, default: 'Home Blood Sample Collection' },
    previousWorkExperience: { type: String, trim: true, default: '' },
    dmltCertDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    qualificationDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    idProofDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    otherDocIds: [{ type: Schema.Types.ObjectId, ref: 'Document' }],
    verificationStatus: {
      type: String,
      enum: ['PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'],
      default: 'PENDING_VERIFICATION',
      index: true,
    },
    lifecycleStage: {
      type: String,
      enum: [
        'CREATED',
        'PHONE_VERIFICATION_PENDING',
        'DOCUMENTS_PENDING',
        'UNDER_REVIEW',
        'VERIFIED',
        'ACTIVE',
        'REJECTED',
        'INACTIVE',
        'SUSPENDED',
      ],
      default: 'UNDER_REVIEW',
      index: true,
    },
    rejectionReason: { type: String, default: null },
    role: {
      type: String,
      enum: ['PHLEBOTOMIST', 'LAB_TECHNICIAN', 'SAMPLE_COLLECTOR', 'COORDINATOR'],
      default: 'PHLEBOTOMIST',
      required: true,
    },
    isActive: { type: Boolean, default: true, index: true },
    isSuspended: { type: Boolean, default: false, index: true },
    isAvailable: { type: Boolean, default: true, index: true },
    joiningDate: { type: Date, default: Date.now },
    rating: { type: Number, default: 4.9, min: 1, max: 5 },
    reviewCount: { type: Number, default: 0 },
    notes: { type: String },
  },
  { timestamps: true }
);

export default mongoose.model<IDiagnosticEmployee>('DiagnosticEmployee', DiagnosticEmployeeSchema);
