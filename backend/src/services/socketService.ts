import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import Booking from '../models/Booking';
import User from '../models/User';
import ProviderProfile from '../models/ProviderProfile';
import { BookingStatus, UserRole } from '../constants/enums';
import { resolveProviderPhotoUrl } from '../utils/photoUtils';
import {
  calculateDistanceMeters,
  formatDistance,
  isValidCoordinate,
  isLocationStale,
} from '../utils/geolocation';

interface SocketUser {
  id: string;
  role: string;
}

let ioInstance: SocketIOServer | null = null;

/**
 * Initializes Socket.IO on top of the HTTP Server instance.
 */
export const initSocketServer = (httpServer: HttpServer): SocketIOServer => {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        // Allow mobile apps, curl, localhost and local IP ranges
        if (!origin) return callback(null, true);
        if (
          process.env.NODE_ENV !== 'production' ||
          env.CORS_ORIGIN.includes(origin) ||
          /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/.test(
            origin
          )
        ) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
    pingInterval: 10000,
    pingTimeout: 5000,
  });

  // Socket.IO Authentication Middleware
  io.use(async (socket: Socket, next) => {
    try {
      let token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '') ||
        socket.handshake.query?.token;

      if (Array.isArray(token)) {
        token = token[0];
      }

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, env.JWT_SECRET) as any;
      if (!decoded || !decoded.id) {
        return next(new Error('Invalid token payload'));
      }

      // Verify user existence in database
      const user = await User.findById(decoded.id).select('_id role isActive isBlocked');
      if (!user || !user.isActive || user.isBlocked) {
        return next(new Error('User account inactive or blocked'));
      }

      socket.data.user = {
        id: user._id.toString(),
        role: user.role,
      } as SocketUser;

      next();
    } catch (err: any) {
      next(new Error(`Socket authentication failed: ${err.message}`));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user: SocketUser = socket.data.user;
    if (!user) {
      socket.disconnect();
      return;
    }

    // Automatically join private user notification room
    socket.join(`user:${user.id}`);
    console.log(`[Socket.IO] User connected: ${user.id} (${user.role}), socketId: ${socket.id}`);

    // JOIN BOOKING ROOM
    socket.on('join:booking', async (data: { bookingId: string }, callback?: (res: any) => void) => {
      try {
        const { bookingId } = data || {};
        if (!bookingId) {
          if (callback) callback({ success: false, message: 'bookingId is required' });
          return;
        }

        const booking = await Booking.findById(bookingId);
        if (!booking) {
          if (callback) callback({ success: false, message: 'Booking not found' });
          return;
        }

        const isCustomer = booking.customerId.toString() === user.id;
        const isProvider = booking.providerId && booking.providerId.toString() === user.id;
        const isAdmin = user.role === UserRole.ADMIN;

        if (!isCustomer && !isProvider && !isAdmin) {
          if (callback)
            callback({ success: false, message: 'Forbidden: You are not authorized for this booking' });
          return;
        }

        // Location & contact sharing is strictly active only for ACCEPTED or IN_PROGRESS
        const isLiveActive =
          [BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS].includes(booking.status) &&
          booking.customerId &&
          booking.providerId;

        if (!isLiveActive && !isAdmin) {
          if (callback) {
            callback({
              success: false,
              message: `Live tracking is not active for booking status: ${booking.status}`,
              status: booking.status,
            });
          }
          return;
        }

        const roomName = `booking:${bookingId}`;
        socket.join(roomName);

        if (callback) {
          callback({
            success: true,
            room: roomName,
            status: booking.status,
            liveTracking: booking.liveTracking,
          });
        }
      } catch (err: any) {
        if (callback) callback({ success: false, message: err.message });
      }
    });

    // LEAVE BOOKING ROOM
    socket.on('leave:booking', (data: { bookingId: string }) => {
      if (data?.bookingId) {
        socket.leave(`booking:${data.bookingId}`);
      }
    });

    // REAL-TIME LOCATION UPDATE
    socket.on('location:update', async (data: any, callback?: (res: any) => void) => {
      try {
        const { bookingId, latitude, longitude, accuracy, heading, speed, timestamp } = data || {};

        if (!bookingId || !isValidCoordinate(latitude, longitude)) {
          if (callback) callback({ success: false, message: 'Invalid bookingId or coordinates' });
          return;
        }

        const booking = await Booking.findById(bookingId);
        if (!booking) {
          if (callback) callback({ success: false, message: 'Booking not found' });
          return;
        }

        const isCustomer = booking.customerId.toString() === user.id;
        const isProvider = booking.providerId && booking.providerId.toString() === user.id;
        const isAdmin = user.role === UserRole.ADMIN;

        if (!isCustomer && !isProvider && !isAdmin) {
          if (callback) callback({ success: false, message: 'Unauthorized location update' });
          return;
        }

        if (![BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS].includes(booking.status)) {
          if (callback)
            callback({ success: false, message: 'Location sharing is not allowed for this booking status' });
          return;
        }

        const now = new Date();
        const coordObj = {
          latitude,
          longitude,
          accuracy: accuracy || undefined,
          heading: heading || undefined,
          speed: speed || undefined,
          updatedAt: now,
        };

        if (!booking.liveTracking) {
          booking.liveTracking = { isSharingActive: true };
        }

        booking.liveTracking.isSharingActive = true;
        booking.liveTracking.lastActiveAt = now;

        let distanceMeters = 0;

        if (isProvider) {
          booking.liveTracking.providerLocation = coordObj;

          // Target destination: customer's live GPS or service address coordinates
          const destLat =
            booking.liveTracking.customerLocation?.latitude || booking.serviceAddress?.latitude;
          const destLng =
            booking.liveTracking.customerLocation?.longitude || booking.serviceAddress?.longitude;

          if (destLat !== undefined && destLng !== undefined) {
            distanceMeters = calculateDistanceMeters(latitude, longitude, destLat, destLng);
            booking.liveTracking.distanceMeters = distanceMeters;
            booking.liveTracking.distanceFormatted = formatDistance(distanceMeters);
          }
        } else if (isCustomer) {
          booking.liveTracking.customerLocation = coordObj;

          // Target destination: provider's live GPS
          const provLat = booking.liveTracking.providerLocation?.latitude;
          const provLng = booking.liveTracking.providerLocation?.longitude;

          if (provLat !== undefined && provLng !== undefined) {
            distanceMeters = calculateDistanceMeters(latitude, longitude, provLat, provLng);
            booking.liveTracking.distanceMeters = distanceMeters;
            booking.liveTracking.distanceFormatted = formatDistance(distanceMeters);
          }
        }

        // Save updated coordinates
        await booking.save();

        const formatted = booking.liveTracking.distanceFormatted || formatDistance(distanceMeters);

        // Broadcast to other participant in the booking room
        const updatePayload = {
          bookingId,
          userId: user.id,
          role: user.role,
          latitude,
          longitude,
          accuracy,
          heading,
          speed,
          distanceMeters,
          distanceFormatted: formatted,
          timestamp: now.toISOString(),
        };

        socket.to(`booking:${bookingId}`).emit('location:update', updatePayload);

        if (callback) {
          callback({
            success: true,
            distanceMeters,
            distanceFormatted: formatted,
            timestamp: now.toISOString(),
          });
        }
      } catch (err: any) {
        if (callback) callback({ success: false, message: err.message });
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.IO] User disconnected: ${user.id}, socketId: ${socket.id}`);
    });
  });

  ioInstance = io;
  return io;
};

/**
 * Returns active Socket.IO server instance
 */
export const getSocketIO = (): SocketIOServer | null => {
  return ioInstance;
};

/**
 * Emits real-time event when a booking is accepted by a provider.
 */
export const emitBookingAccepted = async (booking: any, providerUser: any, providerProfile: any) => {
  if (!ioInstance) return;

  const resolvedPhoto =
    booking.providerPhotoSnapshot ||
    (providerProfile ? resolveProviderPhotoUrl(providerProfile) : null) ||
    providerUser?.photo ||
    null;

  const payload = {
    bookingId: booking._id.toString(),
    bookingNumber: booking.bookingNumber,
    status: BookingStatus.ACCEPTED,
    serviceOtp: booking.serviceOtp,
    provider: {
      id: providerUser._id.toString(),
      carePulseId: providerUser.carePulseId || booking.providerCarePulseId,
      name: providerProfile?.fullName || providerUser.fullName || 'Healthcare Specialist',
      phone: providerUser.phone || '',
      photo: resolvedPhoto,
      qualification: providerProfile?.qualification || 'Specialist',
      rating: providerProfile?.rating || 4.9,
    },
    timestamp: new Date().toISOString(),
  };

  // Notify customer user room and booking room
  ioInstance.to(`user:${booking.customerId.toString()}`).emit('booking:accepted', payload);
  ioInstance.to(`booking:${booking._id.toString()}`).emit('booking:accepted', payload);
};

/**
 * Emits real-time event when provider starts service (OTP verified).
 */
export const emitBookingStarted = (bookingId: string) => {
  if (!ioInstance) return;
  ioInstance.to(`booking:${bookingId}`).emit('booking:started', {
    bookingId,
    status: BookingStatus.IN_PROGRESS,
    timestamp: new Date().toISOString(),
  });
};

/**
 * Emits real-time event when booking is completed.
 * Shuts down live tracking for the booking room.
 */
export const emitBookingCompleted = (bookingId: string) => {
  if (!ioInstance) return;
  ioInstance.to(`booking:${bookingId}`).emit('booking:completed', {
    bookingId,
    status: BookingStatus.PAYMENT_PENDING,
    timestamp: new Date().toISOString(),
  });
};

/**
 * Emits real-time event when a new booking request is dispatched to an eligible provider.
 * Sent to the provider's private room: user:<providerUserId>
 */
export const emitNewBookingRequest = (providerUserId: string, data: any) => {
  if (!ioInstance || !providerUserId) return;
  ioInstance.to(`user:${providerUserId}`).emit('booking:new_request', data);
};

/**
 * Emits real-time event when a booking is claimed/accepted by another provider.
 * Instructs other providers' web dashboards to dismiss popup and decrement queue.
 */
export const emitBookingClaimed = (
  providerUserIds: (string | { toString(): string })[],
  data: { bookingId: string; acceptedByProviderId?: string }
) => {
  if (!ioInstance || !providerUserIds || providerUserIds.length === 0) return;
  for (const pId of providerUserIds) {
    const idStr = pId?.toString ? pId.toString() : String(pId);
    if (idStr) {
      ioInstance.to(`user:${idStr}`).emit('booking:claimed', data);
    }
  }
};

/**
 * Emits real-time event when booking is cancelled.
 * Shuts down live tracking for the booking room and notifies dispatched providers.
 */
export const emitBookingCancelled = (
  bookingId: string,
  reason?: string,
  providerUserIds?: (string | { toString(): string })[]
) => {
  if (!ioInstance) return;
  const payload = {
    bookingId,
    status: BookingStatus.CANCELLED,
    reason: reason || 'Booking was cancelled',
    timestamp: new Date().toISOString(),
  };
  ioInstance.to(`booking:${bookingId}`).emit('booking:cancelled', payload);
  if (providerUserIds && providerUserIds.length > 0) {
    for (const pId of providerUserIds) {
      const idStr = pId?.toString ? pId.toString() : String(pId);
      if (idStr) {
        ioInstance.to(`user:${idStr}`).emit('booking:cancelled', payload);
      }
    }
  }
};

/**
 * Emits real-time notification to an individual user's private socket room.
 */
export const emitUserNotification = (userId: string, notificationData: any) => {
  if (!ioInstance || !userId) return false;
  ioInstance.to(`user:${userId}`).emit('notification:new', notificationData);
  return true;
};
