import { Router } from 'express';
import {
  createReview,
  getBookingReview,
  getProviderReviews,
  getMyReviews,
} from '../controllers/reviewController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { validateRequest } from '../middlewares/validate';
import { UserRole } from '../constants/enums';
import { createReviewSchema } from '../validators/reviewValidators';
import { mongoIdParamSchema } from '../validators/bookingValidators';
import { publicRateLimiter, authenticatedRateLimiter } from '../middlewares/rateLimiter';

const router = Router();

// Submit review (Customer only, authenticated)
router.post(
  '/',
  authenticateToken,
  authorizeRoles(UserRole.CUSTOMER),
  authenticatedRateLimiter,
  validateRequest(createReviewSchema),
  createReview
);

// Authenticated user's role-specific ratings & reviews
router.get(
  '/my-reviews',
  authenticateToken,
  authenticatedRateLimiter,
  getMyReviews
);

// Get review for a specific booking (Authenticated owner/provider/admin)
router.get(
  '/booking/:bookingId',
  authenticateToken,
  getBookingReview
);

// Get public provider reviews & rating summary
router.get(
  '/provider/:providerId',
  publicRateLimiter,
  getProviderReviews
);

export default router;
