import { Router } from 'express';
import {
  getOwnerCentreProfile,
  updateOwnerCentreProfile,
  getOwnerRegistrationProgress,
  getOwnerCatalogue,
  updateOwnerTestPricing,
  getOwnerEmployees,
  createOwnerEmployee,
  toggleEmployeeStatus,
  getOwnerBookings,
  assignEmployeeToBooking,
  getOwnerEarnings,
} from '../controllers/diagnosticOwnerController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

const router = Router();

router.use(authenticateToken);
router.use(authorizeRoles(UserRole.LAB, UserRole.ADMIN));

// Centre Profile, Personal/Business Info, Documents & Permanent Registered Address
router.get('/profile', getOwnerCentreProfile);
router.put('/profile', updateOwnerCentreProfile);
router.get('/registration-progress', getOwnerRegistrationProgress);

// Test Catalogue & Pricing
router.get('/catalogue', getOwnerCatalogue);
router.get('/tests', getOwnerCatalogue);
router.put('/catalogue/pricing', updateOwnerTestPricing);

// Employee / Phlebotomist Fleet Management (Max 10 active)
router.get('/employees', getOwnerEmployees);
router.post('/employees', createOwnerEmployee);
router.put('/employees/:id/status', toggleEmployeeStatus);

// Booking & Field Assignment
router.get('/bookings', getOwnerBookings);
router.post('/bookings/:id/assign', assignEmployeeToBooking);

// Centre Financials
router.get('/earnings', getOwnerEarnings);
router.get('/financials', getOwnerEarnings);

export default router;

