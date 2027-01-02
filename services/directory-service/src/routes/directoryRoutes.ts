import { Router } from 'express';
import { AdminDirectoryController } from '../controllers/adminDirectoryController';
import { CustomerDirectoryController } from '../controllers/customerDirectoryController';
import { DiagnosticPortalController } from '../controllers/diagnosticPortalController';
import { LabClinicAvailabilityController } from '../controllers/labClinicAvailabilityController';
import { ProviderDirectoryController } from '../controllers/providerDirectoryController';
import {
  authenticateDirectoryRequest,
  authorizeDirectoryRoles,
  optionalDirectoryAuth,
  requireInternalServiceSecret,
} from '../middlewares/contextAuth';

export function buildCustomerProfileRoutes(ctrl: CustomerDirectoryController): Router {
  const router = Router();
  router.use(authenticateDirectoryRequest, authorizeDirectoryRoles('CUSTOMER', 'ADMIN'));
  router.get('/', ctrl.getCustomerProfile);
  router.put('/', ctrl.updateCustomerProfile);
  router.patch('/', ctrl.updateCustomerProfile);
  return router;
}

export function buildProviderRoutes(ctrl: ProviderDirectoryController): Router {
  const router = Router();

  // Provider Availability (Strict PROVIDER role only)
  router.get('/availability', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER'), ctrl.getProviderAvailability);
  router.patch('/availability', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER'), ctrl.updateProviderAvailability);
  router.put('/availability', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER'), ctrl.updateProviderAvailability);

  // Provider Self Profile & Resume Registration
  router.get('/profile', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'ADMIN'), ctrl.getOwnProviderProfile);
  router.get('/me', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'ADMIN'), ctrl.getOwnProviderProfile);
  router.put('/me', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER'), ctrl.updateOwnProviderProfile);
  router.patch('/profile', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER'), ctrl.updateOwnProviderProfile);
  router.put('/profile', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER'), ctrl.updateOwnProviderProfile);

  router.get('/registration-progress', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'ADMIN'), ctrl.getRegistrationProgress);
  router.post('/save-registration-progress', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER'), ctrl.saveRegistrationProgress);
  router.post('/submit-registration', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER'), ctrl.submitRegistration);

  // Provider Team Management (Max 10 active professionals)
  router.get('/team', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'CLINIC', 'ADMIN'), ctrl.getProviderTeamMembers);
  router.post('/team', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'CLINIC'), ctrl.createProviderTeamMember);
  router.put('/team/:memberId', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'CLINIC'), ctrl.updateProviderTeamMember);
  router.patch('/team/:memberId', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'CLINIC'), ctrl.updateProviderTeamMember);
  router.patch('/team/:memberId/status', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'CLINIC'), ctrl.toggleProviderTeamMemberStatus);

  // Provider Monthly Earnings Alias (proxies internally to payment-ledger-service)
  router.get('/earnings', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'CLINIC', 'ADMIN'), ctrl.getMonthlyProviderEarnings);
  router.get('/earnings/monthly', authenticateDirectoryRequest, authorizeDirectoryRoles('PROVIDER', 'CLINIC', 'ADMIN'), ctrl.getMonthlyProviderEarnings);

  // Public Verified Provider Directory
  router.get('/', optionalDirectoryAuth, ctrl.getPublicProviders);
  router.get('/:id', optionalDirectoryAuth, ctrl.getProviderById);

  return router;
}

export function buildLabRoutes(ctrl: LabClinicAvailabilityController): Router {
  const router = Router();
  router.get('/internal/:id/pricing', requireInternalServiceSecret, ctrl.getInternalLabPricing);
  router.get('/me', authenticateDirectoryRequest, authorizeDirectoryRoles('LAB', 'ADMIN'), ctrl.getOwnLabProfile);
  router.put('/me', authenticateDirectoryRequest, authorizeDirectoryRoles('LAB'), ctrl.updateOwnLabProfile);
  router.get('/', optionalDirectoryAuth, ctrl.getPublicLabs);
  router.get('/:id', optionalDirectoryAuth, ctrl.getLabById);
  return router;
}

export function buildClinicRoutes(ctrl: LabClinicAvailabilityController): Router {
  const router = Router();
  router.get('/me', authenticateDirectoryRequest, authorizeDirectoryRoles('CLINIC'), ctrl.getOwnClinicProfile);
  router.put('/me', authenticateDirectoryRequest, authorizeDirectoryRoles('CLINIC'), ctrl.updateOwnClinicProfile);
  router.get('/', optionalDirectoryAuth, ctrl.getPublicClinics);
  router.get('/:id', optionalDirectoryAuth, ctrl.getClinicById);
  return router;
}

