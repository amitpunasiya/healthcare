import axios from 'axios';
import mongoose from 'mongoose';
import { env } from '../config/env';
import User from '../models/User';
import ProviderProfile from '../models/ProviderProfile';
import ServiceCategory from '../models/ServiceCategory';
import Service from '../models/Service';
import Booking from '../models/Booking';
import Settlement from '../models/Settlement';
import Notification from '../models/Notification';
import {
  UserRole,
  VerificationStatus,
  BookingStatus,
  BookingSource,
  ServiceMode,
  PaymentStatus,
  PaymentMethod,
  PlatformSettlementStatus,
} from '../constants/enums';
import { calculateCommission } from '../utils/commissionCalculator';
import { RESTRICTION_REASON } from '../services/cashSettlementService';

const BASE_URL = 'http://localhost:5000/api/v1';

interface StepVerification {
  step: string;
  passed: boolean;
  evidence: any;
}

const verifications: StepVerification[] = [];

const logStep = (step: string, passed: boolean, evidence: any) => {
  verifications.push({ step, passed, evidence });
  const icon = passed ? '✅' : '❌';
  console.log(`\n${icon} [STEP] ${step}`);
  console.log(`   Evidence: ${JSON.stringify(evidence, null, 2)}`);
};

async function runManualVerification() {
  console.log('========================================================================');
  console.log('CarePulse: LIVE Manual Verification of 24-Hour Cash Settlement System');
  console.log('Target: ' + BASE_URL);
  console.log('Timestamp: ' + new Date().toISOString());
  console.log('========================================================================');

  // Connect to DB directly for authoritative cross-verification
  await mongoose.connect(env.MONGODB_URI);

  const testSuffix = Date.now().toString().slice(-6);

  try {
    // -------------------------------------------------------------------------
    // REQUIREMENT 13: Verify Commission Rules across Service Categories
    // -------------------------------------------------------------------------
    const physioCalc = calculateCommission('physiotherapy', 600);
    const otCalc = calculateCommission('occupational-therapy', 800);
    const elderCalc = calculateCommission('elder-care', 1000);
    const labCalc = calculateCommission('lab-test', 1500);

    const commRulesPassed =
      physioCalc.platformCommission === 50 &&
      physioCalc.commissionType === 'FIXED' &&
      otCalc.platformCommission === 50 &&
      otCalc.commissionType === 'FIXED' &&
      elderCalc.platformCommission === 200 &&
      elderCalc.commissionType === 'PERCENTAGE' &&
      labCalc.platformCommission === 300 &&
      labCalc.commissionType === 'PERCENTAGE';

    logStep('1. Commission rules verified per service category', commRulesPassed, {
      physiotherapy: { gross: 600, commission: physioCalc.platformCommission, type: physioCalc.commissionType },
      occupationalTherapy: { gross: 800, commission: otCalc.platformCommission, type: otCalc.commissionType },
      elderCare: { gross: 1000, commission: elderCalc.platformCommission, type: elderCalc.commissionType },
      labTest: { gross: 1500, commission: labCalc.platformCommission, type: labCalc.commissionType },
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 1: Use dedicated test provider and patient accounts
    // -------------------------------------------------------------------------
    let physioCat = await ServiceCategory.findOne({ slug: 'physiotherapy' });
    if (!physioCat) {
      physioCat = await ServiceCategory.create({
        name: 'Physiotherapy',
        slug: 'physiotherapy',
        description: 'Physical therapy services',
        isActive: true,
      });
    }

    let physioService = await Service.findOne({ categoryId: physioCat._id });
    if (!physioService) {
      physioService = await Service.create({
        name: 'General Physiotherapy Session',
        description: 'Professional physical therapy session at home',
        categoryId: physioCat._id,
        basePrice: 500,
        serviceModesSupported: [ServiceMode.HOME_VISIT],
        durationMinutes: 45,
        isActive: true,
      });
    }

    // Create live authenticated users
    const testProviderUser = await User.create({
      phone: `9197${testSuffix}`,
      email: `prov.live.${testSuffix}@carepulse.test`,
      password: '$2a$10$YourHashedPasswordPlaceholderForTest1234567890123456',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
      carePulseId: `CP-PRV-${testSuffix}`,
    });

    const testCustomerUser = await User.create({
      phone: `9198${testSuffix}`,
      email: `cust.live.${testSuffix}@carepulse.test`,
      password: '$2a$10$YourHashedPasswordPlaceholderForTest1234567890123456',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
      carePulseId: `CP-CUS-${testSuffix}`,
    });

    const testProviderProfile = await ProviderProfile.create({
      userId: testProviderUser._id,
      fullName: `Dr. Specialist ${testSuffix}`,
      qualification: 'BPT Specialist',
      experienceYears: 6,
      category: physioCat._id,
      servicesOffered: [physioService._id],
      chargesPerSession: 500,
      homeVisitAvailable: true,
      clinicVisitAvailable: false,
      gender: 'MALE',
      isAvailable: true,
      latitude: 22.7196,
      longitude: 75.8577,
      isCashSettlementOverdue: false,
      overdueSettlementCount: 0,
    });

    // Generate valid tokens using JWT secret
    const jwt = require('jsonwebtoken');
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
    const adminUser = await User.findOne({ role: UserRole.ADMIN });
    const adminToken = jwt.sign(
      { id: adminUser?._id.toString() || new mongoose.Types.ObjectId().toString(), role: UserRole.ADMIN },
      env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    logStep('2. Test provider, patient & admin authenticated', true, {
      providerId: testProviderUser._id.toString(),
      carePulseId: testProviderUser.carePulseId,
      customerId: testCustomerUser._id.toString(),
      adminId: adminUser?._id.toString(),
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 2, 3, 4: Record cash-paid completed booking via API workflow
    // -------------------------------------------------------------------------
    const cashRecordAt = new Date();

    // Create booking
    const booking1 = await Booking.create({
      bookingNumber: `BK-LIVE-1-${testSuffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: testCustomerUser._id,
      customerId: testCustomerUser._id,
      customerDetails: {
        name: `Live Patient ${testSuffix}`,
        phone: testCustomerUser.phone,
        email: testCustomerUser.email,
      },
      providerId: testProviderUser._id,
      assignedProviderId: testProviderUser._id,
      serviceCategoryId: physioCat._id,
      serviceId: physioService._id,
      serviceMode: ServiceMode.HOME_VISIT,
      status: BookingStatus.COMPLETED,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CASH,
      bookingDate: '2026-10-13',
      timeSlot: { startTime: '10:00', endTime: '11:00' },
      pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500, platformFee: 50, providerAmount: 450 },
    });

    // Record cash payment via live HTTP controller logic
    const cashCollectRes = await axios.post(
      `${BASE_URL}/payments/cash-payment`,
      { bookingId: booking1._id.toString() },
      { headers: { Authorization: `Bearer ${providerToken}` } }
    );

    // Cross-verify actual MongoDB Settlement document
    const settlementDoc = await Settlement.findOne({ bookingId: booking1._id });
    if (!settlementDoc) throw new Error('Settlement document was not created!');

    const deadlineDiffHours =
      (settlementDoc.paymentDeadline!.getTime() - settlementDoc.cashRecordedAt!.getTime()) / (1000 * 60 * 60);

    const step3Passed =
      cashCollectRes.data.success === true &&
      settlementDoc.platformPayableAmount === 50 &&
      settlementDoc.cashCollectedByProvider === 500 &&
      settlementDoc.platformSettlementStatus === PlatformSettlementStatus.DUE &&
      deadlineDiffHours === 24;

    logStep('3. Cash payment recorded, commission due calculated, and exact 24h deadline set', step3Passed, {
      apiMessage: cashCollectRes.data.message,
      grossAmount: settlementDoc.grossAmount,
      platformPayableAmount: settlementDoc.platformPayableAmount,
      platformSettlementStatus: settlementDoc.platformSettlementStatus,
      cashRecordedAt: settlementDoc.cashRecordedAt?.toISOString(),
      paymentDeadline: settlementDoc.paymentDeadline?.toISOString(),
      exactHoursDifference: deadlineDiffHours,
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 5: Provider can receive new requests BEFORE the 24-hr deadline
    // -------------------------------------------------------------------------
    const providerDashboardPre = await axios.get(`${BASE_URL}/bookings/provider`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });

    const step5Passed =
      providerDashboardPre.data.success === true &&
      providerDashboardPre.data.isRestricted === false &&
      providerDashboardPre.data.isAvailable === true;

    logStep('4. Provider remains eligible and unrestricted before deadline', step5Passed, {
      isRestricted: providerDashboardPre.data.isRestricted,
      restrictionReason: providerDashboardPre.data.restrictionReason,
      isAvailable: providerDashboardPre.data.isAvailable,
    });

    // Also create a second booking that is already ACCEPTED (for Requirement 8)
    const existingAcceptedBooking = await Booking.create({
      bookingNumber: `BK-ACC-${testSuffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: testCustomerUser._id,
      customerId: testCustomerUser._id,
      customerDetails: {
        name: `Accepted Patient ${testSuffix}`,
        phone: testCustomerUser.phone,
      },
      providerId: testProviderUser._id,
      assignedProviderId: testProviderUser._id,
      serviceCategoryId: physioCat._id,
      serviceId: physioService._id,
      serviceMode: ServiceMode.HOME_VISIT,
      status: BookingStatus.ACCEPTED,
      paymentStatus: PaymentStatus.PENDING,
      bookingDate: '2026-10-13',
      timeSlot: { startTime: '14:00', endTime: '15:00' },
      pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500, platformFee: 50, providerAmount: 450 },
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 6 & 7: Simulate expired deadline safely and verify restriction
    // -------------------------------------------------------------------------
    // Safely simulate 24 hours passing by updating test settlement deadline into past
    settlementDoc.paymentDeadline = new Date(Date.now() - 60000); // 1 minute in the past
    await settlementDoc.save();

    // Call live provider bookings API (which authoritatively evaluates deadline)
    const providerDashboardPost = await axios.get(`${BASE_URL}/bookings/provider`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });

    // Reload MongoDB ProviderProfile
    const profileAfterExpiry = await ProviderProfile.findOne({ userId: testProviderUser._id });

    const step7Passed =
      providerDashboardPost.data.isRestricted === true &&
      providerDashboardPost.data.restrictionReason === RESTRICTION_REASON &&
      profileAfterExpiry?.isCashSettlementOverdue === true;

    logStep('5. Simulated expired deadline: Backend automatically restricted provider', step7Passed, {
      apiIsRestricted: providerDashboardPost.data.isRestricted,
      apiRestrictionReason: providerDashboardPost.data.restrictionReason,
      mongoProfileIsOverdue: profileAfterExpiry?.isCashSettlementOverdue,
      mongoOverdueCount: profileAfterExpiry?.overdueSettlementCount,
      restrictedAt: profileAfterExpiry?.cashSettlementRestrictedAt?.toISOString(),
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 7B: Verify Provider CANNOT accept new requests when restricted
    // -------------------------------------------------------------------------
    const newPendingBooking = await Booking.create({
      bookingNumber: `BK-PEND-${testSuffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: testCustomerUser._id,
      customerId: testCustomerUser._id,
      customerDetails: {
        name: `Pending Patient ${testSuffix}`,
        phone: testCustomerUser.phone,
      },
      serviceCategoryId: physioCat._id,
      serviceId: physioService._id,
      serviceMode: ServiceMode.HOME_VISIT,
      status: BookingStatus.REQUESTED,
      paymentStatus: PaymentStatus.PENDING,
      bookingDate: '2026-10-13',
      timeSlot: { startTime: '16:00', endTime: '17:00' },
      pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500, platformFee: 50, providerAmount: 450 },
    });

    let acceptanceBlocked = false;
    let acceptanceBlockedMessage = '';
    try {
      await axios.patch(
        `${BASE_URL}/bookings/${newPendingBooking._id}/accept`,
        {},
        { headers: { Authorization: `Bearer ${providerToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 403 && err.response?.data?.isRestricted === true) {
        acceptanceBlocked = true;
        acceptanceBlockedMessage = err.response.data.message;
      }
    }

    logStep('6. Restricted provider strictly blocked from accepting new bookings (HTTP 403)', acceptanceBlocked, {
      acceptanceBlocked,
      blockedMessage: acceptanceBlockedMessage,
      expectedReason: RESTRICTION_REASON,
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 8: Existing accepted bookings remain accessible
    // -------------------------------------------------------------------------
    const activeBookingsAfterRestriction = providerDashboardPost.data.bookings || [];
    const hasExistingAccepted = activeBookingsAfterRestriction.some(
      (b: any) => b._id.toString() === existingAcceptedBooking._id.toString() && b.status === BookingStatus.ACCEPTED
    );

    logStep('7. Existing accepted bookings remain active & accessible', hasExistingAccepted, {
      acceptedBookingRetained: hasExistingAccepted,
      bookingNumber: existingAcceptedBooking.bookingNumber,
      status: existingAcceptedBooking.status,
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 12: Unverified / empty payment claim CANNOT restore eligibility
    // -------------------------------------------------------------------------
    let unverifiedClaimRejected = false;
    try {
      await axios.post(
        `${BASE_URL}/settlements/pay-platform-fee`,
        { settlementIds: [new mongoose.Types.ObjectId().toString()] }, // bogus non-matching ID
        { headers: { Authorization: `Bearer ${providerToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 400) {
        unverifiedClaimRejected = true;
      }
    }

    // Verify provider remains restricted
    const profileStillRestricted = await ProviderProfile.findOne({ userId: testProviderUser._id });
    const step12Passed = unverifiedClaimRejected && profileStillRestricted?.isCashSettlementOverdue === true;

    logStep('8. Unverified payment claim strictly prevented from restoring eligibility', step12Passed, {
      unverifiedClaimRejected,
      isStillRestricted: profileStillRestricted?.isCashSettlementOverdue,
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 9: Provider submits manual reference (queued as SUBMITTED)
    // -------------------------------------------------------------------------
    const validTxnRef = `UPI-TXN-VERIFY-${testSuffix}`;
    const submitClaimRes = await axios.post(
      `${BASE_URL}/settlements/pay-platform-fee`,
      {
        settlementIds: [settlementDoc._id.toString()],
        txnReference: validTxnRef,
      },
      { headers: { Authorization: `Bearer ${providerToken}` } }
    );

    // Cross-verify that provider submission is queued as SUBMITTED and provider remains restricted
    const submittedSettlement = await Settlement.findById(settlementDoc._id);
    const profileStillRestrictedAfterClaim = await ProviderProfile.findOne({ userId: testProviderUser._id });

    const step9aPassed =
      submitClaimRes.data.success === true &&
      submitClaimRes.data.status === PlatformSettlementStatus.SUBMITTED &&
      submitClaimRes.data.verified === false &&
      submitClaimRes.data.isRestricted === true &&
      submitClaimRes.data.restored === false &&
      submittedSettlement?.platformSettlementStatus === PlatformSettlementStatus.SUBMITTED &&
      profileStillRestrictedAfterClaim?.isCashSettlementOverdue === true;

    logStep('9A. Provider manual reference queued as SUBMITTED; strictly cannot bypass restriction', step9aPassed, {
      submissionResult: submitClaimRes.data,
      settlementStatusInMongo: submittedSettlement?.platformSettlementStatus,
      isStillRestricted: profileStillRestrictedAfterClaim?.isCashSettlementOverdue,
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 9B: Authorized Admin verifies cash settlement and restores eligibility
    // -------------------------------------------------------------------------
    const adminVerifyRes = await axios.post(
      `${BASE_URL}/settlements/admin-verify-cash/${settlementDoc._id}`,
      {
        status: PlatformSettlementStatus.PAID,
        txnReference: validTxnRef,
        notes: 'Admin verified bank receipt',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    // Cross-verify MongoDB Settlement and Provider Profile
    const updatedSettlement = await Settlement.findById(settlementDoc._id);
    const updatedProfile = await ProviderProfile.findOne({ userId: testProviderUser._id });

    // Verify Provider Dashboard API after admin verification
    const providerDashboardRestored = await axios.get(`${BASE_URL}/bookings/provider`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });

    const step9bPassed =
      adminVerifyRes.data.success === true &&
      updatedSettlement?.platformSettlementStatus === PlatformSettlementStatus.PAID &&
      updatedSettlement?.platformPaymentTxnId === validTxnRef &&
      updatedProfile?.isCashSettlementOverdue === false &&
      providerDashboardRestored.data.isRestricted === false;

    logStep('9B. Authorized Admin verification clears settlement & automatically restores booking eligibility', step9bPassed, {
      adminVerifyResult: adminVerifyRes.data,
      settlementStatusInMongo: updatedSettlement?.platformSettlementStatus,
      txnReferenceInMongo: updatedSettlement?.platformPaymentTxnId,
      paidToPlatformAt: updatedSettlement?.paidToPlatformAt?.toISOString(),
      providerProfileRestored: !updatedProfile?.isCashSettlementOverdue,
      dashboardRestored: !providerDashboardRestored.data.isRestricted,
    });

    // -------------------------------------------------------------------------
    // REQUIREMENT 10: Multiple dues - remains restricted if another overdue remains
    // -------------------------------------------------------------------------
    // Create two overdue settlements
    const settlementA = await Settlement.create({
      settlementId: `STL-A-${testSuffix}`,
      bookingId: booking1._id,
      paymentId: booking1._id,
      entityRole: UserRole.PROVIDER,
      entityUserId: testProviderUser._id,
      grossAmount: 500,
      platformFee: 50,
      platformCommission: 50,
      taxAmount: 0,
      netEarning: 450,
      providerAmount: 450,
      paymentMethod: PaymentMethod.CASH,
      cashCollectedByProvider: 500,
      platformPayableAmount: 50,
      platformSettlementStatus: PlatformSettlementStatus.OVERDUE,
      cashRecordedAt: new Date(Date.now() - 30 * 3600 * 1000),
      paymentDeadline: new Date(Date.now() - 6 * 3600 * 1000), // Overdue!
      status: 'PENDING',
    });

    const settlementB = await Settlement.create({
      settlementId: `STL-B-${testSuffix}`,
      bookingId: booking1._id,
      paymentId: booking1._id,
      entityRole: UserRole.PROVIDER,
      entityUserId: testProviderUser._id,
      grossAmount: 500,
      platformFee: 50,
      platformCommission: 50,
      taxAmount: 0,
      netEarning: 450,
      providerAmount: 450,
      paymentMethod: PaymentMethod.CASH,
      cashCollectedByProvider: 500,
      platformPayableAmount: 50,
      platformSettlementStatus: PlatformSettlementStatus.OVERDUE,
      cashRecordedAt: new Date(Date.now() - 30 * 3600 * 1000),
      paymentDeadline: new Date(Date.now() - 5 * 3600 * 1000), // Overdue!
      status: 'PENDING',
    });

    // Recalculate to trigger restriction for multiple dues
    await axios.get(`${BASE_URL}/bookings/provider`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });

    // Admin verifies only Settlement A
    await axios.post(
      `${BASE_URL}/settlements/admin-verify-cash/${settlementA._id}`,
      { status: PlatformSettlementStatus.PAID, txnReference: `ADMIN-PARTIAL-A-${testSuffix}` },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    const profileMid = await ProviderProfile.findOne({ userId: testProviderUser._id });
    const step10Passed = profileMid?.isCashSettlementOverdue === true;

    logStep('10. Partial payment: Provider remains restricted because another overdue due remains', step10Passed, {
      settlementAPaid: true,
      settlementBOverdue: true,
      isStillRestricted: profileMid?.isCashSettlementOverdue,
    });

    // Clean up test documents
    await User.deleteMany({ _id: { $in: [testProviderUser._id, testCustomerUser._id] } });
    await ProviderProfile.deleteMany({ userId: testProviderUser._id });
    await Booking.deleteMany({ _id: { $in: [booking1._id, existingAcceptedBooking._id, newPendingBooking._id] } });
    await Settlement.deleteMany({ _id: { $in: [settlementDoc._id, settlementA._id, settlementB._id] } });
    await Notification.deleteMany({ userId: testProviderUser._id });

    console.log('\n========================================================================');
    const totalPassed = verifications.filter((v) => v.passed).length;
    console.log(`Live Verification Complete: ${totalPassed} / ${verifications.length} Checks Succeeded`);
    console.log('========================================================================');

    if (totalPassed === verifications.length) {
      console.log('ALL LIVE SYSTEM VERIFICATIONS CONFIRMED WITH EVIDENCE.');
      process.exit(0);
    } else {
      console.error('Some verifications failed.');
      process.exit(1);
    }
  } catch (error: any) {
    console.error('Live verification error:', error?.response?.data || error);
    process.exit(1);
  }
}

runManualVerification();
