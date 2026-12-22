import { UserRole } from '@prisma/client';
import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { authorizeRoles, requireInternalServiceSecret } from '../middlewares/auth';

export function buildAuthRoutes(
  controller: AuthController,
  authenticateToken: ReturnType<typeof import('../middlewares/auth').createAuthMiddleware>
): Router {
  const router = Router();

  // Registration Phone OTP + Role Registration
  router.post('/register/send-phone-otp', controller.sendRegisterPhoneOtp);
  router.post('/register/verify-phone-otp', controller.verifyRegisterPhoneOtp);
  router.post('/register/send-email-otp', controller.sendRegisterEmailOtp);
  router.post('/register/verify-email-otp', controller.verifyRegisterEmailOtp);
  router.post('/register/customer', controller.registerByRole(UserRole.CUSTOMER));
  router.post('/register/provider', controller.registerByRole(UserRole.PROVIDER));
  router.post('/register/clinic', controller.registerByRole(UserRole.CLINIC));
  router.post('/register/lab', controller.registerByRole(UserRole.LAB));

  // Phone OTP & Admin Password Login
  router.post('/login/send-otp', controller.sendLoginOtp);
  router.post('/login/verify-otp', controller.verifyLoginOtp);
  router.post('/login', controller.login);

  // Refresh & Session Management
  router.post('/refresh', controller.refreshToken);
  router.post('/logout', authenticateToken, controller.logout);
  router.post('/logout-all', authenticateToken, controller.logoutAll);
  router.get('/sessions', authenticateToken, controller.getActiveSessions);
  router.get('/me', authenticateToken, controller.getMe);

  // Retired Password Authentication Endpoints (Mobile Number + OTP is authoritative)
  router.post('/forgot-password', controller.retiredPasswordRoute);
  router.post('/reset-password', controller.retiredPasswordRoute);
  router.post('/change-password', authenticateToken, controller.retiredPasswordRoute);

  // Authenticated Phone Change & Account Controls
  router.post('/change-phone/send-otp', authenticateToken, controller.sendPhoneChangeOtp);
  router.post('/change-phone/verify-otp', authenticateToken, controller.verifyPhoneChangeOtp);
  router.post('/deactivate-account', authenticateToken, controller.deactivateAccount);
  router.delete('/delete-account', authenticateToken, controller.deleteAccount);
  router.post('/delete-account', authenticateToken, controller.deleteAccount);
  router.post('/public-deletion-request', controller.requestPublicAccountDeletion);
  router.post('/public-deletion-confirm', controller.confirmPublicAccountDeletion);
  router.post('/verify-self', authenticateToken, controller.verifySelf);

  // RBAC Admin Operations
  router.patch('/admin/users/:id/block', authenticateToken, authorizeRoles(UserRole.ADMIN), controller.adminBlockUser);
  router.patch('/admin/users/:id/unblock', authenticateToken, authorizeRoles(UserRole.ADMIN), controller.adminUnblockUser);

  // Gateway / Inter-Service Introspection & Internal Directory Hooks
  router.post('/internal/introspect', requireInternalServiceSecret, controller.introspect);
  router.post('/internal/employees', requireInternalServiceSecret, controller.internalCreateLabEmployee);
  router.patch('/internal/users/:id/verification', requireInternalServiceSecret, controller.internalSyncUserVerification);
  router.patch('/internal/users/:id/status', requireInternalServiceSecret, controller.internalSyncUserStatus);

  return router;
}
