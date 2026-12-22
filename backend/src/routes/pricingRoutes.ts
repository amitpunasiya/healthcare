import { Router } from 'express';
import {
  previewPriceCalculation,
  getGlobalPricingRule,
  updateGlobalPricingRule,
  getCategoryPricingRules,
  updateCategoryPricingRule,
  updateServicePricing,
  getPricingAuditHistory,
} from '../controllers/pricingController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

const router = Router();

// Public / Authenticated Calculator Preview (for instant preview in UI)
router.post('/preview', previewPriceCalculation);

// Protected Admin Pricing Endpoints
router.use(authenticateToken);
router.use(authorizeRoles(UserRole.ADMIN));

router.get('/global', getGlobalPricingRule);
router.put('/global', updateGlobalPricingRule);

router.get('/categories', getCategoryPricingRules);
router.put('/categories', updateCategoryPricingRule);

router.put('/services/:id', updateServicePricing);

router.get('/history', getPricingAuditHistory);

export default router;