export function buildAvailabilityRoutes(ctrl: LabClinicAvailabilityController): Router {
  const router = Router();
  router.get('/slots', ctrl.getAvailableTimeSlots);
  return router;
}

export function buildOwnerRoutes(ctrl: DiagnosticPortalController): Router {
  const router = Router();
  router.use(authenticateDirectoryRequest, authorizeDirectoryRoles('LAB', 'ADMIN'));

  router.get('/profile', ctrl.getOwnerCentreProfile);
  router.put('/profile', ctrl.updateOwnerCentreProfile);
  router.get('/registration-progress', ctrl.getOwnerRegistrationProgress);

  router.get('/catalogue', ctrl.getOwnerCatalogue);
  router.get('/tests', ctrl.getOwnerCatalogue);
  router.put('/catalogue/pricing', ctrl.updateOwnerTestPricing);
  router.post('/tests/:serviceId/pricing', ctrl.updateOwnerTestPricing);
  router.put('/tests/:serviceId/pricing', ctrl.updateOwnerTestPricing);

  router.get('/employees', ctrl.getOwnerEmployees);
  router.post('/employees', ctrl.createOwnerEmployee);
  router.put('/employees/:id/status', ctrl.toggleEmployeeStatus);
  router.patch('/employees/:id/status', ctrl.toggleEmployeeStatus);
  router.patch('/employees/:id', ctrl.toggleEmployeeStatus);

  router.get('/earnings', ctrl.getOwnerFinancials);
  router.get('/financials', ctrl.getOwnerFinancials);

  return router;
}

export function buildEmployeeRoutes(ctrl: DiagnosticPortalController): Router {
  const router = Router();
  router.use(authenticateDirectoryRequest, authorizeDirectoryRoles('LAB_EMPLOYEE', 'ADMIN'));
  router.get('/profile', ctrl.getEmployeeProfile);
  router.put('/profile', ctrl.updateEmployeeProfile);
  router.patch('/profile', ctrl.updateEmployeeProfile);
  return router;
}

export function buildVerificationRoutes(ctrl: AdminDirectoryController): Router {
  const router = Router();
  router.use(authenticateDirectoryRequest, authorizeDirectoryRoles('ADMIN'));
  router.get('/pending', ctrl.getPendingVerifications);
  router.patch('/:userId', ctrl.updateVerificationStatus);
  return router;
}

export function buildAdminDirectoryRoutes(ctrl: AdminDirectoryController): Router {
  const router = Router();
  router.use(authenticateDirectoryRequest, authorizeDirectoryRoles('ADMIN'));

  router.get('/users/search', ctrl.searchAdminUsers);
  router.get('/users/:id/audit-logs', ctrl.getUserAuditLogs);
  router.patch('/users/:id/block', (req, res, next) => {
    req.body = { ...(req.body || {}), isBlocked: true };
    return ctrl.toggleUserStatusByIdentifier(req, res, next);
  });
  router.patch('/users/:id/unblock', (req, res, next) => {
    req.body = { ...(req.body || {}), isBlocked: false };
    return ctrl.toggleUserStatusByIdentifier(req, res, next);
  });
  router.patch('/users/:carePulseId/status', ctrl.toggleUserStatusByIdentifier);
  router.get('/users/:carePulseId/bookings', ctrl.getAdminUserBookings);
  router.get('/users/:carePulseId/complaints', ctrl.getAdminUserComplaints);
  router.get('/users/:carePulseId', ctrl.getAdminUserDetail);

  router.get('/customers', ctrl.getAdminCustomers);
  router.get('/customers/:id', ctrl.getAdminCustomerById);

  router.get('/providers', ctrl.getAdminProviders);
  router.get('/providers/:id', ctrl.getAdminProviderById);
  router.patch('/providers/:id/status', ctrl.toggleProviderStatus);

  router.get('/labs', ctrl.getAdminLabs);
  router.get('/labs/:id', ctrl.getAdminLabById);
  router.patch('/labs/:id/status', ctrl.toggleLabStatus);

  router.patch('/team-members/:id/verify', ctrl.verifyAdminTeamMember);
  router.get('/lab-employees', ctrl.getAdminLabEmployees);
  router.get('/lab-employees/:id', ctrl.getAdminLabEmployeeById);
  router.patch('/lab-employees/:id/verify', ctrl.verifyAdminLabEmployee);
  router.patch('/lab-employees/:id/status', ctrl.toggleAdminLabEmployeeStatus);

  return router;
}
