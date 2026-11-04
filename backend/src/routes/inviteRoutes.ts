import { Router } from 'express';
import {
  getMyInviteInfo,
  trackShareAction,
  validateReferralCode,
} from '../controllers/inviteController';
import { authenticateToken } from '../middlewares/auth';

const router = Router();

// Public route to validate referral code
router.get('/validate/:code', validateReferralCode);

// Authenticated user routes
router.use(authenticateToken);
router.get('/my-info', getMyInviteInfo);
router.post('/track-share', trackShareAction);

export default router;
