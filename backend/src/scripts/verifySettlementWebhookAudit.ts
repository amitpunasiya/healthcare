import mongoose from 'mongoose';
import axios from 'axios';
import crypto from 'crypto';
import User from '../models/User';
import ProviderProfile from '../models/ProviderProfile';
import Settlement from '../models/Settlement';
import ServiceCategory from '../models/ServiceCategory';
import Service from '../models/Service';
import { env } from '../config/env';
import {
  UserRole,
  VerificationStatus,
  PlatformSettlementStatus,
  SettlementStatus,
  ServiceMode,
} from '../constants/enums';
import { calculateProviderSettlementStatus } from '../services/cashSettlementService';

const BASE_URL = `http://localhost:${env.PORT || 5000}/api/v1`;
const WEBHOOK_SECRET = env.RAZORPAY_WEBHOOK_SECRET || 'carepulse_dev_webhook_secret_2026';

interface TestResult {
  step: string;
  passed: boolean;
  details: string;
  evidence?: any;
}

const results: TestResult[] = [];

function record(step: string, passed: boolean, details: string, evidence?: any) {
  results.push({ step, passed, details, evidence });
  const icon = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`\n${icon} [${step}]`);
  console.log(`   ${details}`);
  if (evidence) {
    console.log('   Evidence:', JSON.stringify(evidence, null, 2));
  }
}

function generateSignature(payloadString: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payloadString).digest('hex');
}

