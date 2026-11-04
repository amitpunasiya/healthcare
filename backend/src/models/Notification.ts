import mongoose, { Schema, Document } from 'mongoose';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  message: string;
  type: string; // BOOKING_CREATED, BOOKING_ACCEPTED, ..., ADMIN_BROADCAST, SYSTEM_ALERT
  bookingId?: mongoose.Types.ObjectId;
  actionLabel?: string;
  actionUrl?: string;
  broadcastId?: mongoose.Types.ObjectId;
  read: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema: Schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, required: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
    actionLabel: { type: String, trim: true },
    actionUrl: { type: String, trim: true },
    broadcastId: { type: Schema.Types.ObjectId, ref: 'AdminBroadcast', index: true },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model<INotification>('Notification', NotificationSchema);
