import { Router } from 'express';
import {
  getPublicProviders,
  getProviderById,
  updateOwnProviderProfile,
  getProviderAvailability,
  updateProviderAvailability,
  getOwnProviderProfile,
  getProviderPendingCount,
  getProviderMonthlyEarnings,
  getRegistrationProgress,
  saveRegistrationProgress,
  submitRegistration,
} from '../controllers/providerController';
import {
  getProviderTeamMembers,
  createProviderTeamMember,
  updateProviderTeamMember,
  toggleProviderTeamMemberStatus,
} from '../controllers/providerTeamController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

import { validateRequest } from '../middlewares/validate';
import { mongoIdParamSchema } from '../validators/bookingValidators';

const router = Router();

// Provider availability endpoints (Authenticated provider only)
router.get(
  '/availability',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER),
  getProviderAvailability
);
router.patch(
  '/availability',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER),
  updateProviderAvailability
);
router.put(
  '/availability',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER),
  updateProviderAvailability
);

// Provider live pending bookings badge count (Authenticated provider only)
router.get(
  '/pending-count',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER, UserRole.ADMIN),
  getProviderPendingCount
);

// Provider monthly earnings breakdown (Authenticated provider only)
router.get(
  '/earnings/monthly',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER, UserRole.ADMIN),
  getProviderMonthlyEarnings
);

// Provider self profile retrieval (Protected - own data only)
router.get(
  '/profile',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER, UserRole.ADMIN),
  getOwnProviderProfile
);
router.get(
  '/me',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER, UserRole.ADMIN),
  getOwnProviderProfile
);

// Provider Registration Progress & Dynamic Save/Resume Endpoints
router.get(
  '/registration-progress',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER, UserRole.ADMIN),
  getRegistrationProgress
);
router.post(
  '/save-registration-progress',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER),
  saveRegistrationProgress
);
router.post(
  '/submit-registration',
  authenticateToken,
  authorizeRoles(UserRole.PROVIDER),
  submitRegistration
);

// Provider Team Management (Max 10 healthcare professionals under organization)
router.get('/team', authenticateToken, authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC, UserRole.ADMIN), getProviderTeamMembers);
router.post('/team', authenticateToken, authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC), createProviderTeamMember);
router.put('/team/:memberId', authenticateToken, authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC), updateProviderTeamMember);
router.patch('/team/:memberId/status', authenticateToken, authorizeRoles(UserRole.PROVIDER, UserRole.CLINIC), toggleProviderTeamMemberStatus);

// Provider self update
router.put('/me', authenticateToken, authorizeRoles(UserRole.PROVIDER), updateOwnProviderProfile);
router.patch('/profile', authenticateToken, authorizeRoles(UserRole.PROVIDER), updateOwnProviderProfile);
router.put('/profile', authenticateToken, authorizeRoles(UserRole.PROVIDER), updateOwnProviderProfile);

// Public routes (Verified providers only)
router.get('/', getPublicProviders);
router.get('/:id', validateRequest(mongoIdParamSchema), getProviderById);

export default router;

