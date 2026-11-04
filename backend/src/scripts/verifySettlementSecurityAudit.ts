import mongoose from 'mongoose';
import axios from 'axios';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import ProviderProfile from '../models/ProviderProfile';
import CustomerProfile from '../models/CustomerProfile';
import Booking from '../models/Booking';
import Settlement from '../models/Settlement';
import ServiceCategory from '../models/ServiceCategory';
import Service from '../models/Service';
import Notification from '../models/Notification';
import { env } from '../config/env';
import {
  UserRole,
  VerificationStatus,
  BookingStatus,
  PaymentStatus,
  PaymentMethod,
  PlatformSettlementStatus,
  ServiceMode,
  BookingSource,
} from '../constants/enums';
import {
  calculateProviderSettlementStatus,
  isProviderRestrictedAuthoritative,
  processPlatformSettlementPayment,
  RESTRICTION_REASON,
} from '../services/cashSettlementService';

const BASE_URL = `http://localhost:${env.PORT || 5000}/api/v1`;

interface TestResult {
  section: string;
  testName: string;
  passed: boolean;
  evidence: any;
}

const auditResults: TestResult[] = [];

function recordAudit(section: string, testName: string, passed: boolean, evidence: any) {
  auditResults.push({ section, testName, passed, evidence });
  const mark = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`\n${mark} [${section}] ${testName}`);
  console.log(`   Evidence:`, JSON.stringify(evidence, null, 2));
}

