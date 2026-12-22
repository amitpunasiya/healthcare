import mongoose, { Schema, Document } from 'mongoose';

export interface ICorrectionHistoryItem {
  supersededAt: Date;
  supersededBy: mongoose.Types.ObjectId;
  reason: string;
  previousFilePath: string;
  previousFileName: string;
}

export interface IDiagnosticReport extends Document {
  bookingId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  labId: mongoose.Types.ObjectId;
  serviceId?: mongoose.Types.ObjectId;
  testName: string;
  fileName: string;
  filePath: string;
  fileType: string; // e.g. application/pdf, image/jpeg, image/png
  fileSize: number; // in bytes
  uploadedBy: mongoose.Types.ObjectId;
  version: number;
  status: 'ACTIVE' | 'SUPERSEDED' | 'ARCHIVED';
  notes?: string;
  previousReportId?: mongoose.Types.ObjectId;
  correctionHistory: ICorrectionHistoryItem[];
  createdAt: Date;
  updatedAt: Date;
}

const CorrectionHistorySchema = new Schema(
  {
    supersededAt: { type: Date, default: Date.now },
    supersededBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, required: true },
    previousFilePath: { type: String, required: true },
    previousFileName: { type: String, required: true },
  },
  { _id: false }
);

const DiagnosticReportSchema: Schema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    labId: { type: Schema.Types.ObjectId, ref: 'LabProfile', required: true, index: true },
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service' },
    testName: { type: String, required: true },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    fileType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    version: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ['ACTIVE', 'SUPERSEDED', 'ARCHIVED'],
      default: 'ACTIVE',
      index: true,
    },
    notes: { type: String },
    previousReportId: { type: Schema.Types.ObjectId, ref: 'DiagnosticReport' },
    correctionHistory: [CorrectionHistorySchema],
  },
  { timestamps: true }
);

export default mongoose.model<IDiagnosticReport>('DiagnosticReport', DiagnosticReportSchema);

