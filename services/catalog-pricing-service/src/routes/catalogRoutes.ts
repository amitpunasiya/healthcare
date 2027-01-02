import { Router } from 'express';
import { CouponController } from '../controllers/couponController';
import { PricingController } from '../controllers/pricingController';
import { ServiceController } from '../controllers/serviceController';
import {
  authenticateCatalogRequest,
  authorizeCatalogRoles,
  optionalCatalogAuth,
  requireInternalServiceSecret,
} from '../middlewares/contextAuth';

export function buildServiceRoutes(ctrl: ServiceController): Router {
  const router = Router();

  // Internal cross-service read
  router.post('/internal/by-ids', requireInternalServiceSecret, ctrl.getInternalServicesByIds);

  // Public read routes (Admin may pass ?includeInactive=true)
  router.get('/suggest', ctrl.suggestCatalog);
  router.get('/categories', ctrl.getCategories);
  router.get('/categories/:slug', ctrl.getCategoryBySlug);
  router.get('/', optionalCatalogAuth, ctrl.getServices);

  // Admin category defaults & pricing config
  router.get('/category-pricing', authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'), ctrl.getCategoryPricingConfigs);
  router.put('/category-pricing/:categoryId', authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'), ctrl.updateCategoryPricingConfig);

  // Admin audit logs
  router.get('/audit-logs', authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'), ctrl.getPricingAuditLogs);

  // Admin service & category management
  router.post('/bulk-visit-charges', authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'), ctrl.bulkUpdateVisitCharges);
  router.post('/categories', authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'), ctrl.createCategory);
  router.post('/', authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'), ctrl.createService);
  router.put('/:id', authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'), ctrl.updateService);
  router.patch('/:id', authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'), ctrl.updateService);
  router.patch('/:id/toggle', authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'), ctrl.toggleServiceStatus);

  return router;
}

export function buildPricingRoutes(ctrl: PricingController): Router {
  const router = Router();

  // Authoritative quote/preview (public/auth) & internal booking quote
  router.post('/preview', optionalCatalogAuth, ctrl.previewPriceCalculation);
  router.post('/internal/quote', requireInternalServiceSecret, ctrl.previewPriceCalculation);

  // Admin pricing configuration
  router.use(authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'));
  router.get('/global', ctrl.getGlobalPricingRule);
  router.put('/global', ctrl.updateGlobalPricingRule);
  router.get('/categories', ctrl.getCategoryPricingRules);
  router.put('/categories', ctrl.updateCategoryPricingRule);
  router.put('/services/:id', ctrl.updateServicePricing);
  router.get('/history', ctrl.getPricingAuditHistory);

  return router;
}

export function buildCouponRoutes(ctrl: CouponController): Router {
  const router = Router();

  // Public/Auth validation
  router.post('/validate', optionalCatalogAuth, ctrl.validateCoupon);
  router.post('/apply', optionalCatalogAuth, ctrl.validateCoupon);

  // Internal atomic redemption by Booking Service
  router.post('/internal/redeem', requireInternalServiceSecret, ctrl.recordCouponRedemption);

  // Admin coupon CRUD
  router.use(authenticateCatalogRequest, authorizeCatalogRoles('ADMIN'));
  router.get('/', ctrl.getCoupons);
  router.post('/', ctrl.createCoupon);
  router.put('/:id', ctrl.updateCoupon);
  router.patch('/:id/toggle', ctrl.toggleCouponStatus);
  router.delete('/:id', ctrl.deleteCoupon);

  return router;
}
