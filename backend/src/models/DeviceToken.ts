import mongoose, { Schema, Document } from 'mongoose';
import { UserRole } from '../constants/enums';

export type DevicePlatform = 'android' | 'ios' | 'web';
export type PushTokenType = 'FCM' | 'EXPO';

export interface IDeviceToken extends Document {
  userId: mongoose.Types.ObjectId;
  role: UserRole;
  token: string;
  tokenType: PushTokenType;
  platform: DevicePlatform;
  deviceName?: string;
  appVersion?: string;
  isActive: boolean;
  lastUsedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DeviceTokenSchema: Schema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: Object.values(UserRole),
      required: true,
      index: true,
    },
    token: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    tokenType: {
      type: String,
      enum: ['FCM', 'EXPO'],
      default: 'FCM',
      required: true,
    },
    platform: {
      type: String,
      enum: ['android', 'ios', 'web'],
      default: 'android',
      required: true,
    },
    deviceName: {
      type: String,
      trim: true,
      default: '',
    },
    appVersion: {
      type: String,
      trim: true,
      default: '1.0.0',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Compound indexes for optimal queries
DeviceTokenSchema.index({ userId: 1, isActive: 1 });
DeviceTokenSchema.index({ role: 1, isActive: 1 });

export default mongoose.model<IDeviceToken>('DeviceToken', DeviceTokenSchema);