async function runSettlementSecurityAudit() {
  console.log('========================================================================');
  console.log('CarePulse: Final Settlement Security Audit Suite');
  console.log(`Target: ${BASE_URL}`);
  console.log(`Timestamp: ${new Date().toISOString()}`);
  console.log('========================================================================');

  const testSuffix = Math.floor(100000 + Math.random() * 900000).toString();

  try {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }

    // 1. Setup isolated test Category & Service
    let testCat = await ServiceCategory.findOne({ slug: 'physiotherapy' });
    if (!testCat) {
      testCat = await ServiceCategory.create({
        name: 'Physiotherapy',
        slug: 'physiotherapy',
        isActive: true,
      });
    } else if (!testCat.isActive) {
      testCat.isActive = true;
      await testCat.save();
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
    } else {
      testService.isActive = true;
      await testService.save();
    }

    // 2. Setup isolated test users: Provider, Customer, Admin
    const testProviderUser = await User.create({
      phone: `9191${testSuffix}`,
      email: `prov.sec.${testSuffix}@carepulse.test`,
      password: '$2a$10$YourHashedPasswordPlaceholderForTest1234567890123456',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
      carePulseId: `CP-PRV-SEC-${testSuffix}`,
    });

    const testCustomerUser = await User.create({
      phone: `9192${testSuffix}`,
      email: `cust.sec.${testSuffix}@carepulse.test`,
      password: '$2a$10$YourHashedPasswordPlaceholderForTest1234567890123456',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
      carePulseId: `CP-CUS-SEC-${testSuffix}`,
    });

    const testAdminUser = await User.create({
      phone: `9193${testSuffix}`,
      email: `admin.sec.${testSuffix}@carepulse.test`,
      password: '$2a$10$YourHashedPasswordPlaceholderForTest1234567890123456',
      role: UserRole.ADMIN,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
      carePulseId: `CP-ADM-SEC-${testSuffix}`,
    });

    const testProviderProfile = await ProviderProfile.create({
      userId: testProviderUser._id,
      fullName: `Dr. Security Auditor ${testSuffix}`,
      qualification: 'BPT Specialist',
      experienceYears: 7,
      category: testCat._id,
      servicesOffered: [testService._id],
      chargesPerSession: 500,
      gender: 'MALE',
      isAvailable: true,
      homeVisitAvailable: true,
      city: 'Bhopal',
      latitude: 23.2599,
      longitude: 77.4126,
      isCashSettlementOverdue: false,
      overdueSettlementCount: 0,
    });

    await CustomerProfile.create({
      userId: testCustomerUser._id,
      fullName: `Security Test Patient ${testSuffix}`,
      gender: 'MALE',
      city: 'Bhopal',
    });

    // Generate JWT tokens
    const providerToken = jwt.sign(
      { id: testProviderUser._id.toString(), role: UserRole.PROVIDER },
      env.JWT_SECRET,
      { expiresIn: '2h' }
    );
    const customerToken = jwt.sign(
      { id: testCustomerUser._id.toString(), role: UserRole.CUSTOMER },
      env.JWT_SECRET,
      { expiresIn: '2h' }
    );
    const adminToken = jwt.sign(
      { id: testAdminUser._id.toString(), role: UserRole.ADMIN },
      env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    // =========================================================================
    // SECTION 1: PAYMENT STATUS CONSISTENCY
    // =========================================================================
    // Create an overdue cash settlement
    const now = new Date();
    const pastCashRecorded = new Date(now.getTime() - 26 * 3600 * 1000); // 26 hours ago
    const pastDeadline = new Date(pastCashRecorded.getTime() + 24 * 3600 * 1000); // 2 hours overdue

    const testBooking = await Booking.create({
      bookingNumber: `BK-SEC-1-${testSuffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: testCustomerUser._id,
      customerId: testCustomerUser._id,
      customerDetails: { name: 'Patient Test', phone: testCustomerUser.phone },
      providerId: testProviderUser._id,
      assignedProviderId: testProviderUser._id,
      serviceCategoryId: testCat._id,
      serviceId: testService._id,
      serviceMode: 'HOME_VISIT',
      bookingDate: '2026-10-13',
      timeSlot: { startTime: '10:00', endTime: '11:00' },
      status: BookingStatus.COMPLETED,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CASH,
      pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500, platformFee: 50, providerAmount: 450 },
    });

    const secSettlement = await Settlement.create({
      settlementId: `STL-SEC-${testSuffix}`,
      bookingId: testBooking._id,
      paymentId: testBooking._id,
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
      paymentMethod: PaymentMethod.CASH,
      cashCollectedByProvider: 500,
      platformPayableAmount: 50,
      platformSettlementStatus: PlatformSettlementStatus.OVERDUE,
      cashRecordedAt: pastCashRecorded,
      paymentDeadline: pastDeadline,
      status: 'PENDING',
    });

    // 1.1 Calculate status: Overdue settlement restricts provider
    const statusBefore = await calculateProviderSettlementStatus(testProviderUser._id);
    recordAudit(
      '1. Payment Status Consistency',
      'Overdue settlement authoritatively restricts provider',
      statusBefore.isRestricted === true && statusBefore.overdueAmount === 50,
      { isRestricted: statusBefore.isRestricted, overdueAmount: statusBefore.overdueAmount }
    );

    // 1.2 Provider submits unverified reference: enters SUBMITTED, but NOT paid
    const submitClaimRes = await axios.post(
      `${BASE_URL}/settlements/pay-platform-fee`,
      {
        settlementIds: [secSettlement._id.toString()],
        txnReference: `UPI-UNVERIFIED-CLAIM-${testSuffix}`,
      },
      { headers: { Authorization: `Bearer ${providerToken}` } }
    );

    const reloadedSettlementAfterClaim = await Settlement.findById(secSettlement._id);
    const reloadedProfileAfterClaim = await ProviderProfile.findOne({ userId: testProviderUser._id });

    recordAudit(
      '1. Payment Status Consistency',
      'SUBMITTED status is set without marking payment as PAID or lifting restriction',
      submitClaimRes.data.success === true &&
        submitClaimRes.data.status === PlatformSettlementStatus.SUBMITTED &&
        submitClaimRes.data.verified === false &&
        submitClaimRes.data.isRestricted === true &&
        reloadedSettlementAfterClaim?.platformSettlementStatus === PlatformSettlementStatus.SUBMITTED &&
        reloadedProfileAfterClaim?.isCashSettlementOverdue === true,
      {
        apiResponseStatus: submitClaimRes.data.status,
        apiIsRestricted: submitClaimRes.data.isRestricted,
        mongoSettlementStatus: reloadedSettlementAfterClaim?.platformSettlementStatus,
        mongoProfileIsOverdue: reloadedProfileAfterClaim?.isCashSettlementOverdue,
      }
    );

    // 1.3 Verify ledger calculations: SUBMITTED must NEVER count in totalPlatformFeePaid
    const myPayablesRes = await axios.get(`${BASE_URL}/settlements/cash-payables`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });

    const adminPayablesRes = await axios.get(`${BASE_URL}/settlements/admin-cash-payables`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    const submittedInAdminLedger = adminPayablesRes.data.settlements.find(
      (s: any) => s._id === secSettlement._id.toString()
    );

    recordAudit(
      '1. Payment Status Consistency',
      'SUBMITTED settlements strictly NEVER count as paid in provider and admin ledgers',
      myPayablesRes.data.summary.totalPlatformFeePaid === 0 &&
        myPayablesRes.data.summary.totalPlatformFeeSubmitted === 50 &&
        submittedInAdminLedger?.platformSettlementStatus === PlatformSettlementStatus.SUBMITTED,
      {
        providerPaidReported: myPayablesRes.data.summary.totalPlatformFeePaid,
        providerSubmittedReported: myPayablesRes.data.summary.totalPlatformFeeSubmitted,
        submittedInAdminLedgerStatus: submittedInAdminLedger?.platformSettlementStatus,
      }
    );

    // =========================================================================
    // SECTION 2: ADMIN AUTHORIZATION
    // =========================================================================
    // 2.1 Ordinary provider CANNOT call adminVerifyCashSettlement
    let providerForbidden = false;
    try {
      await axios.post(
        `${BASE_URL}/settlements/admin-verify-cash/${secSettlement._id}`,
        { status: PlatformSettlementStatus.PAID },
        { headers: { Authorization: `Bearer ${providerToken}` } } // provider token!
      );
    } catch (err: any) {
      if (err.response?.status === 403) {
        providerForbidden = true;
      }
    }

    recordAudit(
      '2. Admin Authorization',
      'Ordinary providers strictly forbidden from calling adminVerifyCashSettlement (HTTP 403)',
      providerForbidden,
      { providerBlocked: providerForbidden }
    );

    // 2.2 Admin approves valid outstanding settlement
    const adminApprovalRes = await axios.post(
      `${BASE_URL}/settlements/admin-verify-cash/${secSettlement._id}`,
      {
        status: PlatformSettlementStatus.PAID,
        txnReference: `BANK-UTR-VERIFIED-${testSuffix}`,
        notes: 'Verified against platform bank statement credit',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    const reloadedApprovedSettlement = await Settlement.findById(secSettlement._id);
    const reloadedProfileAfterAdminApproval = await ProviderProfile.findOne({ userId: testProviderUser._id });

    recordAudit(
      '2. Admin Authorization',
      'Admin approval updates ledger, sets PAID/SETTLED, records audit trail, and restores provider',
      adminApprovalRes.data.success === true &&
        reloadedApprovedSettlement?.platformSettlementStatus === PlatformSettlementStatus.PAID &&
        reloadedApprovedSettlement?.status === 'SETTLED' &&
        reloadedApprovedSettlement?.verifiedByAdminId?.toString() === testAdminUser._id.toString() &&
        Boolean(reloadedApprovedSettlement?.verifiedAt) &&
        reloadedProfileAfterAdminApproval?.isCashSettlementOverdue === false,
      {
        approvedStatus: reloadedApprovedSettlement?.platformSettlementStatus,
        ledgerStatus: reloadedApprovedSettlement?.status,
        verifiedByAdminId: reloadedApprovedSettlement?.verifiedByAdminId,
        verifiedAt: reloadedApprovedSettlement?.verifiedAt,
        providerRestored: !reloadedProfileAfterAdminApproval?.isCashSettlementOverdue,
      }
    );

    // 2.3 Prevent duplicate approval on already PAID settlement
    let duplicateRejected = false;
    try {
      await axios.post(
        `${BASE_URL}/settlements/admin-verify-cash/${secSettlement._id}`,
        { status: PlatformSettlementStatus.PAID },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 400 && err.response?.data?.message?.includes('already been approved')) {
        duplicateRejected = true;
      }
    }

    recordAudit(
      '2. Admin Authorization',
      'Duplicate approval and duplicate ledger updates strictly prevented (HTTP 400)',
      duplicateRejected,
      { duplicateRejected }
    );

    // =========================================================================
    // SECTION 3: RAZORPAY SECURITY
    // =========================================================================
    // Create new cash settlement to test Razorpay flow
    const razorSettlement = await Settlement.create({
      settlementId: `STL-RZP-${testSuffix}`,
      bookingId: testBooking._id,
      paymentId: testBooking._id,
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
      paymentMethod: PaymentMethod.CASH,
      cashCollectedByProvider: 500,
      platformPayableAmount: 50,
      platformSettlementStatus: PlatformSettlementStatus.DUE,
      cashRecordedAt: now,
      paymentDeadline: new Date(now.getTime() + 24 * 3600 * 1000),
      status: 'PENDING',
    });

    // 3.1 Create order associates order ID, expected amount, and currency
    const orderRes = await axios.post(
      `${BASE_URL}/settlements/create-order`,
      { settlementIds: [razorSettlement._id.toString()] },
      { headers: { Authorization: `Bearer ${providerToken}` } }
    );

    const reloadedAfterOrder = await Settlement.findById(razorSettlement._id);
    const orderCreatedProperly =
      orderRes.data.success === true &&
      Boolean(orderRes.data.orderId) &&
      orderRes.data.amount === 5000 && // 50 * 100 paise
      orderRes.data.currency === 'INR' &&
      reloadedAfterOrder?.platformOrderId === orderRes.data.orderId &&
      reloadedAfterOrder?.platformOrderAmount === 50 &&
      reloadedAfterOrder?.platformOrderCurrency === 'INR';

    recordAudit(
      '3. Razorpay Security',
      'Platform fee order creation validates dues, associates order ID, expected amount, and currency in database',
      orderCreatedProperly,
      {
        orderId: orderRes.data.orderId,
        amountInPaise: orderRes.data.amount,
        currency: orderRes.data.currency,
        storedOrderId: reloadedAfterOrder?.platformOrderId,
        storedOrderAmount: reloadedAfterOrder?.platformOrderAmount,
      }
    );

    // 3.2 Forgery rejected: Invalid signature or arbitrary reference rejected when gateway is RAZORPAY
    let invalidSignatureRejected = false;
    try {
      await axios.post(
        `${BASE_URL}/settlements/pay-platform-fee`,
        {
          gateway: 'RAZORPAY',
          razorpay_order_id: orderRes.data.orderId,
          razorpay_payment_id: `pay_fake_${testSuffix}`,
          razorpay_signature: 'fake_forged_hmac_signature_hex',
        },
        { headers: { Authorization: `Bearer ${providerToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 400) {
        invalidSignatureRejected = true;
      }
    }

    recordAudit(
      '3. Razorpay Security',
      'Client cannot bypass verification: Invalid signature or missing server secret strictly rejected (HTTP 400)',
      invalidSignatureRejected,
      { forgedSignatureRejected: invalidSignatureRejected }
    );

    // 3.3 Order association check: Random order ID not associated with provider settlements rejected
    let unassociatedOrderRejected = false;
    try {
      await axios.post(
        `${BASE_URL}/settlements/pay-platform-fee`,
        {
          gateway: 'RAZORPAY',
          razorpay_order_id: `order_unassociated_${testSuffix}`,
          razorpay_payment_id: `pay_test_${testSuffix}`,
          razorpay_signature: 'some_sig',
        },
        { headers: { Authorization: `Bearer ${providerToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 400) {
        unassociatedOrderRejected = true;
      }
    }

    recordAudit(
      '3. Razorpay Security',
      'Unassociated order ID strictly rejected (HTTP 400)',
      unassociatedOrderRejected,
      { unassociatedOrderRejected }
    );

    // 3.4 Replay attack check: Replay of already processed payment ID is blocked
    // Simulate payment ID already marked as PAID
    razorSettlement.platformPaymentTxnId = `pay_replay_test_${testSuffix}`;
    razorSettlement.platformSettlementStatus = PlatformSettlementStatus.PAID;
    await razorSettlement.save();

    let replayRejected = false;
    try {
      await axios.post(
        `${BASE_URL}/settlements/pay-platform-fee`,
        {
          gateway: 'RAZORPAY',
          razorpay_order_id: orderRes.data.orderId,
          razorpay_payment_id: `pay_replay_test_${testSuffix}`,
          razorpay_signature: 'any_sig',
        },
        { headers: { Authorization: `Bearer ${providerToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 400 && err.response?.data?.message?.includes('Replay detected')) {
        replayRejected = true;
      }
    }

    recordAudit(
      '3. Razorpay Security',
      'Payment replay attack strictly rejected with Replay detected error (HTTP 400)',
      replayRejected,
      { replayRejected }
    );

    // =========================================================================
    // SECTION 4: RESTRICTION ENFORCEMENT & PRESERVATION
    // =========================================================================
    // Re-restrict provider with a fresh overdue settlement
    const overdueSettlement2 = await Settlement.create({
      settlementId: `STL-RESTR-${testSuffix}`,
      bookingId: testBooking._id,
      paymentId: testBooking._id,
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
      paymentMethod: PaymentMethod.CASH,
      cashCollectedByProvider: 500,
      platformPayableAmount: 50,
      platformSettlementStatus: PlatformSettlementStatus.OVERDUE,
      cashRecordedAt: pastCashRecorded,
      paymentDeadline: pastDeadline,
      status: 'PENDING',
    });

    await calculateProviderSettlementStatus(testProviderUser._id);

    // 4.1 Manual booking assignment endpoint (/bookings/manual) blocks assigning restricted provider
    let manualBookingBlocked = false;
    try {
      const res = await axios.post(
        `${BASE_URL}/bookings/manual`,
        {
          customerName: 'Test Patient Manual',
          customerPhone: '9876543210',
          providerId: testProviderUser._id.toString(),
          serviceCategoryId: testCat._id.toString(),
          serviceId: testService._id.toString(),
          serviceMode: 'HOME_VISIT',
          bookingDate: '2026-10-14',
          timeSlot: { startTime: '12:00', endTime: '13:00' },
          serviceAddress: {
            addressLine1: '123 Test Street, Arera Colony',
            city: 'Bhopal',
            state: 'Madhya Pradesh',
            pincode: '462016',
            country: 'India',
            latitude: 23.2599,
            longitude: 77.4126,
          },
        },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      console.log('UNEXPECTED SUCCESS ON MANUAL BOOKING:', res.data);
    } catch (err: any) {
      console.log('MANUAL BOOKING ERROR:', err.response?.status, err.response?.data);
      if (err.response?.status === 400 && (err.response?.data?.message?.includes('restricted') || err.response?.data?.message?.includes('overdue'))) {
        manualBookingBlocked = true;
      }
    }

    recordAudit(
      '4. Restriction Enforcement',
      'createManualBooking strictly blocks assigning an overdue restricted provider (HTTP 400)',
      manualBookingBlocked,
      { manualBookingBlocked }
    );

    // 4.2 Online direct booking blocks restricted provider
    let directBookingBlocked = false;
    try {
      await axios.post(
        `${BASE_URL}/bookings`,
        {
          serviceCategoryId: testCat._id.toString(),
          serviceId: testService._id.toString(),
          serviceMode: 'HOME_VISIT',
          providerId: testProviderUser._id.toString(),
          bookingDate: '2026-10-14',
          timeSlot: { startTime: '14:00', endTime: '15:00' },
          serviceAddress: {
            addressLine1: '123 Test Street, Arera Colony',
            city: 'Bhopal',
            state: 'Madhya Pradesh',
            pincode: '462016',
            country: 'India',
            latitude: 23.2599,
            longitude: 77.4126,
          },
        },
        { headers: { Authorization: `Bearer ${customerToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 400 && (err.response?.data?.message?.includes('not available') || err.response?.data?.message?.includes('restricted'))) {
        directBookingBlocked = true;
      }
    }

    recordAudit(
      '4. Restriction Enforcement',
      'createOnlineBooking strictly blocks direct selection of restricted provider (HTTP 400)',
      directBookingBlocked,
      { directBookingBlocked }
    );

    // 4.3 Public provider discovery excludes restricted provider
    const publicProvidersRes = await axios.get(`${BASE_URL}/providers?categoryId=${testCat._id}`);
    const restrictedProviderInPublic = publicProvidersRes.data.providers.some(
      (p: any) => (p.userId?._id || p.userId) === testProviderUser._id.toString()
    );

    recordAudit(
      '4. Restriction Enforcement',
      'Public provider discovery strictly excludes overdue restricted providers',
      restrictedProviderInPublic === false,
      { restrictedProviderFoundInPublic: restrictedProviderInPublic }
    );

    // 4.4 Rebooking suggestions exclude restricted provider
    const rebookSuggestionsRes = await axios.get(`${BASE_URL}/bookings/previously-booked-providers`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    const restrictedInRebooking = rebookSuggestionsRes.data.providers.some(
      (p: any) => p.providerId === testProviderUser._id.toString()
    );

    recordAudit(
      '4. Restriction Enforcement',
      'Previously-booked-providers suggestions strictly exclude overdue restricted providers',
      restrictedInRebooking === false,
      { restrictedProviderFoundInRebooking: restrictedInRebooking }
    );

    // 4.5 Existing accepted and in-progress bookings remain accessible
    const acceptedBooking = await Booking.create({
      bookingNumber: `BK-ACC-EXIST-${testSuffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: testCustomerUser._id,
      customerId: testCustomerUser._id,
      customerDetails: { name: 'Customer Keep', phone: testCustomerUser.phone },
      providerId: testProviderUser._id,
      assignedProviderId: testProviderUser._id,
      serviceCategoryId: testCat._id,
      serviceId: testService._id,
      status: BookingStatus.ACCEPTED,
      serviceMode: 'HOME_VISIT',
      bookingDate: '2026-10-14',
      timeSlot: { startTime: '15:00', endTime: '16:00' },
      pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500, platformFee: 50, providerAmount: 450 },
    });

    const providerBookingsRes = await axios.get(`${BASE_URL}/bookings/provider`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });

    const hasAcceptedBooking = providerBookingsRes.data.bookings.some(
      (b: any) => b.bookingNumber === acceptedBooking.bookingNumber
    );

    recordAudit(
      '4. Restriction Enforcement',
      'Existing accepted bookings remain accessible to restricted provider without cancellation',
      hasAcceptedBooking === true,
      {
        acceptedBookingNumber: acceptedBooking.bookingNumber,
        retainedInProviderBookings: hasAcceptedBooking,
      }
    );

    // =========================================================================
    // CLEANUP ISOLATED TEST DATA
    // =========================================================================
    await User.deleteMany({ _id: { $in: [testProviderUser._id, testCustomerUser._id, testAdminUser._id] } });
    await ProviderProfile.deleteMany({ userId: testProviderUser._id });
    await CustomerProfile.deleteMany({ userId: testCustomerUser._id });
    await Booking.deleteMany({ _id: { $in: [testBooking._id, acceptedBooking._id] } });
    await Settlement.deleteMany({ _id: { $in: [secSettlement._id, razorSettlement._id, overdueSettlement2._id] } });
    await Notification.deleteMany({ userId: testProviderUser._id });

    console.log('\n========================================================================');
    const totalPassed = auditResults.filter((r) => r.passed).length;
    console.log(`Security Audit Completed: ${totalPassed} / ${auditResults.length} Tests Passed`);
    console.log('========================================================================');

    if (totalPassed === auditResults.length) {
      console.log('ALL AUDIT TESTS PASSED WITH CONFIRMED SECURITY EVIDENCE.');
      process.exit(0);
    } else {
      console.error('Some security audit tests failed.');
      process.exit(1);
    }
  } catch (error: any) {
    console.error('Audit run error:', error?.response?.data || error);
    process.exit(1);
  }
}

runSettlementSecurityAudit();
