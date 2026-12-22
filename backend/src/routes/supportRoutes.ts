import { Router } from 'express';
import {
  getSupportConfig,
  getReportableTargets,
  createComplaintOrTicket,
  getMyComplaints,
  getComplaintById,
  chatWithBot,
  getMyChatSessions,
  getChatSessionById,
  createChatSession,
  getAdminComplaints,
  updateAdminComplaint,
} from '../controllers/supportController';
import { authenticateToken, authorizeRoles } from '../middlewares/auth';
import { UserRole } from '../constants/enums';

const router = Router();

// 1. Support Configuration & Emergency Contact Info (Public/Authenticated)
router.get('/config', getSupportConfig);

// All subsequent routes require valid authentication
router.use(authenticateToken);

// 2. Vitlojas AI Assistant / Chatbot Engine + Persistent User-Isolated Chat History
router.post('/chat', chatWithBot);
router.get('/chat/sessions', getMyChatSessions);
router.post('/chat/sessions', createChatSession);
router.get('/chat/sessions/:sessionId', getChatSessionById);

// 3. Reportable Targets (Customer's booked providers / Provider's booked patients)
router.get('/targets', getReportableTargets);

// 4. File Complaint or Support Ticket
router.post('/complaints', createComplaintOrTicket);

// 5. User's Own Filed Complaints (Privacy Isolated)
router.get('/complaints', getMyComplaints);
router.get('/complaints/:id', getComplaintById);

// 6. Admin Panel: Complaints & Support Console
router.get('/admin/complaints', authorizeRoles(UserRole.ADMIN), getAdminComplaints);
router.patch('/admin/complaints/:id', authorizeRoles(UserRole.ADMIN), updateAdminComplaint);

export default router;
