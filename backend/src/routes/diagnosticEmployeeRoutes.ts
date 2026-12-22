import { Router } from 'express';
import {
  getEmployeeProfile,
  updateEmployeeProfile,
  getEmployeeAssignedBookings,
  acceptAssignedBooking,
  rejectAssignedBooking,
  updateSampleCollectionStatus,
} from '../controllers/diagnosticEmployeeController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

const router = Router();

router.use(authenticateToken);
router.use(authorizeRoles(UserRole.LAB_EMPLOYEE, UserRole.ADMIN));

router.get('/profile', getEmployeeProfile);
router.put('/profile', updateEmployeeProfile);

router.get('/bookings', getEmployeeAssignedBookings);
router.post('/bookings/:id/accept', acceptAssignedBooking);
router.post('/bookings/:id/reject', rejectAssignedBooking);
router.put('/bookings/:id/status', updateSampleCollectionStatus);
router.patch('/bookings/:id/status', updateSampleCollectionStatus);

export default router;
