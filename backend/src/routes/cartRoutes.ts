import { Router } from 'express';
import {
  getCart,
  addToCart,
  batchSetCart,
  removeFromCart,
  clearCart,
  applyCouponToCart,
  checkoutCart,
} from '../controllers/cartController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

const router = Router();

router.use(authenticateToken);
router.use(authorizeRoles(UserRole.CUSTOMER));

router.get('/', getCart);
router.post('/items', addToCart);
router.post('/batch', batchSetCart);
router.delete('/items/:serviceId', removeFromCart);
router.delete('/', clearCart);
router.post('/apply-coupon', applyCouponToCart);
router.post('/checkout', checkoutCart);

export default router;
