import { Router } from 'express';
import {
  getMyPolicies,
  getPatientPolicies,
  getProviderPolicies,
  getLabPolicies,
  acceptSinglePolicy,
  acceptAllPolicies,
  getBookingPolicyRules,
  getBookingCancellationPreview,
  adminListPolicies,
  adminCreatePolicy,
  adminUpdatePolicy,
  adminTogglePolicyStatus,
  adminGetAcceptanceReport,
} from '../controllers/policyController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

const router = Router();

// All policy endpoints require authentication for strict role isolation
router.use(authenticateToken);

// Admin Policy Management & Acceptance Audit Report (strictly ADMIN only)
router.get('/admin/acceptance-report', authorizeRoles(UserRole.ADMIN), adminGetAcceptanceReport);
router.get('/admin', authorizeRoles(UserRole.ADMIN), adminListPolicies);
router.post('/admin', authorizeRoles(UserRole.ADMIN), adminCreatePolicy);
router.put('/admin/:id', authorizeRoles(UserRole.ADMIN), adminUpdatePolicy);
router.patch('/admin/:id/status', authorizeRoles(UserRole.ADMIN), adminTogglePolicyStatus);

// Role-isolated policy retrieval
router.get('/my', getMyPolicies);
router.get('/patient', authorizeRoles(UserRole.CUSTOMER, UserRole.ADMIN), getPatientPolicies);
router.get('/provider', authorizeRoles(UserRole.PROVIDER, UserRole.ADMIN), getProviderPolicies);
router.get('/lab', authorizeRoles(UserRole.LAB, UserRole.ADMIN), getLabPolicies);

// Booking-context policy summaries & cancellation preview
router.get('/booking-rules/:audience', getBookingPolicyRules);
router.get('/booking/:bookingId/cancellation-preview', getBookingCancellationPreview);

// Policy acceptance logging
router.post('/accept-all', acceptAllPolicies);
router.post('/:id/accept', acceptSinglePolicy);

export default router;
