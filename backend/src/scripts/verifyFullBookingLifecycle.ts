import mongoose from 'mongoose';
import dotenv from 'dotenv';
import assert from 'assert';
import User from '../models/User';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import Booking from '../models/Booking';
import Payment from '../models/Payment';
import {
  createOnlineBooking,
  getCustomerActiveBooking,
  acceptBooking,
  startBooking,
  completeBooking,
} from '../controllers/bookingController';
import { recordCashPayment } from '../controllers/paymentController';
import { BookingStatus, UserRole, VerificationStatus, ServiceMode } from '../constants/enums';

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

async function runVerification() {
  console.log('================================================================');
  console.log('🧪 VERIFYING CAREPULSE END-TO-END BOOKING LIFECYCLE & PERSISTENCE');
  console.log('================================================================');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  // 1. Resolve Customer and Provider test users
  const customerUser = await User.findOne({ email: 'patient@carepulse.in' });
  const providerUser = await User.findOne({ email: 'provider@carepulse.in' });

  assert(customerUser, 'Customer user patient@carepulse.in must exist');
  assert(providerUser, 'Provider user provider@carepulse.in must exist');

  // Ensure active status and provider verification
  customerUser.isActive = true;
  customerUser.isBlocked = false;
  await customerUser.save();

  providerUser.isActive = true;
  providerUser.isBlocked = false;
  providerUser.verificationStatus = VerificationStatus.VERIFIED;
  await providerUser.save();

  // Find a valid active service
  let service = await Service.findOne({ isActive: true, serviceModesSupported: ServiceMode.HOME_VISIT });
  if (!service) {
    service = await Service.findOne({ isActive: true });
  }
  if (!service) {
    service = await Service.findOne();
  }
  assert(service, 'At least one service must exist in database');
  service.isActive = true;
  if (!service.serviceModesSupported.includes(ServiceMode.HOME_VISIT)) {
    service.serviceModesSupported.push(ServiceMode.HOME_VISIT);
  }
  await service.save();

  let category = await ServiceCategory.findById(service.categoryId);
  if (!category) {
    category = await ServiceCategory.findOne();
  }
  assert(category, 'At least one category must exist in database');

  console.log(`✅ Using Customer: ${customerUser.email} (${customerUser._id})`);
  console.log(`✅ Using Provider: ${providerUser.email} (${providerUser._id})`);
  console.log(`✅ Using Service: ${service.name} (Category: ${category?.name})`);

  // Clean up any existing active bookings for these users to ensure clean slate
  await Booking.deleteMany({
    $or: [{ customerId: customerUser._id }, { providerId: providerUser._id }, { assignedProviderId: providerUser._id }],
    status: { $in: [BookingStatus.SEARCHING, BookingStatus.REQUESTED, BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS, BookingStatus.PAYMENT_PENDING] },
  });

  // STEP 1: Verify Initial Active Query is clean
  console.log('\n--- STEP 1: Customer Active Booking before creation ---');
  const reqActive1: any = { user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER } };
  const resActive1 = createMockRes();
  await getCustomerActiveBooking(reqActive1, resActive1, (err) => { if (err) throw err; });
  assert.strictEqual(resActive1.data.hasActive, false, 'Initial state should have no active booking');
  console.log('✅ PASS: hasActive is false');

  // STEP 2: Create Online Booking with Full Structured Address & Coordinates
  console.log('\n--- STEP 2: Customer creates booking (REQUESTED) ---');
  const bookingPayload = {
    serviceId: service._id.toString(),
    serviceCategoryId: (service.categoryId || category?._id).toString(),
    serviceMode: 'HOME_VISIT',
    engagementType: 'ONE_TIME',
    bookingDate: new Date().toISOString().split('T')[0],
    timeSlot: { startTime: '10:00', endTime: '11:00' },
    serviceAddress: {
      houseNumber: 'Flat 402, Lotus Heights',
      street: 'MG Road, Vijay Nagar',
      landmark: 'Near C21 Mall',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452010',
      addressLine1: 'Flat 402, Lotus Heights, MG Road, Vijay Nagar',
      latitude: 22.7533,
      longitude: 75.8937,
    },
  };

  const reqCreate: any = { user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER }, body: bookingPayload };
  const resCreate = createMockRes();
  await createOnlineBooking(reqCreate, resCreate, (err) => { if (err) throw err; });
  if (!resCreate.data?.success) {
    console.error('Create booking failed with:', resCreate.data);
  }
  assert.strictEqual(resCreate.data.success, true, 'Booking creation should succeed');
  const createdBooking = resCreate.data.booking;
  assert(createdBooking, 'Created booking must exist');
  assert([BookingStatus.REQUESTED, BookingStatus.SEARCHING].includes(createdBooking.status), `Initial status must be REQUESTED or SEARCHING, got ${createdBooking.status}`);
  console.log(`✅ PASS: Created Booking #${createdBooking.bookingNumber} (${createdBooking._id}) with status ${createdBooking.status}`);

  // STEP 3: Active Query Persistence for Customer
  console.log('\n--- STEP 3: Customer retrieves active booking ---');
  const reqActive2: any = { user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER } };
  const resActive2 = createMockRes();
  await getCustomerActiveBooking(reqActive2, resActive2, (err) => { if (err) throw err; });
  assert.strictEqual(resActive2.data.hasActive, true, 'Customer should retrieve active booking');
  assert.strictEqual(resActive2.data.booking._id.toString(), createdBooking._id.toString());
  assert([BookingStatus.REQUESTED, BookingStatus.SEARCHING].includes(resActive2.data.booking.status));
  console.log(`✅ PASS: Customer active booking retrieved accurately with status ${resActive2.data.booking.status}`);

  // STEP 4: Prevent Duplicate Booking
  console.log('\n--- STEP 4: Duplicate Booking Guard check ---');
  const reqCreateDup: any = { user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER }, body: bookingPayload };
  const resCreateDup = createMockRes();
  await createOnlineBooking(reqCreateDup, resCreateDup, (err) => { if (err) throw err; });
  assert.strictEqual(resCreateDup.statusCode, 409, 'Duplicate booking creation must be blocked with 409');
  assert.strictEqual(resCreateDup.data.alreadyActive, true, 'alreadyActive must be true');
  console.log('✅ PASS: Duplicate booking blocked with HTTP 409 Conflict');

  // STEP 5: Provider Accepts Booking (REQUESTED -> ACCEPTED with 1 OTP)
  console.log('\n--- STEP 5: Provider accepts booking ---');
  const reqAccept: any = { params: { id: createdBooking._id.toString() }, user: { id: providerUser._id.toString(), role: UserRole.PROVIDER } };
  const resAccept = createMockRes();
  await acceptBooking(reqAccept, resAccept, (err) => { if (err) throw err; });
  assert.strictEqual(resAccept.data.success, true, 'Provider accept must succeed');
  assert.strictEqual(resAccept.data.booking.status, BookingStatus.ACCEPTED, 'Status must be ACCEPTED');
  const generatedOtp = resAccept.data.booking.serviceOtp;
  assert(generatedOtp && generatedOtp.length === 4, 'Single 4-digit serviceOtp must be generated on accept');
  console.log(`✅ PASS: Provider accepted booking. Status: ACCEPTED. Generated Start OTP: ${generatedOtp}`);

  // STEP 6: Customer Sees ACCEPTED and receives Start OTP
  console.log('\n--- STEP 6: Customer active query after accept ---');
  const reqActiveCustAccept: any = { user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER } };
  const resActiveCustAccept = createMockRes();
  await getCustomerActiveBooking(reqActiveCustAccept, resActiveCustAccept, (err) => { if (err) throw err; });
  assert.strictEqual(resActiveCustAccept.data.hasActive, true);
  assert.strictEqual(resActiveCustAccept.data.booking.status, BookingStatus.ACCEPTED);
  assert.strictEqual(resActiveCustAccept.data.booking.serviceOtp, generatedOtp, 'Customer must see the Start OTP');
  console.log(`✅ PASS: Customer active query shows ACCEPTED with Start OTP ${resActiveCustAccept.data.booking.serviceOtp}`);

  // STEP 7: Provider Sees Active Booking on Provider Home
  console.log('\n--- STEP 7: Provider active query after accept ---');
  const reqActiveProvAccept: any = { user: { id: providerUser._id.toString(), role: UserRole.PROVIDER } };
  const resActiveProvAccept = createMockRes();
  await getCustomerActiveBooking(reqActiveProvAccept, resActiveProvAccept, (err) => { if (err) throw err; });
  assert.strictEqual(resActiveProvAccept.data.hasActive, true, 'Provider home must show active booking');
  assert.strictEqual(resActiveProvAccept.data.booking.status, BookingStatus.ACCEPTED);
  assert(resActiveProvAccept.data.booking.serviceAddress?.latitude === 22.7533, 'Google Maps latitude must match');
  assert(resActiveProvAccept.data.booking.serviceAddress?.longitude === 75.8937, 'Google Maps longitude must match');
  console.log('✅ PASS: Provider active query shows ACCEPTED with real address and coordinates');

  // STEP 8: Provider Starts Service with Initial OTP (ACCEPTED -> IN_PROGRESS)
  console.log('\n--- STEP 8: Provider starts service with ONE initial OTP ---');
  const reqStart: any = {
    params: { id: createdBooking._id.toString() },
    body: { otp: generatedOtp },
    user: { id: providerUser._id.toString(), role: UserRole.PROVIDER },
  };
  const resStart = createMockRes();
  await startBooking(reqStart, resStart, (err) => { if (err) throw err; });
  assert.strictEqual(resStart.data.success, true, 'Start booking must succeed with valid OTP');
  assert.strictEqual(resStart.data.booking.status, BookingStatus.IN_PROGRESS, 'Status must transition to IN_PROGRESS');
  console.log('✅ PASS: Service started successfully with 1 OTP. Status: IN_PROGRESS');

  // STEP 9: Slide to Complete (IN_PROGRESS -> PAYMENT_PENDING without ANY second OTP)
  console.log('\n--- STEP 9: Provider Slide to Complete (Zero OTP needed) ---');
  const reqComplete: any = {
    params: { id: createdBooking._id.toString() },
    body: {}, // NO OTP payload!
    user: { id: providerUser._id.toString(), role: UserRole.PROVIDER },
  };
  const resComplete = createMockRes();
  await completeBooking(reqComplete, resComplete, (err) => { if (err) throw err; });
  assert.strictEqual(resComplete.data.success, true, 'Complete service must succeed without OTP');
  assert.strictEqual(resComplete.data.booking.status, BookingStatus.PAYMENT_PENDING, 'Status must transition to PAYMENT_PENDING');
  assert.strictEqual(resComplete.data.booking.paymentStatus, 'PENDING');
  console.log('✅ PASS: Slide to Complete marked service completed without second OTP. Status: PAYMENT_PENDING');

  // STEP 10: Active Booking Persists on both Customer and Provider while PAYMENT_PENDING
  console.log('\n--- STEP 10: Active booking persistence while PAYMENT_PENDING ---');
  const resActiveCustPending = createMockRes();
  await getCustomerActiveBooking(reqActiveCustAccept, resActiveCustPending, (err) => { if (err) throw err; });
  assert.strictEqual(resActiveCustPending.data.hasActive, true, 'Customer card must persist while PAYMENT_PENDING');
  assert.strictEqual(resActiveCustPending.data.booking.status, BookingStatus.PAYMENT_PENDING);

  const resActiveProvPending = createMockRes();
  await getCustomerActiveBooking(reqActiveProvAccept, resActiveProvPending, (err) => { if (err) throw err; });
  assert.strictEqual(resActiveProvPending.data.hasActive, true, 'Provider card must persist while PAYMENT_PENDING');
  assert.strictEqual(resActiveProvPending.data.booking.status, BookingStatus.PAYMENT_PENDING);
  console.log('✅ PASS: Active booking card remains visible on both Customer and Provider homes during PAYMENT_PENDING');

  // STEP 11: Customer Pays (PAYMENT_PENDING -> PAID)
  console.log('\n--- STEP 11: Payment fulfillment ---');
  const reqPay: any = {
    body: { bookingId: createdBooking._id.toString() },
    user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
  };
  const resPay = createMockRes();
  await recordCashPayment(reqPay, resPay, (err) => { if (err) throw err; });
  assert.strictEqual(resPay.data.success, true, 'Payment record must succeed');
  assert.strictEqual(resPay.data.booking.status, BookingStatus.PAID, 'Status must transition to PAID');
  assert.strictEqual(resPay.data.booking.paymentStatus, 'PAID');
  console.log('✅ PASS: Payment fulfilled successfully. Status: PAID');

  // STEP 12: Booking Moves to History (Disappears from Active Home Cards)
  console.log('\n--- STEP 12: Booking moves to history after PAID ---');
  const resActiveCustFinal = createMockRes();
  await getCustomerActiveBooking(reqActiveCustAccept, resActiveCustFinal, (err) => { if (err) throw err; });
  assert.strictEqual(resActiveCustFinal.data.hasActive, false, 'Active booking must disappear for customer after payment');

  const resActiveProvFinal = createMockRes();
  await getCustomerActiveBooking(reqActiveProvAccept, resActiveProvFinal, (err) => { if (err) throw err; });
  assert.strictEqual(resActiveProvFinal.data.hasActive, false, 'Active booking must disappear for provider after payment');
  console.log('✅ PASS: Active booking card cleared from both Customer and Provider homes. Moved to history.');

  console.log('\n================================================================');
  console.log('🎉 ALL 12 END-TO-END FLOW TESTS PASSED FLAWLESSLY!');
  console.log('================================================================');

  await mongoose.disconnect();
}

runVerification().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
