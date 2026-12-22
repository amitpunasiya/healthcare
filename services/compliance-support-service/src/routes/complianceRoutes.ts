import { Router } from 'express';
import { PolicyController } from '../controllers/policyController';
import { SupportController } from '../controllers/supportController';
import {
  authenticateComplianceRequest,
  authorizeComplianceRoles,
  requireInternalServiceSecret,
} from '../middlewares/contextAuth';

export function buildPolicyRoutes(ctrl: PolicyController): Router {
  const router = Router();

  router.get('/internal/booking-snapshot', requireInternalServiceSecret, ctrl.getInternalBookingSnapshot);

  router.use(authenticateComplianceRequest);

  router.get('/admin/acceptance-report', authorizeComplianceRoles('ADMIN'), ctrl.adminGetAcceptanceReport);
  router.get('/admin/all', authorizeComplianceRoles('ADMIN'), ctrl.getAllAdminPolicies);
  router.get('/admin', authorizeComplianceRoles('ADMIN'), ctrl.getAllAdminPolicies);
  router.post('/admin', authorizeComplianceRoles('ADMIN'), ctrl.createPolicy);
  router.put('/admin/:id', authorizeComplianceRoles('ADMIN'), ctrl.updatePolicy);
  router.patch('/admin/:id/toggle', authorizeComplianceRoles('ADMIN'), ctrl.togglePolicyStatus);
  router.patch('/admin/:id/status', authorizeComplianceRoles('ADMIN'), ctrl.togglePolicyStatus);
  router.delete('/admin/:id', authorizeComplianceRoles('ADMIN'), ctrl.deletePolicy);

  router.get('/', ctrl.getRolePolicies);
  router.get('/my', ctrl.getMyPolicies);
  router.get('/patient', authorizeComplianceRoles('CUSTOMER', 'ADMIN'), ctrl.getPatientPolicies);
  router.get('/provider', authorizeComplianceRoles('PROVIDER', 'CLINIC', 'ADMIN'), ctrl.getProviderPolicies);
  router.get('/lab', authorizeComplianceRoles('LAB', 'LAB_EMPLOYEE', 'ADMIN'), ctrl.getLabPolicies);
  router.get('/pending-updates', ctrl.getPendingPolicyUpdates);
  router.get('/booking-rules/:audience', ctrl.getBookingPolicyRules);
  router.get('/booking/:bookingId/cancellation-preview', ctrl.getBookingCancellationPreview);
  router.post('/accept', ctrl.acceptPolicies);
  router.post('/accept-all', ctrl.acceptAllPolicies);
  router.post('/:id/accept', ctrl.acceptSinglePolicy);

  return router;
}

export function buildSupportRoutes(ctrl: SupportController): Router {
  const router = Router();
  router.get('/config', ctrl.getSupportConfig);
  router.get('/internal/user-complaints/:userId', requireInternalServiceSecret, ctrl.getInternalUserComplaints);

  router.use(authenticateComplianceRequest);

  router.post('/chat', ctrl.postChatbotMessage);
  router.get('/chat/sessions', ctrl.getChatSessions);
  router.post('/chat/sessions', ctrl.createChatSession);
  router.get('/chat/sessions/:sessionId', ctrl.getChatSessionById);
  router.delete('/chat/sessions/:sessionId', ctrl.deleteChatSession);

  router.get('/targets', ctrl.getReportableTargets);
  router.post('/complaints', ctrl.createComplaint);
  router.get('/complaints', ctrl.getMyComplaints);
  router.get('/complaints/my', ctrl.getMyComplaints);
  router.get('/complaints/:id', ctrl.getComplaintById);

  router.get('/admin/complaints', authorizeComplianceRoles('ADMIN'), ctrl.getAdminComplaints);
  router.patch('/admin/complaints/:id', authorizeComplianceRoles('ADMIN'), ctrl.updateAdminComplaint);

  return router;
}
