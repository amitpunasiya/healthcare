import { Router } from 'express';
import { BookingController } from '../controllers/bookingController';
import { CartController } from '../controllers/cartController';
import { ReviewController } from '../controllers/reviewController';
import {
  authenticateBookingRequest,
  authorizeBookingRoles,
  optionalBookingAuth,
  requireInternalServiceSecret,
} from '../middlewares/contextAuth';

export function buildCartRoutes(ctrl: CartController): Router {
  const router = Router();
  router.use(authenticateBookingRequest, authorizeBookingRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'));
  router.get('/', ctrl.getCart);
  router.post('/add', ctrl.addToCart);
  router.post('/items', ctrl.addToCart);
  router.post('/batch', ctrl.batchSetCart);
  router.delete('/clear', ctrl.clearCart);
  router.delete('/', ctrl.clearCart);
  router.delete('/item/:serviceId', ctrl.removeFromCart);
  router.delete('/items/:serviceId', ctrl.removeFromCart);
  router.post('/apply-coupon', ctrl.applyCouponToCart);
  router.post('/checkout', ctrl.checkoutCart);
  return router;
}

export function buildReviewRoutes(ctrl: ReviewController): Router {
  const router = Router();
  router.get('/provider/:providerId', ctrl.getProviderReviews);
  router.use(authenticateBookingRequest);
  router.get('/my-reviews', ctrl.getMyReviews);
  router.post('/', authorizeBookingRoles('CUSTOMER', 'PROVIDER', 'LAB'), ctrl.createReview);
  router.get('/booking/:bookingId', ctrl.getBookingReview);
  return router;
}

export function buildBookingRoutes(ctrl: BookingController): Router {
  const router = Router();

  // Internal service endpoints
  router.get('/internal/support/targets', requireInternalServiceSecret, ctrl.getInternalReportableTargets);
  router.get('/internal/user-active-count/:userId', requireInternalServiceSecret, ctrl.getInternalUserActiveCount);
  router.get('/internal/user-bookings/:userId', requireInternalServiceSecret, ctrl.getInternalUserBookings);
  router.get('/internal/:id', requireInternalServiceSecret, ctrl.getInternalBookingById);
  router.patch('/internal/:id/payment-status', requireInternalServiceSecret, ctrl.updateInternalPaymentStatus);

  // Public / optional quote
  router.post('/pricing-quote', optionalBookingAuth, ctrl.getPricingQuote);

  // Protected booking routes
  router.use(authenticateBookingRequest);

  router.get('/previously-booked-providers', ctrl.getPreviouslyBookedProviders);
  router.get('/active', ctrl.getCustomerActiveBooking);

  router.post('/manual', authorizeBookingRoles('ADMIN', 'CLINIC'), ctrl.createManualBooking);
  router.get('/pending-count', authorizeBookingRoles('PROVIDER', 'CLINIC', 'ADMIN'), ctrl.getProviderPendingCount);
  router.post('/', authorizeBookingRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), ctrl.createOnlineBooking);
  router.get('/', ctrl.getMyBookings);

  router.get('/provider', authorizeBookingRoles('PROVIDER', 'ADMIN'), ctrl.getProviderBookings);
  router.get('/provider/analytics', authorizeBookingRoles('PROVIDER', 'ADMIN'), ctrl.getProviderAnalytics);
  router.get('/clinic', authorizeBookingRoles('CLINIC', 'ADMIN'), ctrl.getClinicBookings);
  router.get('/lab', authorizeBookingRoles('LAB', 'ADMIN'), ctrl.getLabBookings);

  router.get('/:id/live-status', ctrl.getLiveBookingStatus);
  router.get('/:id/contact', ctrl.getBookingContact);
  router.post('/:id/location', authorizeBookingRoles('PROVIDER', 'LAB', 'LAB_EMPLOYEE', 'ADMIN'), ctrl.updateBookingLocation);
  router.patch('/:id/location', authorizeBookingRoles('PROVIDER', 'LAB', 'LAB_EMPLOYEE', 'ADMIN'), ctrl.updateBookingLocation);
  router.get('/:id/live-location', ctrl.getBookingLiveLocation);

  router.post('/:id/accept', authorizeBookingRoles('PROVIDER', 'LAB'), ctrl.acceptBooking);
  router.patch('/:id/accept', authorizeBookingRoles('PROVIDER', 'LAB'), ctrl.acceptBooking);
  router.post('/:id/reject', authorizeBookingRoles('PROVIDER', 'LAB'), ctrl.rejectBooking);
  router.patch('/:id/reject', authorizeBookingRoles('PROVIDER', 'LAB'), ctrl.rejectBooking);
  router.post('/:id/arrived', authorizeBookingRoles('PROVIDER', 'LAB', 'LAB_EMPLOYEE'), ctrl.markProviderArrived);
  router.patch('/:id/arrived', authorizeBookingRoles('PROVIDER', 'LAB', 'LAB_EMPLOYEE'), ctrl.markProviderArrived);
  router.post('/:id/start', authorizeBookingRoles('PROVIDER', 'LAB', 'LAB_EMPLOYEE'), ctrl.startBooking);
  router.patch('/:id/start', authorizeBookingRoles('PROVIDER', 'LAB', 'LAB_EMPLOYEE'), ctrl.startBooking);
  router.post('/:id/complete', authorizeBookingRoles('PROVIDER', 'LAB', 'LAB_EMPLOYEE'), ctrl.completeBooking);
  router.patch('/:id/complete', authorizeBookingRoles('PROVIDER', 'LAB', 'LAB_EMPLOYEE'), ctrl.completeBooking);
  router.post('/:id/cancel', authorizeBookingRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), ctrl.cancelBooking);
  router.patch('/:id/cancel', authorizeBookingRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), ctrl.cancelBooking);
  router.post('/:id/reschedule', authorizeBookingRoles('CUSTOMER', 'ADMIN'), ctrl.rescheduleBooking);
  router.patch('/:id/reschedule', authorizeBookingRoles('CUSTOMER', 'ADMIN'), ctrl.rescheduleBooking);
  router.post('/:id/assign-team-member', authorizeBookingRoles('PROVIDER', 'CLINIC', 'ADMIN'), ctrl.assignTeamMemberToBooking);
  router.patch('/:id/status', authorizeBookingRoles('PROVIDER', 'LAB', 'CLINIC', 'ADMIN'), ctrl.updateBookingStatus);

  router.get('/:id', ctrl.getBookingById);

  return router;
}

export function buildOwnerBookingRoutes(ctrl: BookingController): Router {
  const router = Router();
  router.use(authenticateBookingRequest, authorizeBookingRoles('LAB', 'ADMIN'));
  router.get('/', ctrl.getOwnerBookings);
  router.post('/:id/assign', ctrl.assignEmployeeToBooking);
  return router;
}

export function buildEmployeeBookingRoutes(ctrl: BookingController): Router {
  const router = Router();
  router.use(authenticateBookingRequest, authorizeBookingRoles('LAB_EMPLOYEE', 'ADMIN'));
  router.get('/', ctrl.getEmployeeAssignedBookings);
  router.post('/:id/accept', ctrl.employeeAcceptBooking);
  router.post('/:id/reject', ctrl.employeeRejectBooking);
  router.put('/:id/status', ctrl.employeeUpdateCollectionStatus);
  router.patch('/:id/status', ctrl.employeeUpdateCollectionStatus);
  return router;
}
