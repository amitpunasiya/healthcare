import { Router } from 'express';
import {
  registerCustomer,
  registerProvider,
  registerClinic,
  registerLab,
  login,
  sendLoginOtp,
  verifyLoginOtp,
  sendRegisterPhoneOtp,
  verifyRegisterPhoneOtp,
  sendRegisterEmailOtp,
  verifyRegisterEmailOtp,
  getMe,
  verifySelf,
  forgotPassword,
  resetPassword,
  changePassword,
  sendPhoneChangeOtp,
  verifyPhoneChangeOtp,
  getActiveSessions,
  logoutAllDevices,
  updateCustomerProfile,
  deactivateAccount,
  deleteAccount,
  requestPublicAccountDeletion,
  confirmPublicAccountDeletion,
} from '../controllers/authController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';
import { validateRequest } from '../middlewares/validate';
import { authIpRateLimiter, loginIpRateLimiter, authAccountProtection } from '../middlewares/rateLimiter';
import {
  registerCustomerSchema,
  registerProviderSchema,
  registerClinicSchema,
  registerLabSchema,
  loginSchema,
  sendLoginOtpSchema,
  verifyLoginOtpSchema,
  sendRegisterPhoneOtpSchema,
  verifyRegisterPhoneOtpSchema,
  sendRegisterEmailOtpSchema,
  verifyRegisterEmailOtpSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  changePhoneSendOtpSchema,
  changePhoneVerifyOtpSchema,
} from '../validators/authValidators';

const router = Router();

// Registration OTP Verification Routes
router.post('/register/send-phone-otp', authIpRateLimiter, validateRequest(sendRegisterPhoneOtpSchema), sendRegisterPhoneOtp);
router.post('/register/verify-phone-otp', authIpRateLimiter, validateRequest(verifyRegisterPhoneOtpSchema), verifyRegisterPhoneOtp);
router.post('/register/send-email-otp', authIpRateLimiter, validateRequest(sendRegisterEmailOtpSchema), sendRegisterEmailOtp);
router.post('/register/verify-email-otp', authIpRateLimiter, validateRequest(verifyRegisterEmailOtpSchema), verifyRegisterEmailOtp);

// Mandatory Dual-Verified Registration Endpoints
router.post('/register/customer', authIpRateLimiter, authAccountProtection, validateRequest(registerCustomerSchema), registerCustomer);
router.post('/register/provider', authIpRateLimiter, authAccountProtection, validateRequest(registerProviderSchema), registerProvider);
router.post('/register/clinic', authIpRateLimiter, authAccountProtection, validateRequest(registerClinicSchema), registerClinic);
router.post('/register/lab', authIpRateLimiter, authAccountProtection, validateRequest(registerLabSchema), registerLab);

// Phone-OTP Only Login Routes
router.post('/login/send-otp', loginIpRateLimiter, validateRequest(sendLoginOtpSchema), sendLoginOtp);
router.post('/login/verify-otp', loginIpRateLimiter, validateRequest(verifyLoginOtpSchema), verifyLoginOtp);
router.post('/login', loginIpRateLimiter, authAccountProtection, validateRequest(loginSchema, { isAuthRoute: true }), login);

router.post('/forgot-password', authIpRateLimiter, authAccountProtection, validateRequest(forgotPasswordSchema, { isAuthRoute: true, genericMessage: 'If an account exists with that email address, a password reset link has been sent.' }), forgotPassword);
router.post('/reset-password', authIpRateLimiter, validateRequest(resetPasswordSchema, { isAuthRoute: true, genericMessage: 'Invalid password reset request data.' }), resetPassword);
router.post('/change-password', authenticateToken, validateRequest(changePasswordSchema, { isAuthRoute: true, genericMessage: 'Invalid password change request data.' }), changePassword);

// Phone Number Change with SMS OTP Verification
router.post('/change-phone/send-otp', authenticateToken, authIpRateLimiter, validateRequest(changePhoneSendOtpSchema), sendPhoneChangeOtp);
router.post('/change-phone/verify-otp', authenticateToken, authIpRateLimiter, validateRequest(changePhoneVerifyOtpSchema), verifyPhoneChangeOtp);

// Active Sessions & Logout From All Devices
router.get('/sessions', authenticateToken, getActiveSessions);
router.post('/logout-all', authenticateToken, logoutAllDevices);
router.get('/me', authenticateToken, getMe);
router.get('/customer-profile', authenticateToken, authorizeRoles(UserRole.CUSTOMER), async (req: any, res: any, next: any) => {
  try {
    const CustomerProfile = (await import('../models/CustomerProfile')).default;
    const User = (await import('../models/User')).default;
    const profile = await CustomerProfile.findOne({ userId: req.user!.id });
    const user = await User.findById(req.user!.id);
    return res.json({ success: true, profile, user });
  } catch (err) {
    next(err);
  }
});
router.put('/customer-profile', authenticateToken, authorizeRoles(UserRole.CUSTOMER), updateCustomerProfile);
router.patch('/customer-profile', authenticateToken, authorizeRoles(UserRole.CUSTOMER), updateCustomerProfile);
router.post('/deactivate-account', authenticateToken, deactivateAccount);
router.post('/delete-account', authenticateToken, deleteAccount);
router.delete('/delete-account', authenticateToken, deleteAccount);

// Public Account Deletion Webpage Endpoints (Google Play Compliance)
router.post('/public-deletion-request', authIpRateLimiter, requestPublicAccountDeletion);
router.post('/public-deletion-confirm', authIpRateLimiter, confirmPublicAccountDeletion);

router.post('/verify-self', authenticateToken, verifySelf);

export default router;
