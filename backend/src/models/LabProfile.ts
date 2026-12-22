import mongoose, { Schema, Document } from 'mongoose';
import { IWorkingHours } from './ProviderProfile';

export interface ILabProfile extends Document {
  userId: mongoose.Types.ObjectId;
  labName: string;
  businessType?: string;
  contactPerson: string;
  phone: string;
  email: string;

  // Lab Registration Details
  labCertNumber?: string;
  labCertDocId?: mongoose.Types.ObjectId;
  labLicenseNumber?: string;
  labLicenseDocId?: mongoose.Types.ObjectId;

  // Lab Address
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  district?: string;
  state: string;
  pincode: string;
  latitude?: number;
  longitude?: number;

  // Owner Details
  ownerFullName?: string;
  ownerDob?: string;
  ownerPhoto?: string;
  ownerPhotoDocId?: mongoose.Types.ObjectId;
  ownerAadhaarDocId?: mongoose.Types.ObjectId;
  ownerPanDocId?: mongoose.Types.ObjectId;

  // Qualification & Compliance Documents
  dmltQualification?: string;
  dmltCertNumber?: string;
  dmltCertDocId?: mongoose.Types.ObjectId;
  ownershipProofDocId?: mongoose.Types.ObjectId;
  addressProofDocId?: mongoose.Types.ObjectId;
  gstNumber?: string;
  gstCertDocId?: mongoose.Types.ObjectId;
  otherDocIds?: mongoose.Types.ObjectId[];

  // Registration Completion & Resume Tracking
  registrationProgress?: number;
  currentRegistrationStep?: number;
  completedSteps?: string[];
  lastRegistrationActivityAt?: Date;
  registrationCompletedAt?: Date;

  photos: string[];
  description?: string;
  testsOffered: mongoose.Types.ObjectId[];
  customPricing?: Array<{
    serviceId: mongoose.Types.ObjectId;
    customPrice: number;
    isEnabled: boolean;
  }>;
  homeSampleCollectionAvailable: boolean;
  labVisitAvailable: boolean;
  homeCollectionFee: number;
  visitingChargeThreshold?: number;
  visitingChargeAmount?: number;
  rating?: number;
  reviewCount?: number;
  reportTurnaroundHours?: number;
  isVerifiedByAdmin?: boolean;
  openingHours: IWorkingHours[];
  createdAt: Date;
  updatedAt: Date;
}

const LabProfileSchema: Schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    labName: { type: String, required: true, trim: true },
    businessType: { type: String, trim: true, default: 'Diagnostic Pathology Laboratory' },
    contactPerson: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },

    labCertNumber: { type: String },
    labCertDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    labLicenseNumber: { type: String },
    labLicenseDocId: { type: Schema.Types.ObjectId, ref: 'Document' },

    addressLine1: { type: String, required: true },
    addressLine2: { type: String },
    landmark: { type: String },
    city: { type: String, required: true },
    district: { type: String },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    latitude: { type: Number },
    longitude: { type: Number },

    ownerFullName: { type: String },
    ownerDob: { type: String },
    ownerPhoto: { type: String },
    ownerPhotoDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    ownerAadhaarDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    ownerPanDocId: { type: Schema.Types.ObjectId, ref: 'Document' },

    dmltQualification: { type: String },
    dmltCertNumber: { type: String },
    dmltCertDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    ownershipProofDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    addressProofDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    gstNumber: { type: String },
    gstCertDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    otherDocIds: [{ type: Schema.Types.ObjectId, ref: 'Document' }],

    registrationProgress: { type: Number, default: 100, min: 0, max: 100 },
    currentRegistrationStep: { type: Number, default: 1 },
    completedSteps: [{ type: String }],
    lastRegistrationActivityAt: { type: Date, default: Date.now },
    registrationCompletedAt: { type: Date, default: null },

    photos: [{ type: String }],
    description: { type: String },
    testsOffered: [{ type: Schema.Types.ObjectId, ref: 'Service' }],
    customPricing: [
      {
        serviceId: { type: Schema.Types.ObjectId, ref: 'Service' },
        customPrice: { type: Number },
        isEnabled: { type: Boolean, default: true },
      },
    ],
    homeSampleCollectionAvailable: { type: Boolean, default: true },
    labVisitAvailable: { type: Boolean, default: true },
    homeCollectionFee: { type: Number, default: 150 },
    visitingChargeThreshold: { type: Number, default: 350 },
    visitingChargeAmount: { type: Number, default: 30 },
    rating: { type: Number, default: 4.8 },
    reviewCount: { type: Number, default: 0 },
    reportTurnaroundHours: { type: Number, default: 24 },
    isVerifiedByAdmin: { type: Boolean, default: false },
    openingHours: [
      {
        day: { type: String, required: true },
        available: { type: Boolean, default: true },
        startTime: { type: String, default: '07:00' },
        endTime: { type: String, default: '19:00' },
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model<ILabProfile>('LabProfile', LabProfileSchema);
