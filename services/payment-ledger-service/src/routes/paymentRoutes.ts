import { Router } from 'express';
import { CancellationController } from '../controllers/cancellationController';
import { PaymentController } from '../controllers/paymentController';
import { RefundController } from '../controllers/refundController';
import { SettlementController } from '../controllers/settlementController';
import {
  authenticatePaymentRequest,
  authorizePaymentRoles,
  requireInternalServiceSecret,
} from '../middlewares/contextAuth';

export function buildPaymentRoutes(
  paymentCtrl: PaymentController,
  cancelCtrl: CancellationController
): Router {
  const router = Router();

  // Razorpay server webhook (public, HMAC-SHA256 signature protected)
  router.post('/webhook', paymentCtrl.razorpayWebhook);

  router.use(authenticatePaymentRequest);

  router.get('/upi-config', paymentCtrl.getUpiConfig);
  router.put('/admin/upi-config', authorizePaymentRoles('ADMIN'), paymentCtrl.updateUpiConfig);
  router.post('/upi/initiate', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), paymentCtrl.initiateUpiPayment);
  router.post('/upi/submit-utr', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), paymentCtrl.submitUpiUtr);
  router.get('/admin/pending-upi', authorizePaymentRoles('ADMIN'), paymentCtrl.getPendingUpiPayments);
  router.patch('/admin/:id/verify-upi', authorizePaymentRoles('ADMIN'), paymentCtrl.verifyUpiPayment);
  router.post('/initiate', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), paymentCtrl.initiatePayment);
  router.post('/create-order', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), paymentCtrl.initiatePayment);
  router.post('/verify', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), paymentCtrl.verifyPayment);
  router.post('/cash', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), paymentCtrl.recordCashPayment);
  router.post('/cash-payment', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), paymentCtrl.recordCashPayment);
  router.get('/', paymentCtrl.getPaymentHistory);
  router.get('/history', paymentCtrl.getPaymentHistory);
  router.patch('/manual/:bookingId', authorizePaymentRoles('ADMIN'), paymentCtrl.updateManualPaymentStatus);
  router.get('/admin/stats', authorizePaymentRoles('ADMIN'), paymentCtrl.getAdminRevenueStats);
  router.get('/cancellations/:id/preview', cancelCtrl.previewCancellation);
  router.post('/cancellations/:id/cancel', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), cancelCtrl.cancelBookingWithRefund);
  router.get('/booking/:bookingId', paymentCtrl.getPaymentByBooking);

  return router;
}

export function buildRefundRoutes(
  refundCtrl: RefundController,
  cancelCtrl: CancellationController
): Router {
  const router = Router();
  router.use(authenticatePaymentRequest);

  router.get('/', refundCtrl.getRefundHistory);
  router.post('/initiate', authorizePaymentRoles('ADMIN', 'CUSTOMER'), refundCtrl.initiateRefund);
  router.post('/:refundId/retry', authorizePaymentRoles('ADMIN'), refundCtrl.retryRefund);
  router.get('/history', refundCtrl.getRefundHistory);
  router.get('/cancellation-preview/:id', cancelCtrl.previewCancellation);
  router.post('/cancel-booking/:id', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), cancelCtrl.cancelBookingWithRefund);
  router.post('/cancel-with-refund/:id', authorizePaymentRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), cancelCtrl.cancelBookingWithRefund);
  router.get('/booking/:bookingId', refundCtrl.getRefundStatus);

  return router;
}

export function buildSettlementRoutes(settlementCtrl: SettlementController): Router {
  const router = Router();

  // Razorpay Cash Settlement Webhook (public, HMAC-SHA256 signature protected BEFORE JWT middleware)
  router.post('/webhook', settlementCtrl.handleSettlementWebhook);

  router.get('/internal/restriction/:providerUserId', requireInternalServiceSecret, settlementCtrl.getInternalRestrictionStatus);
  router.get('/internal/owner-financials/:userId', requireInternalServiceSecret, settlementCtrl.getInternalOwnerFinancials);

  router.use(authenticatePaymentRequest);

  router.get('/', authorizePaymentRoles('PROVIDER', 'CLINIC', 'LAB', 'ADMIN'), settlementCtrl.getProviderSettlements);
  router.get('/my-earnings', authorizePaymentRoles('PROVIDER', 'CLINIC', 'LAB', 'ADMIN'), settlementCtrl.getProviderSettlements);
  router.get('/cash-payables', authorizePaymentRoles('PROVIDER', 'CLINIC', 'LAB', 'ADMIN'), settlementCtrl.getProviderSettlements);
  router.get('/provider/monthly', authorizePaymentRoles('PROVIDER', 'CLINIC', 'LAB', 'ADMIN'), settlementCtrl.getMonthlyEarnings);
  router.post('/pay-platform', authorizePaymentRoles('PROVIDER', 'CLINIC', 'LAB'), settlementCtrl.recordPlatformPayment);
  router.post('/pay-platform-fee', authorizePaymentRoles('PROVIDER', 'CLINIC', 'LAB'), settlementCtrl.recordPlatformPayment);
  router.post('/create-order', authorizePaymentRoles('PROVIDER', 'CLINIC', 'LAB'), settlementCtrl.createPlatformFeeOrder);
  router.get('/summary', authorizePaymentRoles('PROVIDER', 'CLINIC', 'LAB', 'ADMIN'), settlementCtrl.getSettlementSummary);

  router.get('/admin/all', authorizePaymentRoles('ADMIN'), settlementCtrl.getAdminAllSettlements);
  router.get('/admin-ledger', authorizePaymentRoles('ADMIN'), settlementCtrl.getAdminAllSettlements);
  router.get('/admin/cash-overview', authorizePaymentRoles('ADMIN'), settlementCtrl.getAdminCashSettlementOverview);
  router.get('/admin-cash-payables', authorizePaymentRoles('ADMIN'), settlementCtrl.getAdminCashSettlementOverview);
  router.post('/process/:settlementId', authorizePaymentRoles('ADMIN'), settlementCtrl.processSettlementPayout);
  router.post('/admin-verify-cash/:id', authorizePaymentRoles('ADMIN'), settlementCtrl.adminVerifySettlement);
  router.patch('/:id/verify', authorizePaymentRoles('ADMIN'), settlementCtrl.adminVerifySettlement);

  return router;
}
