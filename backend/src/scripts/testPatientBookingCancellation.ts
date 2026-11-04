import mongoose from 'mongoose';
import dotenv from 'dotenv';
import assert from 'assert';
import User from '../models/User';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import Booking from '../models/Booking';
import ProviderProfile from '../models/ProviderProfile';
import {
  createOnlineBooking,
  acceptBooking,
  startBooking,
  completeBooking,
  cancelBooking,
} from '../controllers/bookingController';
import { recordCashPayment } from '../controllers/paymentController';
import { BookingStatus, UserRole, ServiceMode } from '../constants/enums';

dotenv.config();

const createMockRes = () => {
  const res: any = {
    statusCode: 200,
    data: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.data = data;
      return this;
    },
  };
  return res;
};

const mockNext = (err?: any) => {
  if (err) throw err;
};

async function runCancellationTests() {
  console.log('================================================================');
  console.log('🧪 TESTING PATIENT BOOKING CANCELLATION REQUIREMENTS & SAFETY');
  console.log('================================================================');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  // 1. Fetch test users
  const customerUser: any = await User.findOne({ email: 'patient@carepulse.in' });
  const otherCustomer: any =
    (await User.findOne({ email: 'patient2@carepulse.in' })) ||
    (await User.findOne({ role: UserRole.CUSTOMER, _id: { $ne: customerUser?._id } }));
  const providerUser: any = await User.findOne({ email: 'provider@carepulse.in' });

  assert(customerUser, 'Customer user patient@carepulse.in must exist');
  assert(providerUser, 'Provider user provider@carepulse.in must exist');
  assert(otherCustomer, 'Second customer user must exist for authorization tests');

  const category = await ServiceCategory.findOne({ isActive: true });
  assert(category, 'Active service category must exist');

  const service = await Service.findOne({ isActive: true, categoryId: category._id });
  assert(service, 'Active service must exist');

  const providerProfile = await ProviderProfile.findOne({ userId: providerUser._id });
  assert(providerProfile, 'Provider profile must exist');

  console.log('✓ Test environment verified.');
  console.log(`  Customer: ${customerUser.name || customerUser.fullName} (${customerUser._id})`);
  console.log(`  Other Customer: ${otherCustomer.name || otherCustomer.fullName} (${otherCustomer._id})`);
  console.log(`  Provider: ${providerUser.name || providerUser.fullName} (${providerUser._id})`);

  // Clear any existing active bookings for test users so test starts cleanly
  await Booking.updateMany(
    {
      customerId: { $in: [customerUser._id, otherCustomer._id] },
      status: { $in: ['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'] },
    },
    { $set: { status: 'CANCELLED', cancellationReason: 'Test suite pre-cleanup' } }
  );

  // Helper to create fresh booking
  async function createTestBooking() {
    await Booking.updateMany(
      {
        customerId: customerUser._id,
        status: { $in: ['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'] },
      },
      { $set: { status: 'CANCELLED', cancellationReason: 'Test routine reset' } }
    );
    const req: any = {
      user: {
        id: customerUser._id.toString(),
        _id: customerUser._id,
        role: UserRole.CUSTOMER,
        fullName: customerUser.name || customerUser.fullName,
        phone: customerUser.phone,
        email: customerUser.email,
      },
      body: {
        serviceId: service!._id.toString(),
        serviceCategoryId: (service!.categoryId || category!._id).toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: new Date().toISOString().split('T')[0],
        timeSlot: { startTime: '10:00', endTime: '11:00' },
        serviceAddress: {
          houseNumber: '101, Test Lane',
          street: 'Annapurna Road',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          addressLine1: '101, Test Lane, Annapurna Road, Indore',
          latitude: 22.7196,
          longitude: 75.8577,
        },
        pricing: { baseFee: 450, totalAmount: 450 },
      },
    };
    const res = createMockRes();
    await createOnlineBooking(req, res, mockNext);
    assert.strictEqual(res.statusCode, 201, `Failed to create booking: ${JSON.stringify(res.data)}`);
    return res.data.booking;
  }

  // TEST 1: Cancellation before provider acceptance (REQUESTED / SEARCHING / PENDING)
  console.log('\n[TEST 1] Cancellation BEFORE provider accepts (REQUESTED status)...');
  const booking1 = await createTestBooking();
  assert(
    booking1.status === BookingStatus.REQUESTED || booking1.status === BookingStatus.SEARCHING,
    'Initial status must be waiting'
  );

  const cancelReq1: any = {
    user: { id: customerUser._id.toString(), _id: customerUser._id, role: UserRole.CUSTOMER },
    params: { id: booking1._id.toString() },
    body: { cancellationReason: 'Changed my plans before provider accepted' },
  };
  const cancelRes1 = createMockRes();
  await cancelBooking(cancelReq1, cancelRes1, mockNext);

  assert.strictEqual(cancelRes1.statusCode, 200, `Expected 200 OK, got ${cancelRes1.statusCode}`);
  assert.strictEqual(cancelRes1.data.booking.status, BookingStatus.CANCELLED);
  assert.strictEqual(cancelRes1.data.booking.cancelledByRole, 'CUSTOMER');
  assert(cancelRes1.data.booking.cancelledAt, 'cancelledAt must be set');
  assert.strictEqual(
    cancelRes1.data.booking.cancellationReason,
    'Changed my plans before provider accepted'
  );

  // Verify provider cannot accept this cancelled booking
  const acceptReqCancelled: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: booking1._id.toString() },
    body: {},
  };
  const acceptResCancelled = createMockRes();
  await acceptBooking(acceptReqCancelled, acceptResCancelled, mockNext);
  assert.notStrictEqual(acceptResCancelled.statusCode, 200, 'Provider must NOT be able to accept a cancelled booking');
  console.log('✓ TEST 1 PASSED: Booking cancelled successfully before acceptance; provider cannot accept.');

  // TEST 2: Cancellation after provider accepts (ACCEPTED status)
  console.log('\n[TEST 2] Cancellation AFTER provider accepts (ACCEPTED status)...');
  const booking2 = await createTestBooking();

  // Provider accepts booking2
  const acceptReq2: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: booking2._id.toString() },
    body: {},
  };
  const acceptRes2 = createMockRes();
  await acceptBooking(acceptReq2, acceptRes2, mockNext);
  assert.strictEqual(acceptRes2.statusCode, 200, 'Provider failed to accept booking');
  assert.strictEqual(acceptRes2.data.booking.status, BookingStatus.ACCEPTED);

  // Patient cancels accepted booking
  const cancelReq2: any = {
    user: { id: customerUser._id.toString(), _id: customerUser._id, role: UserRole.CUSTOMER },
    params: { id: booking2._id.toString() },
    body: { cancellationReason: 'Need to reschedule appointment' },
  };
  const cancelRes2 = createMockRes();
  await cancelBooking(cancelReq2, cancelRes2, mockNext);

  assert.strictEqual(cancelRes2.statusCode, 200, `Expected 200 OK, got ${cancelRes2.statusCode}`);
  assert.strictEqual(cancelRes2.data.booking.status, BookingStatus.CANCELLED);
  assert.strictEqual(cancelRes2.data.booking.cancelledByRole, 'CUSTOMER');
  assert(cancelRes2.data.booking.cancelledAt, 'cancelledAt must be set');

  // Verify provider cannot start cancelled booking
  const startReqCancelled: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: booking2._id.toString() },
    body: { otp: cancelRes2.data.booking.serviceOtp || '1234' },
  };
  const startResCancelled = createMockRes();
  await startBooking(startReqCancelled, startResCancelled, mockNext);
  assert.notStrictEqual(startResCancelled.statusCode, 200, 'Provider must NOT be able to start a cancelled booking');
  console.log('✓ TEST 2 PASSED: Accepted booking cancelled; provider prevented from starting service.');

  // TEST 3: Cancellation after service starts (IN_PROGRESS) - Must be prevented
  console.log('\n[TEST 3] Active service safety: Cancellation after service starts (IN_PROGRESS)...');
  const booking3 = await createTestBooking();

  // Provider accepts
  const acceptReq3: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: booking3._id.toString() },
    body: {},
  };
  const acceptRes3 = createMockRes();
  await acceptBooking(acceptReq3, acceptRes3, mockNext);

  // Provider starts booking with OTP
  const freshB3 = await Booking.findById(booking3._id);
  const startReq3: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: booking3._id.toString() },
    body: { otp: freshB3!.serviceOtp },
  };
  const startRes3 = createMockRes();
  await startBooking(startReq3, startRes3, mockNext);
  assert.strictEqual(startRes3.statusCode, 200, 'Failed to start service');
  assert.strictEqual(startRes3.data.booking.status, BookingStatus.IN_PROGRESS);

  // Customer tries to cancel during IN_PROGRESS
  const cancelReq3: any = {
    user: { id: customerUser._id.toString(), _id: customerUser._id, role: UserRole.CUSTOMER },
    params: { id: booking3._id.toString() },
    body: { cancellationReason: 'Trying to cancel active session' },
  };
  const cancelRes3 = createMockRes();
  await cancelBooking(cancelReq3, cancelRes3, mockNext);

  assert.strictEqual(cancelRes3.statusCode, 400, 'Direct cancellation must be blocked once service starts');
  assert(
    cancelRes3.data.message.toLowerCase().includes('in progress') ||
      cancelRes3.data.message.toLowerCase().includes('support') ||
      cancelRes3.data.message.toLowerCase().includes('cannot'),
    'Error message must explain cancellation lock and direct to support'
  );
  console.log(`✓ TEST 3 PASSED: Active service cancellation blocked safely: "${cancelRes3.data.message}"`);

  // Complete booking3 for further test
  const completeReq3: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: booking3._id.toString() },
    body: {},
  };
  const completeRes3 = createMockRes();
  await completeBooking(completeReq3, completeRes3, mockNext);
  assert.strictEqual(completeRes3.statusCode, 200, 'Complete booking failed');

  // TEST 4: Attempted cancellation of a completed booking
  console.log('\n[TEST 4] Attempted cancellation of completed booking...');
  const cancelReqCompleted: any = {
    user: { id: customerUser._id.toString(), _id: customerUser._id, role: UserRole.CUSTOMER },
    params: { id: booking3._id.toString() },
    body: { cancellationReason: 'Trying to cancel completed booking' },
  };
  const cancelResCompleted = createMockRes();
  await cancelBooking(cancelReqCompleted, cancelResCompleted, mockNext);
  assert.strictEqual(cancelResCompleted.statusCode, 400, 'Cancellation of completed booking must return 400');
  console.log(`✓ TEST 4 PASSED: Completed booking cannot be cancelled: "${cancelResCompleted.data.message}"`);

  // Close booking3 with payment so customer can make subsequent bookings
  const cashReq3: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    body: { bookingId: booking3._id.toString(), notes: 'Settled post-service payment' },
  };
  const cashRes3 = createMockRes();
  await recordCashPayment(cashReq3, cashRes3, mockNext);
  assert.strictEqual(cashRes3.statusCode, 200, 'Settlement for booking3 failed');

  // TEST 5: Attempted cancellation by a different customer (unauthorized)
  console.log('\n[TEST 5] Attempted cancellation by an unauthorized customer...');
  const booking5 = await createTestBooking();
  const cancelReqUnauthorized: any = {
    user: { id: otherCustomer._id.toString(), _id: otherCustomer._id, role: UserRole.CUSTOMER },
    params: { id: booking5._id.toString() },
    body: { cancellationReason: 'Malicious cancel attempt' },
  };
  const cancelResUnauthorized = createMockRes();
  await cancelBooking(cancelReqUnauthorized, cancelResUnauthorized, mockNext);
  assert.strictEqual(cancelResUnauthorized.statusCode, 403, 'Unauthorized customer must receive 403 Forbidden');
  console.log(`✓ TEST 5 PASSED: Unauthorized cancellation blocked with 403: "${cancelResUnauthorized.data.message}"`);

  // TEST 6: Simultaneous provider acceptance and patient cancellation race condition
  console.log('\n[TEST 6] Simultaneous provider acceptance & patient cancellation race condition...');
  const booking6 = await createTestBooking();

  const cancelReqRace: any = {
    user: { id: customerUser._id.toString(), _id: customerUser._id, role: UserRole.CUSTOMER },
    params: { id: booking6._id.toString() },
    body: { cancellationReason: 'Race condition cancel test' },
  };
  const cancelResRace = createMockRes();

  const acceptReqRace: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: booking6._id.toString() },
    body: {},
  };
  const acceptResRace = createMockRes();

  // Fire both simultaneously
  await Promise.all([
    cancelBooking(cancelReqRace, cancelResRace, mockNext),
    acceptBooking(acceptReqRace, acceptResRace, mockNext),
  ]);

  // Check state consistency
  const finalB6 = await Booking.findById(booking6._id);
  assert(finalB6, 'Booking must exist');
  assert(
    finalB6.status === BookingStatus.CANCELLED || finalB6.status === BookingStatus.ACCEPTED,
    `Booking status must be consistent (ACCEPTED or CANCELLED), got ${finalB6.status}`
  );
  console.log(`✓ TEST 6 PASSED: Atomic transition handled race cleanly. Result status: ${finalB6.status}`);

  // TEST 7: Duplicate cancellation requests
  console.log('\n[TEST 7] Duplicate cancellation request handling...');
  const booking7 = await createTestBooking();
  const cancelReq7: any = {
    user: { id: customerUser._id.toString(), _id: customerUser._id, role: UserRole.CUSTOMER },
    params: { id: booking7._id.toString() },
    body: { cancellationReason: 'First cancel request' },
  };
  const cancelRes7A = createMockRes();
  await cancelBooking(cancelReq7, cancelRes7A, mockNext);
  assert.strictEqual(cancelRes7A.statusCode, 200, 'First cancellation failed');

  // Second cancellation attempt
  const cancelRes7B = createMockRes();
  await cancelBooking(cancelReq7, cancelRes7B, mockNext);
  assert.strictEqual(cancelRes7B.statusCode, 400, 'Duplicate cancellation must return 400');
  console.log(`✓ TEST 7 PASSED: Duplicate cancellation prevented: "${cancelRes7B.data.message}"`);

  // TEST 8: Verify historical records preserved in database
  console.log('\n[TEST 8] Historical booking persistence check...');
  const checkCancelled = await Booking.findById(booking1._id);
  assert(checkCancelled !== null, 'Cancelled booking must NOT be deleted from database');
  assert.strictEqual(checkCancelled.status, BookingStatus.CANCELLED);
  assert(
    checkCancelled.statusHistory.some((h: any) => h.status === BookingStatus.CANCELLED),
    'History timeline must record CANCELLED transition'
  );
  console.log('✓ TEST 8 PASSED: Cancelled records preserved in DB with complete history audit trail.');

  // TEST 9: Existing full lifecycle (booking, OTP, completion, cash payment) continues working
  console.log('\n[TEST 9] Verifying normal non-cancelled lifecycle still works completely...');
  const normalBooking = await createTestBooking();

  // Accept
  const acceptReqNormal: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: normalBooking._id.toString() },
    body: {},
  };
  const acceptResNormal = createMockRes();
  await acceptBooking(acceptReqNormal, acceptResNormal, mockNext);
  assert.strictEqual(acceptResNormal.statusCode, 200, 'Normal accept failed');

  // Start with OTP
  const freshNormal = await Booking.findById(normalBooking._id);
  const startReqNormal: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: normalBooking._id.toString() },
    body: { otp: freshNormal!.serviceOtp },
  };
  const startResNormal = createMockRes();
  await startBooking(startReqNormal, startResNormal, mockNext);
  assert.strictEqual(startResNormal.statusCode, 200, 'Normal start with OTP failed');

  // Complete
  const completeReqNormal: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    params: { id: normalBooking._id.toString() },
    body: {},
  };
  const completeResNormal = createMockRes();
  await completeBooking(completeReqNormal, completeResNormal, mockNext);
  assert.strictEqual(completeResNormal.statusCode, 200, 'Normal completion failed');

  // Cash payment
  const cashReqNormal: any = {
    user: { id: providerUser._id.toString(), _id: providerUser._id, role: UserRole.PROVIDER },
    body: { bookingId: normalBooking._id.toString(), notes: 'Paid after service' },
  };
  const cashResNormal = createMockRes();
  await recordCashPayment(cashReqNormal, cashResNormal, mockNext);
  assert.strictEqual(cashResNormal.statusCode, 200, 'Normal cash payment failed');

  const finalNormal = await Booking.findById(normalBooking._id);
  assert.strictEqual(finalNormal?.paymentStatus, 'PAID');
  assert.strictEqual(finalNormal?.status, BookingStatus.PAID);
  console.log('✓ TEST 9 PASSED: Standard full lifecycle (accept -> OTP -> complete -> payment) 100% operational.');

  console.log('\n================================================================');
  console.log('🎉 ALL 9 CANCELLATION & INTEGRITY TESTS PASSED SUCCESSFULLY!');
  console.log('================================================================');
  await mongoose.disconnect();
}

runCancellationTests().catch((err) => {
  console.error('❌ CANCELLATION TEST FAILED:', err);
  process.exit(1);
});
