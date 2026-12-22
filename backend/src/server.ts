import express from 'express';
import cors from 'cors';
import http from 'http';
import { env } from './config/env';
import { connectDB } from './config/db';
import { initSocketServer } from './services/socketService';
import { errorHandler } from './middlewares/errorHandler';
import { seedDefaultServices } from './controllers/serviceController';
import { seedDefaultAdmin } from './utils/seedAdmin';
import { seedDefaultPolicies } from './services/policySeedService';

import authRoutes from './routes/authRoutes';
import serviceRoutes from './routes/serviceRoutes';
import providerRoutes from './routes/providerRoutes';
import clinicRoutes from './routes/clinicRoutes';
import labRoutes from './routes/labRoutes';
import verificationRoutes from './routes/verificationRoutes';
import availabilityRoutes from './routes/availabilityRoutes';
import bookingRoutes from './routes/bookingRoutes';
import notificationRoutes from './routes/notificationRoutes';
import paymentRoutes from './routes/paymentRoutes';
import refundRoutes from './routes/refundRoutes';
import settlementRoutes from './routes/settlementRoutes';
import adminRoutes from './routes/adminRoutes';
import adminNotificationRoutes from './routes/adminNotificationRoutes';
import documentRoutes from './routes/documentRoutes';
import webhookRoutes from './routes/webhookRoutes';
import reviewRoutes from './routes/reviewRoutes';
import supportRoutes from './routes/supportRoutes';
import inviteRoutes from './routes/inviteRoutes';
import couponRoutes from './routes/couponRoutes';
import cartRoutes from './routes/cartRoutes';
import diagnosticOwnerRoutes from './routes/diagnosticOwnerRoutes';
import diagnosticEmployeeRoutes from './routes/diagnosticEmployeeRoutes';
import reportRoutes from './routes/reportRoutes';
import pricingRoutes from './routes/pricingRoutes';
import policyRoutes from './routes/policyRoutes';
import { publicRateLimiter, authenticatedRateLimiter } from './middlewares/rateLimiter';
import { runCashDeadlineSweeper } from './services/cashSettlementService';

const app = express();

// Trust proxy for reverse proxies / load balancers to correctly determine client IP
app.set('trust proxy', 1);

// Middlewares: Production-grade CORS policy
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile native apps, curl, etc.)
      if (!origin) return callback(null, true);

      // Check if origin is explicitly whitelisted in CORS_ORIGIN
      if (env.CORS_ORIGIN.includes(origin)) {
        return callback(null, true);
      }

      // In non-production mode, permit local development hosts & private LAN IPs (Expo/mobile testing)
      if (process.env.NODE_ENV !== 'production') {
        const isLocalNetwork = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/.test(origin);
        if (isLocalNetwork) {
          return callback(null, true);
        }
      }

      // Reject unauthorized external origins
      return callback(new Error('CORS origin denied. Unauthorized access blocked.'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'x-razorpay-signature'],
    optionsSuccessStatus: 204,
  })
);
app.use(
  express.json({
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true }));

// API Health Check (Moderate public rate limiting)
app.get('/api/health', publicRateLimiter, (req, res) => {
  res.json({ status: 'ok', message: 'Healthcare Marketplace API operational', timestamp: new Date() });
});
app.get('/api/v1/health', publicRateLimiter, (req, res) => {
  res.json({ status: 'ok', message: 'Healthcare Marketplace API operational', timestamp: new Date() });
});

// Tier 1: Authentication Routes (Internal strict per-IP and per-account exponential backoff applied per route)
app.use('/api/v1/auth', authRoutes);

// Tier 2: Public Endpoints (Moderate rate limiting per IP)
app.use('/api/v1/services', publicRateLimiter, serviceRoutes);
app.use('/api/v1/providers', publicRateLimiter, providerRoutes);
app.use('/api/v1/provider', publicRateLimiter, providerRoutes);
app.use('/api/v1/clinics', publicRateLimiter, clinicRoutes);
app.use('/api/v1/labs', publicRateLimiter, labRoutes);

// Tier 3: Authenticated User Actions & Management (Looser rate limiting per authenticated user / session)
app.use('/api/v1/verifications', authenticatedRateLimiter, verificationRoutes);
app.use('/api/v1/availability', authenticatedRateLimiter, availabilityRoutes);
app.use('/api/v1/bookings', authenticatedRateLimiter, bookingRoutes);
app.use('/api/v1/notifications', authenticatedRateLimiter, notificationRoutes);
app.use('/api/v1/payments', authenticatedRateLimiter, paymentRoutes);
app.use('/api/v1/refunds', authenticatedRateLimiter, refundRoutes);
app.use('/api/v1/settlements', authenticatedRateLimiter, settlementRoutes);
app.use('/api/v1/admin/notifications', authenticatedRateLimiter, adminNotificationRoutes);
app.use('/api/v1/admin', authenticatedRateLimiter, adminRoutes);
app.use('/api/v1/documents', authenticatedRateLimiter, documentRoutes);
app.use('/api/v1/reviews', reviewRoutes);
app.use('/api/v1/support', supportRoutes);
app.use('/api/v1/invites', inviteRoutes);
app.use('/api/v1/coupons', couponRoutes);
app.use('/api/v1/cart', authenticatedRateLimiter, cartRoutes);
app.use('/api/v1/owner', authenticatedRateLimiter, diagnosticOwnerRoutes);
app.use('/api/v1/employee', authenticatedRateLimiter, diagnosticEmployeeRoutes);
app.use('/api/v1/reports', authenticatedRateLimiter, reportRoutes);
app.use('/api/v1/pricing', pricingRoutes);
app.use('/api/v1/policies', authenticatedRateLimiter, policyRoutes);
app.use('/api/v1/webhooks', webhookRoutes);

// Unmatched route 404 handler - prevents default HTML error leaking Express framework details
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'The requested API endpoint does not exist.',
  });
});

// Global Error Handler
app.use(errorHandler);

// Global unhandled promise rejection and uncaught exception safety listeners
process.on('unhandledRejection', (reason: any) => {
  console.error('[FATAL: Unhandled Promise Rejection]:', {
    timestamp: new Date().toISOString(),
    reason: reason?.stack || reason,
  });
});

process.on('uncaughtException', (error: Error) => {
  console.error('[FATAL: Uncaught Exception]:', {
    timestamp: new Date().toISOString(),
    error: error.stack || error.message,
  });
});

// Start Server
const startServer = async () => {
  await connectDB();
  await seedDefaultServices();
  await seedDefaultAdmin();
  await seedDefaultPolicies();

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  // Authoritative Cash Settlement Deadline Sweeper: Run on startup and schedule periodic checks
  await runCashDeadlineSweeper();
  setInterval(runCashDeadlineSweeper, 60 * 1000);

  httpServer.listen(Number(env.PORT), '0.0.0.0', () => {
    console.log(`[Server] Healthcare API with Socket.IO running on http://0.0.0.0:${env.PORT} in ${env.NODE_ENV} mode`);
  });
};
// Start server instance
startServer();