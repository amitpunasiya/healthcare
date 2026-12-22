import mongoose, { Schema, Document } from 'mongoose';

export interface ISupportChatMessage {
  sender: 'USER' | 'BOT';
  text: string;
  actions?: Array<{ type: string; label: string; payload?: any }>;
  createdAt: Date;
}

export interface ISupportChatSession extends Document {
  userId: mongoose.Types.ObjectId;
  userRole: string;
  title: string;
  messages: ISupportChatMessage[];
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SupportChatMessageSchema = new Schema<ISupportChatMessage>(
  {
    sender: { type: String, enum: ['USER', 'BOT'], required: true },
    text: { type: String, required: true },
    actions: [
      {
        type: { type: String },
        label: { type: String },
        payload: { type: Schema.Types.Mixed },
      },
    ],
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const SupportChatSessionSchema = new Schema<ISupportChatSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userRole: { type: String, required: true, index: true },
    title: { type: String, default: 'New Support Chat', trim: true },
    messages: { type: [SupportChatMessageSchema], default: [] },
    lastMessageAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

SupportChatSessionSchema.index({ userId: 1, lastMessageAt: -1 });

export default mongoose.model<ISupportChatSession>('SupportChatSession', SupportChatSessionSchema);
