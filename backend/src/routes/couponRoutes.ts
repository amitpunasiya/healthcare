import { Router } from 'express';
import {
  getCoupons,
  createCoupon,
  updateCoupon,
  toggleCouponStatus,
  deleteCoupon,
  validateCoupon,
} from '../controllers/couponController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

const router = Router();

// Public / Authenticated coupon validation endpoint
router.post('/validate', validateCoupon);
router.post('/apply', validateCoupon);

// Admin Coupon Management routes
router.use(authenticateToken);
router.get('/', authorizeRoles(UserRole.ADMIN), getCoupons);
router.post('/', authorizeRoles(UserRole.ADMIN), createCoupon);
router.put('/:id', authorizeRoles(UserRole.ADMIN), updateCoupon);
router.patch('/:id/toggle', authorizeRoles(UserRole.ADMIN), toggleCouponStatus);
router.delete('/:id', authorizeRoles(UserRole.ADMIN), deleteCoupon);

export default router;
