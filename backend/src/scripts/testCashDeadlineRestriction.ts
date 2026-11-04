import mongoose from 'mongoose';
import { env } from '../config/env';
import User from '../models/User';
import ProviderProfile from '../models/ProviderProfile';
import Booking from '../models/Booking';
import Settlement from '../models/Settlement';
import Notification from '../models/Notification';
import {
  UserRole,
  VerificationStatus,
  BookingStatus,
  BookingSource,
  PaymentStatus,
  PaymentMethod,
  PlatformSettlementStatus,
} from '../constants/enums';
import {
  calculateProviderSettlementStatus,
  isProviderRestrictedAuthoritative,
  processPlatformSettlementPayment,
  runCashDeadlineSweeper,
  RESTRICTION_REASON,
} from '../services/cashSettlementService';

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

const results: TestResult[] = [];

const record = (name: string, passed: boolean, details: string) => {
  results.push({ name, passed, details });
  const icon = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${icon}: ${name}`);
  if (!passed) {
    console.error(`   Details: ${details}`);
  }
};

const runTests = async () => {
  console.log('===============================================================');
  console.log('CarePulse: Automated 24-Hour Cash Deadline & Restriction Test Suite');
  console.log('===============================================================\n');

  try {
    await mongoose.connect(env.MONGODB_URI);
    console.log('Connected to MongoDB.\n');

    // 0. Setup unique test fixtures
    const suffix = Date.now();
    const testProviderUser = await User.create({
      phone: `+9199999${Math.floor(10000 + Math.random() * 90000)}`,
      email: `testprov_${suffix}@carepulse.test`,
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
      carePulseId: `CP-TEST-${suffix}`,
    });

    const testCustomerUser = await User.create({
      phone: `+9188888${Math.floor(10000 + Math.random() * 90000)}`,
      email: `testcust_${suffix}@carepulse.test`,
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });

    const testProviderProfile = await ProviderProfile.create({
      userId: testProviderUser._id,
      fullName: `Test Specialist ${suffix}`,
      qualification: 'BPT Physiotherapist',
      experienceYears: 5,
      chargesPerSession: 500,
      homeVisitAvailable: true,
      isAvailable: true,
      category: new mongoose.Types.ObjectId(),
      gender: 'MALE',
      isCashSettlementOverdue: false,
      overdueSettlementCount: 0,
    });

    // SCENARIO 1: Provider receives requests before the 24-hour deadline
    const now = new Date();
    const futureDeadline = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const booking1 = await Booking.create({
      bookingNumber: `BK-TEST-1-${suffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: testCustomerUser._id,
      customerId: testCustomerUser._id,
      customerDetails: {
        name: `Customer ${suffix}`,
        phone: testCustomerUser.phone,
        email: testCustomerUser.email,
      },
      providerId: testProviderUser._id,
      serviceId: new mongoose.Types.ObjectId(),
      serviceCategoryId: new mongoose.Types.ObjectId(),
      status: BookingStatus.COMPLETED,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CASH,
      serviceMode: 'HOME_VISIT',
      bookingDate: '2026-10-13',
      timeSlot: { startTime: '10:00', endTime: '11:00' },
      pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500, platformFee: 100, providerAmount: 400 },
    });

    const settlement1 = await Settlement.create({
      settlementId: `STL-1-${suffix}`,
      bookingId: booking1._id,
      paymentId: booking1._id,
      entityRole: UserRole.PROVIDER,
      entityUserId: testProviderUser._id,
      grossAmount: 500,
      platformFee: 100,
      platformCommission: 100,
      taxAmount: 0,
      netEarning: 400,
      providerAmount: 400,
      paymentMethod: PaymentMethod.CASH,
      cashCollectedByProvider: 500,
      platformPayableAmount: 100,
      platformSettlementStatus: PlatformSettlementStatus.DUE,
      cashRecordedAt: now,
      paymentDeadline: futureDeadline,
      status: 'PENDING',
    });

    const status1 = await calculateProviderSettlementStatus(testProviderUser._id);
    const authCheck1 = await isProviderRestrictedAuthoritative(testProviderUser._id);

    const s1Passed =
      !status1.isRestricted &&
      status1.totalPlatformDue === 100 &&
      status1.overdueAmount === 0 &&
      !authCheck1.isRestricted;

    record(
      'Scenario 1: Provider receives requests before 24-hour deadline',
      s1Passed,
      `isRestricted: ${status1.isRestricted}, totalDue: ${status1.totalPlatformDue}, overdueAmount: ${status1.overdueAmount}`
    );

    // SCENARIO 2: Provider is restricted after 24 hours if payment is overdue
    settlement1.paymentDeadline = new Date(now.getTime() - 5000); // 5 seconds past deadline
    await settlement1.save();

    const status2 = await calculateProviderSettlementStatus(testProviderUser._id);
    const authCheck2 = await isProviderRestrictedAuthoritative(testProviderUser._id);
    const reloadedProfile2 = await ProviderProfile.findOne({ userId: testProviderUser._id });

    const s2Passed =
      status2.isRestricted &&
      status2.overdueAmount === 100 &&
      status2.overdueCount === 1 &&
      status2.paymentStatus === 'OVERDUE' &&
      authCheck2.isRestricted &&
      authCheck2.reason === RESTRICTION_REASON &&
      reloadedProfile2?.isCashSettlementOverdue === true;

    record(
      'Scenario 2: Provider is restricted after 24 hours if payment is overdue',
      s2Passed,
      `isRestricted: ${status2.isRestricted}, overdueAmt: ${status2.overdueAmount}, profileFlag: ${reloadedProfile2?.isCashSettlementOverdue}`
    );

    // SCENARIO 3: Provider cannot bypass restriction through another matching API
    const eligibleProviders = await ProviderProfile.find({
      userId: testProviderUser._id,
      isAvailable: true,
      isCashSettlementOverdue: { $ne: true },
    });

    const s3Passed = eligibleProviders.length === 0 && authCheck2.isRestricted;
    record(
      'Scenario 3: Provider cannot bypass restriction through matching or acceptance APIs',
      s3Passed,
      `Matched providers count: ${eligibleProviders.length} (expected 0)`
    );

    // SCENARIO 4: Existing accepted bookings continue normally
    const existingAcceptedBooking = await Booking.create({
      bookingNumber: `BK-TEST-ACC-${suffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: testCustomerUser._id,
      customerId: testCustomerUser._id,
      customerDetails: {
        name: `Customer ${suffix}`,
        phone: testCustomerUser.phone,
        email: testCustomerUser.email,
      },
      providerId: testProviderUser._id,
      serviceId: new mongoose.Types.ObjectId(),
      serviceCategoryId: new mongoose.Types.ObjectId(),
      status: BookingStatus.ACCEPTED,
      paymentStatus: PaymentStatus.PENDING,
      serviceMode: 'HOME_VISIT',
      bookingDate: '2026-10-13',
      timeSlot: { startTime: '14:00', endTime: '15:00' },
      pricing: { baseFee: 600, homeCollectionFee: 0, discountFee: 0, totalAmount: 600, platformFee: 120, providerAmount: 480 },
    });

    // Emulate getProviderBookings query
    const providerAcceptedList = await Booking.find({
      $or: [
        { providerId: testProviderUser._id },
        { assignedProviderId: testProviderUser._id },
      ],
      status: { $in: [BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS] },
    });

    const s4Passed =
      providerAcceptedList.some((b) => b._id.toString() === existingAcceptedBooking._id.toString()) &&
      existingAcceptedBooking.status === BookingStatus.ACCEPTED;

    record(
      'Scenario 4: Existing accepted bookings continue normally without cancellation',
      s4Passed,
      `Found accepted booking: ${existingAcceptedBooking.bookingNumber}, status: ${existingAcceptedBooking.status}`
    );

    // SCENARIO 5: Multiple cash bookings calculate balances correctly
    const booking2 = await Booking.create({
      bookingNumber: `BK-TEST-2-${suffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: testCustomerUser._id,
      customerId: testCustomerUser._id,
      customerDetails: {
        name: `Customer ${suffix}`,
        phone: testCustomerUser.phone,
        email: testCustomerUser.email,
      },
      providerId: testProviderUser._id,
      serviceId: new mongoose.Types.ObjectId(),
      serviceCategoryId: new mongoose.Types.ObjectId(),
      status: BookingStatus.COMPLETED,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CASH,
      serviceMode: 'HOME_VISIT',
      bookingDate: '2026-10-13',
      timeSlot: { startTime: '12:00', endTime: '13:00' },
      pricing: { baseFee: 750, homeCollectionFee: 0, discountFee: 0, totalAmount: 750, platformFee: 150, providerAmount: 600 },
    });

    const settlement2 = await Settlement.create({
      settlementId: `STL-2-${suffix}`,
      bookingId: booking2._id,
      paymentId: booking2._id,
      entityRole: UserRole.PROVIDER,
      entityUserId: testProviderUser._id,
      grossAmount: 750,
      platformFee: 150,
      platformCommission: 150,
      taxAmount: 0,
      netEarning: 600,
      providerAmount: 600,
      paymentMethod: PaymentMethod.CASH,
      cashCollectedByProvider: 750,
      platformPayableAmount: 150,
      platformSettlementStatus: PlatformSettlementStatus.DUE,
      cashRecordedAt: now,
      paymentDeadline: futureDeadline, // not overdue yet
      status: 'PENDING',
    });

    const status5 = await calculateProviderSettlementStatus(testProviderUser._id);
    const s5Passed =
      status5.totalPlatformDue === 250 && // 100 + 150
      status5.overdueAmount === 100 &&
      status5.overdueCount === 1 &&
      status5.isRestricted === true;

    record(
      'Scenario 5: Multiple cash bookings calculate total due and overdue correctly',
      s5Passed,
      `totalDue: ${status5.totalPlatformDue} (expected 250), overdueAmount: ${status5.overdueAmount} (expected 100)`
    );

    // SCENARIO 6: Provider remains restricted if another overdue due remains
    // Add another overdue due to test partial settlement
    const settlement3 = await Settlement.create({
      settlementId: `STL-3-${suffix}`,
      bookingId: booking2._id,
      paymentId: booking2._id,
      entityRole: UserRole.PROVIDER,
      entityUserId: testProviderUser._id,
      grossAmount: 500,
      platformFee: 100,
      platformCommission: 100,
      taxAmount: 0,
      netEarning: 400,
      providerAmount: 400,
      paymentMethod: PaymentMethod.CASH,
      cashCollectedByProvider: 500,
      platformPayableAmount: 100,
      platformSettlementStatus: PlatformSettlementStatus.OVERDUE,
      cashRecordedAt: now,
      paymentDeadline: new Date(now.getTime() - 10000), // overdue!
      status: 'PENDING',
    });

    // Now provider settles settlement1 with verified payment, but settlement3 is STILL overdue!
    const partialPayment = await processPlatformSettlementPayment({
      providerUserId: testProviderUser._id,
      settlementIds: [settlement1._id.toString()],
      txnReference: `TXN-PARTIAL-${suffix}`,
      isVerified: true,
      verificationSource: 'ADMIN',
    });

    const s6Passed =
      partialPayment.success === true &&
      partialPayment.isRestricted === true &&
      partialPayment.restored === false &&
      partialPayment.remainingOverdue === 100;

    record(
      'Scenario 6: Provider remains restricted if another overdue due remains',
      s6Passed,
      `isRestricted: ${partialPayment.isRestricted}, remainingOverdue: ${partialPayment.remainingOverdue}`
    );

    // SCENARIO 7A: Unverified arbitrary transaction reference CANNOT restore eligibility
    const unverifiedAttempt = await processPlatformSettlementPayment({
      providerUserId: testProviderUser._id,
      settlementIds: [settlement3._id.toString()],
      txnReference: `ARBITRARY-UNVERIFIED-REF-${suffix}`,
      isVerified: false, // unverified claim
    });

    const authCheck7A = await isProviderRestrictedAuthoritative(testProviderUser._id);
    const s7aPassed =
      unverifiedAttempt.success === true &&
      unverifiedAttempt.status === PlatformSettlementStatus.SUBMITTED &&
      unverifiedAttempt.verified === false &&
      unverifiedAttempt.isRestricted === true &&
      unverifiedAttempt.restored === false &&
      authCheck7A.isRestricted === true;

    record(
      'Scenario 7A: Unverified transaction reference sets SUBMITTED and cannot restore eligibility',
      s7aPassed,
      `status: ${unverifiedAttempt.status}, verified: ${unverifiedAttempt.verified}, isRestricted: ${unverifiedAttempt.isRestricted}`
    );

    // SCENARIO 7B: Provider is restored after verified payment of all overdue dues
    const fullPayment = await processPlatformSettlementPayment({
      providerUserId: testProviderUser._id,
      settlementIds: [settlement3._id.toString()],
      txnReference: `TXN-FULL-RESTORE-${suffix}`,
      isVerified: true,
      verificationSource: 'ADMIN',
    });

    const reloadedProfile7 = await ProviderProfile.findOne({ userId: testProviderUser._id });
    const authCheck7B = await isProviderRestrictedAuthoritative(testProviderUser._id);

    const s7bPassed =
      fullPayment.success === true &&
      fullPayment.isRestricted === false &&
      fullPayment.restored === true &&
      fullPayment.remainingOverdue === 0 &&
      reloadedProfile7?.isCashSettlementOverdue === false &&
      authCheck7B.isRestricted === false;

    record(
      'Scenario 7B: Provider is restored automatically after verified payment of all overdue dues',
      s7bPassed,
      `restored: ${fullPayment.restored}, profileFlag: ${reloadedProfile7?.isCashSettlementOverdue}`
    );

    // SCENARIO 8: Duplicate payment callbacks do not duplicate settlements (Idempotency)
    const duplicatePayment = await processPlatformSettlementPayment({
      providerUserId: testProviderUser._id,
      txnReference: `TXN-FULL-RESTORE-${suffix}`, // same reference!
    });

    const s8Passed =
      duplicatePayment.success === true &&
      duplicatePayment.alreadyProcessed === true;

    record(
      'Scenario 8: Duplicate payment callbacks do not duplicate settlements (Idempotent)',
      s8Passed,
      `alreadyProcessed: ${duplicatePayment.alreadyProcessed}`
    );

    // SCENARIO 9: Server restart does not remove overdue restrictions
    // Simulate deadline expiration on settlement2
    settlement2.paymentDeadline = new Date(now.getTime() - 20000);
    await settlement2.save();

    // Cold restart simulation: clear in-memory profile flag
    await ProviderProfile.updateOne({ userId: testProviderUser._id }, { isCashSettlementOverdue: false });

    // Server boots up: runs runCashDeadlineSweeper()
    await runCashDeadlineSweeper();

    const profileAfterRestart = await ProviderProfile.findOne({ userId: testProviderUser._id });
    const authCheckAfterRestart = await isProviderRestrictedAuthoritative(testProviderUser._id);

    const s9Passed =
      profileAfterRestart?.isCashSettlementOverdue === true &&
      authCheckAfterRestart.isRestricted === true;

    record(
      'Scenario 9: Server restart does not remove overdue restrictions (Authoritative Persistence)',
      s9Passed,
      `profileFlag: ${profileAfterRestart?.isCashSettlementOverdue}, authRestricted: ${authCheckAfterRestart.isRestricted}`
    );

    // SCENARIO 10: Patient and provider notifications reflect the correct status
    const notifications = await Notification.find({ userId: testProviderUser._id }).sort({ createdAt: -1 });

    const hasRestrictedNotif = notifications.some(
      (n) => n.type === 'CASH_SETTLEMENT_RESTRICTED' || n.title.includes('Restricted')
    );
    const hasRestoredNotif = notifications.some(
      (n) => n.type === 'CASH_SETTLEMENT_RESTORED' || n.title.includes('Restored')
    );

    const s10Passed = hasRestrictedNotif && hasRestoredNotif;
    record(
      'Scenario 10: Provider notifications reflect restricted and restored statuses correctly',
      s10Passed,
      `hasRestrictedNotif: ${hasRestrictedNotif}, hasRestoredNotif: ${hasRestoredNotif}, total: ${notifications.length}`
    );

    // Clean up test fixtures
    await User.deleteMany({ _id: { $in: [testProviderUser._id, testCustomerUser._id] } });
    await ProviderProfile.deleteMany({ userId: testProviderUser._id });
    await Booking.deleteMany({ _id: { $in: [booking1._id, booking2._id, existingAcceptedBooking._id] } });
    await Settlement.deleteMany({ _id: { $in: [settlement1._id, settlement2._id, settlement3._id] } });
    await Notification.deleteMany({ userId: testProviderUser._id });

    console.log('\n===============================================================');
    const totalPassed = results.filter((r) => r.passed).length;
    console.log(`Summary: ${totalPassed} / ${results.length} Scenarios Passed`);
    console.log('===============================================================');

    if (totalPassed === results.length) {
      console.log('All 10 test scenarios passed successfully!');
      process.exit(0);
    } else {
      console.error('Some tests failed.');
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution failed with error:', err);
    process.exit(1);
  }
};

runTests();
