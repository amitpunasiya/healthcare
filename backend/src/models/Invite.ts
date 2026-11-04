import mongoose, { Schema, Document } from 'mongoose';

export interface IInvite extends Document {
  inviterUserId: mongoose.Types.ObjectId;
  referralCode: string;
  invitedUserId?: mongoose.Types.ObjectId | null;
  invitedUserRole?: string | null;
  status: 'PENDING' | 'REGISTERED';
  channel?: string;
  createdAt: Date;
  updatedAt: Date;
}

const InviteSchema: Schema = new Schema(
  {
    inviterUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    referralCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    invitedUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    invitedUserRole: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ['PENDING', 'REGISTERED'],
      default: 'PENDING',
      index: true,
    },
    channel: {
      type: String,
      default: 'NATIVE_SHARE',
    },
  },
  { timestamps: true }
);

export default mongoose.model<IInvite>('Invite', InviteSchema);
