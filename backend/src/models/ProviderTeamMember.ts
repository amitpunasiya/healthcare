import mongoose, { Schema, Document } from 'mongoose';

export interface IProviderTeamMember extends Document {
  providerUserId: mongoose.Types.ObjectId;
  providerProfileId?: mongoose.Types.ObjectId;
  fullName: string;
  photo: string;
  photoDocId?: mongoose.Types.ObjectId;
  phone: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  category: string;
  qualification: string;
  experienceYears: number;
  specialization?: string;
  qualificationDocIds: mongoose.Types.ObjectId[];
  idProofDocId?: mongoose.Types.ObjectId;
  verificationStatus: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
  rejectionReason?: string;
  isActive: boolean;
  rating: number;
  reviewCount: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ProviderTeamMemberSchema: Schema = new Schema(
  {
    providerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    providerProfileId: { type: Schema.Types.ObjectId, ref: 'ProviderProfile', index: true },
    fullName: { type: String, required: true, trim: true },
    photo: { type: String, required: true, trim: true },
    photoDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    phone: { type: String, required: true, trim: true },
    gender: { type: String, enum: ['MALE', 'FEMALE', 'OTHER'], default: 'OTHER' },
    category: { type: String, required: true, trim: true },
    qualification: { type: String, required: true, trim: true },
    experienceYears: { type: Number, required: true, default: 0, min: 0 },
    specialization: { type: String, trim: true, default: '' },
    qualificationDocIds: [{ type: Schema.Types.ObjectId, ref: 'Document' }],
    idProofDocId: { type: Schema.Types.ObjectId, ref: 'Document' },
    verificationStatus: {
      type: String,
      enum: ['PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'],
      default: 'PENDING_VERIFICATION',
      index: true,
    },
    rejectionReason: { type: String, default: null },
    isActive: { type: Boolean, default: true, index: true },
    rating: { type: Number, default: 4.9, min: 1, max: 5 },
    reviewCount: { type: Number, default: 0 },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

ProviderTeamMemberSchema.index({ providerUserId: 1, isActive: 1 });

export default mongoose.model<IProviderTeamMember>('ProviderTeamMember', ProviderTeamMemberSchema);