async function runWebhookAudit() {
  console.log('========================================================================');
  console.log('CarePulse: Razorpay Settlement Webhook Security Audit');
  console.log(`Target: ${BASE_URL}/settlements/webhook`);
  console.log(`Timestamp: ${new Date().toISOString()}`);
  console.log('========================================================================\n');

  try {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    const testSuffix = `${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;

    // 1. Setup isolated test Category & Service
    let testCat = await ServiceCategory.findOne({ slug: 'physiotherapy' });
    if (!testCat) {
      testCat = await ServiceCategory.create({
        name: 'Physiotherapy',
        slug: 'physiotherapy',
        isActive: true,
      });
    }

    let testService = await Service.findOne({ categoryId: testCat._id, isActive: true });
    if (!testService) {
      testService = await Service.create({
        name: 'Physiotherapy Assessment',
        description: 'Physical therapy visit',
        categoryId: testCat._id,
        basePrice: 500,
        serviceModesSupported: [ServiceMode.HOME_VISIT],
        durationMinutes: 45,
        isActive: true,
      });
    }

    // 2. Setup isolated test Provider
    const testProviderUser = await User.create({
      phone: `9192${testSuffix.slice(-6)}`,
      email: `prov.hook.${testSuffix}@carepulse.test`,
      password: '$2a$10$YourHashedPasswordPlaceholderForTest1234567890123456',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
      carePulseId: `CP-PRV-HK-${testSuffix.slice(-6)}`,
    });

    await ProviderProfile.create({
      userId: testProviderUser._id,
      fullName: `Webhook Test Specialist ${testSuffix}`,
      category: testCat._id,
      qualification: 'BPT',
      experienceYears: 4,
      chargesPerSession: 500,
      homeVisitAvailable: true,
      isAvailable: true,
      isCashSettlementOverdue: false,
      overdueSettlementCount: 0,
      servicesOffered: [testService._id],
    });

    // 3. Create an overdue cash settlement requiring platform fee of Rs. 50
    const now = new Date();
    const expiredDeadline = new Date(now.getTime() - 2 * 60 * 60 * 1000); // 2h expired
    const testOrderId = `order_hook_${testSuffix}`;

    const settlement = await Settlement.create({
      settlementId: `STL-HK-${testSuffix}`,
      bookingId: new mongoose.Types.ObjectId(),
      paymentId: new mongoose.Types.ObjectId(),
      entityRole: UserRole.PROVIDER,
      entityUserId: testProviderUser._id,
      grossAmount: 500,
      platformFee: 50,
      platformCommission: 50,
      taxAmount: 0,
      netEarning: 450,
      providerAmount: 450,
      commissionType: 'FIXED',
      commissionFixedAmount: 50,
      categoryName: 'Physiotherapy',
      categorySlug: 'physiotherapy',
      cashCollectedByProvider: 500,
      platformPayableAmount: 50,
      platformSettlementStatus: PlatformSettlementStatus.OVERDUE,
      paymentDeadline: expiredDeadline,
      cashRecordedAt: new Date(now.getTime() - 26 * 60 * 60 * 1000),
      platformOrderId: testOrderId,
      platformOrderAmount: 50,
      platformOrderCurrency: 'INR',
      status: SettlementStatus.PENDING,
    });

    const initStatus = await calculateProviderSettlementStatus(testProviderUser._id);
    console.log(`Initial Provider Status: restricted=${initStatus.isRestricted}, overdue=${initStatus.overdueAmount}`);

    // TEST 1: Missing signature header rejected (HTTP 400)
    let test1Passed = false;
    try {
      await axios.post(`${BASE_URL}/settlements/webhook`, { event: 'payment.captured' });
    } catch (err: any) {
      if (err.response?.status === 400 && err.response?.data?.message?.includes('Missing x-razorpay-signature')) {
        test1Passed = true;
      }
    }
    record('Test 1: Missing Signature Header', test1Passed, 'Webhook rejected with HTTP 400 when x-razorpay-signature header is absent');

    // TEST 2: Forged/invalid signature rejected (HTTP 400)
    let test2Passed = false;
    const dummyPayload = JSON.stringify({ event: 'payment.captured', payload: {} });
    try {
      await axios.post(`${BASE_URL}/settlements/webhook`, dummyPayload, {
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': '0000000000000000000000000000000000000000000000000000000000000000',
        },
      });
    } catch (err: any) {
      if (err.response?.status === 400 && err.response?.data?.message?.includes('Invalid webhook signature')) {
        test2Passed = true;
      }
    }
    record('Test 2: Forged / Invalid Signature', test2Passed, 'Webhook rejected with HTTP 400 when signature does not match HMAC-SHA256');

    // TEST 3: Non-payment event does not alter provider restriction (HTTP 200 acknowledged)
    const nonPaymentEvent = {
      event: 'order.created',
      payload: {
        order: { entity: { id: testOrderId, amount: 5000, currency: 'INR' } },
      },
    };
    const nonPaymentBody = JSON.stringify(nonPaymentEvent);
    const nonPaymentSig = generateSignature(nonPaymentBody, WEBHOOK_SECRET);
    const nonPaymentRes = await axios.post(`${BASE_URL}/settlements/webhook`, nonPaymentBody, {
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': nonPaymentSig,
      },
    });

    const statusAfterNonPayment = await calculateProviderSettlementStatus(testProviderUser._id);
    const test3Passed = nonPaymentRes.status === 200 && statusAfterNonPayment.isRestricted === true;
    record('Test 3: Non-Payment Event Acknowledged Without Clearing Restriction', test3Passed, 'Event acknowledged with HTTP 200 without clearing overdue provider restriction', {
      eventResponse: nonPaymentRes.data,
      isRestricted: statusAfterNonPayment.isRestricted,
    });

    // TEST 4: Unassociated order ID rejected (HTTP 404)
    const unassociatedEvent = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_unassoc_${testSuffix}`,
            order_id: 'order_completely_unknown_9999',
            amount: 5000,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    };
    const unassociatedBody = JSON.stringify(unassociatedEvent);
    const unassociatedSig = generateSignature(unassociatedBody, WEBHOOK_SECRET);
    let test4Passed = false;
    try {
      await axios.post(`${BASE_URL}/settlements/webhook`, unassociatedBody, {
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': unassociatedSig,
        },
      });
    } catch (err: any) {
      if (err.response?.status === 404) {
        test4Passed = true;
      }
    }
    record('Test 4: Unassociated Order ID Rejected', test4Passed, 'Webhook rejected with HTTP 404 when order ID has no database settlement');

    // TEST 5: Amount mismatch rejected (HTTP 400)
    const amountMismatchEvent = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_mismatch_${testSuffix}`,
            order_id: testOrderId,
            amount: 1000, // Rs. 10 instead of expected Rs. 50 (5000 paise)
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    };
    const amountMismatchBody = JSON.stringify(amountMismatchEvent);
    const amountMismatchSig = generateSignature(amountMismatchBody, WEBHOOK_SECRET);
    let test5Passed = false;
    try {
      await axios.post(`${BASE_URL}/settlements/webhook`, amountMismatchBody, {
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': amountMismatchSig,
        },
      });
    } catch (err: any) {
      if (err.response?.status === 400 && err.response?.data?.message?.includes('amount mismatch')) {
        test5Passed = true;
      }
    }
    record('Test 5: Amount Mismatch Rejected', test5Passed, 'Webhook rejected with HTTP 400 when amount in paise does not match expected settlement dues');

    // TEST 6: Failed/uncaptured payment preserves provider restriction
    const failedPaymentEvent = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_failed_${testSuffix}`,
            order_id: testOrderId,
            amount: 5000,
            currency: 'INR',
            status: 'failed', // NOT captured
          },
        },
      },
    };
    const failedPaymentBody = JSON.stringify(failedPaymentEvent);
    const failedPaymentSig = generateSignature(failedPaymentBody, WEBHOOK_SECRET);
    const failedPaymentRes = await axios.post(`${BASE_URL}/settlements/webhook`, failedPaymentBody, {
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': failedPaymentSig,
      },
    });

    const statusAfterFailed = await calculateProviderSettlementStatus(testProviderUser._id);
    const test6Passed = failedPaymentRes.status === 200 && statusAfterFailed.isRestricted === true;
    record('Test 6: Failed Payment Preserves Restriction', test6Passed, 'Failed/uncaptured payment acknowledged without lifting restriction', {
      responseMessage: failedPaymentRes.data.message,
      isRestricted: statusAfterFailed.isRestricted,
    });

    // TEST 7: Valid payment.captured event verifies signature, marks PAID/SETTLED, and restores provider
    const testPaymentId = `pay_valid_${testSuffix}`;
    const validPaymentEvent = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: testPaymentId,
            order_id: testOrderId,
            amount: 5000, // Rs. 50
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    };
    const validPaymentBody = JSON.stringify(validPaymentEvent);
    const validPaymentSig = generateSignature(validPaymentBody, WEBHOOK_SECRET);
    const validPaymentRes = await axios.post(`${BASE_URL}/settlements/webhook`, validPaymentBody, {
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validPaymentSig,
      },
    });

    const reloadedSettlement = await Settlement.findById(settlement._id);
    const statusAfterValid = await calculateProviderSettlementStatus(testProviderUser._id);

    const test7Passed =
      validPaymentRes.status === 200 &&
      reloadedSettlement?.platformSettlementStatus === PlatformSettlementStatus.PAID &&
      reloadedSettlement?.status === SettlementStatus.SETTLED &&
      reloadedSettlement?.platformPaymentTxnId === testPaymentId &&
      statusAfterValid.isRestricted === false;

    record('Test 7: Valid Webhook Clears Settlement & Restores Provider', test7Passed, 'Valid payment.captured event marks settlement PAID/SETTLED and lifts provider restriction', {
      apiResponse: validPaymentRes.data,
      settlementStatus: reloadedSettlement?.platformSettlementStatus,
      ledgerStatus: reloadedSettlement?.status,
      txnId: reloadedSettlement?.platformPaymentTxnId,
      providerRestored: !statusAfterValid.isRestricted,
    });

    // TEST 8: Duplicate webhook delivery is strictly idempotent (HTTP 200 with idempotent: true)
    const duplicateRes = await axios.post(`${BASE_URL}/settlements/webhook`, validPaymentBody, {
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validPaymentSig,
      },
    });

    const test8Passed = duplicateRes.status === 200 && duplicateRes.data.idempotent === true;
    record('Test 8: Duplicate Webhook Delivery Idempotency', test8Passed, 'Duplicate webhook call returns HTTP 200 with idempotent flag without re-processing', {
      duplicateResponse: duplicateRes.data,
    });

    // Cleanup isolated test records
    await Settlement.deleteMany({ entityUserId: testProviderUser._id });
    await ProviderProfile.deleteOne({ userId: testProviderUser._id });
    await User.deleteOne({ _id: testProviderUser._id });
    console.log('\n[Cleanup] Isolated test fixtures cleaned up safely.');

    const totalPassed = results.filter((r) => r.passed).length;
    console.log('\n========================================================================');
    console.log(`Razorpay Webhook Audit Completed: ${totalPassed} / ${results.length} Tests Passed`);
    console.log('========================================================================\n');

    if (totalPassed !== results.length) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err: any) {
    console.error('Fatal Webhook Audit Error:', err);
    process.exit(1);
  }
}

runWebhookAudit();
