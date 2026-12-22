import { Router } from 'express';
import { assignTeamMemberToBooking } from '../controllers/providerTeamController';
import {
  createOnlineBooking,
  createManualBooking,
  getMyBookings,
  getBookingById,
  updateBookingStatus,
  getProviderBookings,
  getProviderAnalytics,
  getClinicBookings,
  getLabBookings,
  acceptBooking,
  rejectBooking,
  markProviderArrived,
  startBooking,
  completeBooking,
  cancelBooking,
  getLiveBookingStatus,
  getCustomerActiveBooking,
  getPreviouslyBookedProviders,
  getBookingContact,
  updateBookingLocation,
  getBookingLiveLocation,
  rescheduleBooking,
  getPricingQuote,
} from '../controllers/bookingController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { validateRequest } from '../middlewares/validate';
import { UserRole } from '../constants/enums';
import {
  createOnlineBookingSchema,
  createManualBookingSchema,
  updateBookingStatusSchema,
  cancelBookingSchema,
  mongoIdParamSchema,
  rescheduleBookingSchema,
  pricingQuoteSchema,
} from '../validators/bookingValidators';

const router = Router();

router.use(authenticateToken);

// Role-specific booking & analytics queries
router.get('/provider/analytics', authorizeRoles(UserRole.PROVIDER, UserRole.ADMIN), getProviderAnalytics);
router.get('/provider', authorizeRoles(UserRole.PROVIDER, UserRole.ADMIN), getProviderBookings);
router.get('/clinic', authorizeRoles(UserRole.CLINIC, UserRole.ADMIN), getClinicBookings);
router.get('/lab', authorizeRoles(UserRole.LAB, UserRole.ADMIN), getLabBookings);

// Booking Action & Real-time Tracking Endpoints
router.get('/:id/live-status', validateRequest(mongoIdParamSchema), getLiveBookingStatus);
router.get('/:id/contact', validateRequest(mongoIdParamSchema), getBookingContact);
router.post('/:id/location', validateRequest(mongoIdParamSchema), updateBookingLocation);
router.get('/:id/live-location', validateRequest(mongoIdParamSchema), getBookingLiveLocation);
router.patch('/:id/accept', authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC, UserRole.LAB, UserRole.ADMIN), validateRequest(mongoIdParamSchema), acceptBooking);
router.patch('/:id/reject', authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC, UserRole.LAB, UserRole.ADMIN), validateRequest(mongoIdParamSchema), rejectBooking);
router.patch('/:id/arrived', authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC, UserRole.LAB, UserRole.ADMIN), validateRequest(mongoIdParamSchema), markProviderArrived);
router.patch('/:id/start', authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC, UserRole.LAB, UserRole.ADMIN), validateRequest(mongoIdParamSchema), startBooking);
router.patch('/:id/complete', authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC, UserRole.LAB, UserRole.ADMIN), validateRequest(mongoIdParamSchema), completeBooking);
router.patch('/:id/cancel', validateRequest(cancelBookingSchema), cancelBooking);
router.patch('/:id/reschedule', validateRequest(rescheduleBookingSchema), rescheduleBooking);

// Centralized dynamic pricing quote calculation
router.post('/pricing-quote', validateRequest(pricingQuoteSchema), getPricingQuote);

// Customer & Multi-Role Online Booking creation
router.post('/', authorizeRoles(UserRole.CUSTOMER, UserRole.PROVIDER, UserRole.CLINIC, UserRole.LAB, UserRole.ADMIN), validateRequest(createOnlineBookingSchema), createOnlineBooking);

// Manual Booking creation
router.post('/manual', authorizeRoles(UserRole.ADMIN, UserRole.CLINIC, UserRole.PROVIDER, UserRole.LAB), validateRequest(createManualBookingSchema), createManualBooking);

// Generic bookings query & details
router.get('/', getMyBookings);
router.get('/active', getCustomerActiveBooking);
router.get('/previously-booked-providers', authorizeRoles(UserRole.CUSTOMER, UserRole.ADMIN), getPreviouslyBookedProviders);
router.get('/:id', validateRequest(mongoIdParamSchema), getBookingById);
router.post('/:id/assign-team-member', authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC, UserRole.ADMIN), assignTeamMemberToBooking);
router.patch('/:id/status', validateRequest(updateBookingStatusSchema), updateBookingStatus);

export default router;
