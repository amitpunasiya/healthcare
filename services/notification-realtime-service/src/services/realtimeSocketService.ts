import { createAdapter } from '@socket.io/redis-adapter';
import { Server as HttpServer } from 'http';
import IORedis from 'ioredis';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { notificationConfig } from '../config';

export class RealtimeSocketService {
  private io: SocketIOServer | null = null;
  private pubClient: IORedis | null = null;
  private subClient: IORedis | null = null;

  async attach(httpServer: HttpServer, useRedisAdapter = true): Promise<SocketIOServer> {
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: (origin, callback) => {
          if (!origin) return callback(null, true);
          if (notificationConfig.corsOrigins.includes(origin)) return callback(null, true);
          if (notificationConfig.nodeEnv !== 'production') {
            const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin);
            if (isLocal) return callback(null, true);
          }
          return callback(new Error('Socket CORS origin denied'), false);
        },
        credentials: true,
        methods: ['GET', 'POST'],
      },
      path: '/socket.io',
    });

    if (useRedisAdapter && notificationConfig.redisUrl) {
      try {
        this.pubClient = new IORedis(notificationConfig.redisUrl);
        this.subClient = this.pubClient.duplicate();
        this.io.adapter(createAdapter(this.pubClient, this.subClient));
      } catch {
        // fallback to in-memory adapter if Redis unavailable
      }
    }

    this.io.use((socket, next) => {
      const rawToken =
        (socket.handshake.auth?.token as string) ||
        (typeof socket.handshake.headers.authorization === 'string' && socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : '');

      if (!rawToken) {
        return next(new Error('Unauthorized socket connection'));
      }
      try {
        const decoded = jwt.verify(rawToken, notificationConfig.jwtSecret) as { id?: string; role?: string };
        if (!decoded?.id || !decoded?.role) {
          return next(new Error('Invalid token payload'));
        }
        (socket.data as any).userId = String(decoded.id);
        (socket.data as any).role = String(decoded.role).toUpperCase();
        return next();
      } catch {
        return next(new Error('Invalid or expired JWT'));
      }
    });

    this.io.on('connection', (socket) => {
      const userId = (socket.data as any).userId as string;
      const role = (socket.data as any).role as string;
      socket.join(`user:${userId}`);
      socket.join(`role:${role}`);

      socket.on('join_booking', (bookingId: string) => {
        if (bookingId && typeof bookingId === 'string') {
          socket.join(`booking:${bookingId}`);
        }
      });

      socket.on('leave_booking', (bookingId: string) => {
        if (bookingId && typeof bookingId === 'string') {
          socket.leave(`booking:${bookingId}`);
        }
      });
    });

    return this.io;
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    if (!this.io || !userId) return;
    this.io.to(`user:${userId}`).emit(event, payload);
  }

  emitToBooking(bookingId: string, event: string, payload: unknown) {
    if (!this.io || !bookingId) return;
    this.io.to(`booking:${bookingId}`).emit(event, payload);
  }

  async close() {
    if (this.io) {
      await this.io.close();
      this.io = null;
    }
    await this.subClient?.quit().catch(() => {});
    await this.pubClient?.quit().catch(() => {});
  }
}
