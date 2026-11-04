import assert from 'assert';
import mongoose from 'mongoose';
import ProviderProfile from '../models/ProviderProfile';
import Booking from '../models/Booking';
import User from '../models/User';
import { UserRole, VerificationStatus, BookingStatus } from '../constants/enums';
import {
  getProviderAvailability,
  updateProviderAvailability,
} from '../controllers/providerController';
import {
  getProviderBookings,
  acceptBooking,
  createOnlineBooking,
} from '../controllers/bookingController';
import { connectDB } from '../config/db';

async function runAvailabilityTests() {
  console.log('=== RUNNING "READY TO WORK" AVAILABILITY INTEGRATION TESTS ===\n');

  await connectDB();

  // Test 1: Provider Profile Model Defaults
  console.log('Test 1: Verifying ProviderProfile defaults to isAvailable: false...');
  const testUserId = new mongoose.Types.ObjectId();
  const testCatId = new mongoose.Types.ObjectId();
  const testServiceId = new mongoose.Types.ObjectId();

  const profile = new ProviderProfile({
    userId: testUserId,
    fullName: 'Dr. Test Availability',
    category: testCatId,
    qualification: 'BPT, MPT Ortho',
    experienceYears: 5,
    chargesPerSession: 500,
    servicesOffered: [testServiceId],
  });

  assert.strictEqual(profile.isAvailable, false, 'Default isAvailable must be false');
  assert.strictEqual(profile.availabilityStatus, 'offline', 'Default availabilityStatus must be offline');
  await profile.save();
  console.log('✓ Model defaults to false (OFF) as required.\n');

  // Test 2: getProviderAvailability Controller Handler
  console.log('Test 2: Verifying getProviderAvailability controller endpoint...');
  let responseData: any = null;
  const mockReqGet: any = {
    user: { id: testUserId.toString(), role: UserRole.PROVIDER },
  };
  const mockResGet: any = {
    json: (data: any) => {
      responseData = data;
      return mockResGet;
    },
    status: (code: number) => mockResGet,
  };

  await getProviderAvailability(mockReqGet, mockResGet, (err: any) => {
    throw err;
  });

  assert.strictEqual(responseData.success, true);
  assert.strictEqual(responseData.isAvailable, false);
  assert.strictEqual(responseData.availabilityStatus, 'offline');
  console.log('✓ GET /provider/availability returns isAvailable: false.\n');

  // Test 3: updateProviderAvailability Controller Handler (Toggle ON)
  console.log('Test 3: Toggling availability to ON (isAvailable: true)...');
  const mockReqPatchOn: any = {
    user: { id: testUserId.toString(), role: UserRole.PROVIDER },
    body: { isAvailable: true },
  };
  await updateProviderAvailability(mockReqPatchOn, mockResGet, (err: any) => {
    throw err;
  });

  assert.strictEqual(responseData.success, true);
  assert.strictEqual(responseData.isAvailable, true);
  assert.strictEqual(responseData.availabilityStatus, 'available');
  assert.strictEqual(responseData.message, 'You are now available for new bookings.');

  const updatedInDb = await ProviderProfile.findOne({ userId: testUserId });
  assert.strictEqual(updatedInDb?.isAvailable, true);
  assert.strictEqual(updatedInDb?.availabilityStatus, 'available');
  assert.ok(updatedInDb?.lastAvailabilityToggleAt, 'lastAvailabilityToggleAt must be recorded');
  console.log('✓ Successfully toggled to ON in database.\n');

  // Test 4: updateProviderAvailability Controller Handler (Toggle OFF)
  console.log('Test 4: Toggling availability to OFF (isAvailable: false)...');
  const mockReqPatchOff: any = {
    user: { id: testUserId.toString(), role: UserRole.PROVIDER },
    body: { isAvailable: false },
  };
  await updateProviderAvailability(mockReqPatchOff, mockResGet, (err: any) => {
    throw err;
  });

  assert.strictEqual(responseData.success, true);
  assert.strictEqual(responseData.isAvailable, false);
  assert.strictEqual(responseData.availabilityStatus, 'offline');
  assert.strictEqual(responseData.message, 'You are now unavailable for new bookings.');

  const updatedOffInDb = await ProviderProfile.findOne({ userId: testUserId });
  assert.strictEqual(updatedOffInDb?.isAvailable, false);
  assert.strictEqual(updatedOffInDb?.availabilityStatus, 'offline');
  console.log('✓ Successfully toggled to OFF in database.\n');

  // Test 5: Verify acceptBooking blocks offline provider
  console.log('Test 5: Verifying acceptBooking rejects offline provider...');
  const testUser = await User.create({
    _id: testUserId,
    email: `provider_avail_${Date.now()}@example.com`,
    role: UserRole.PROVIDER,
    verificationStatus: VerificationStatus.VERIFIED,
    isActive: true,
  });

  const testCustomer = await User.create({
    email: `customer_avail_${Date.now()}@example.com`,
    role: UserRole.CUSTOMER,
    verificationStatus: VerificationStatus.NOT_REQUIRED,
    isActive: true,
  });

  const sampleBooking = await Booking.create({
    bookingNumber: `CP-TEST-${Date.now().toString().slice(-4)}`,
    bookingSource: 'ONLINE',
    createdById: testCustomer._id,
    customerId: testCustomer._id,
    customerDetails: {
      name: 'Ramesh Patel',
      phone: '9876543210',
      email: 'ramesh@example.com',
    },
    pricing: {
      baseFee: 450,
      totalAmount: 450,
    },
    serviceCategoryId: testCatId,
    serviceId: testServiceId,
    serviceMode: 'HOME_VISIT',
    bookingDate: new Date().toISOString().split('T')[0],
    timeSlot: { startTime: '10:00', endTime: '11:00' },
    status: BookingStatus.REQUESTED,
  });

  let statusCode = 200;
  let statusMessage = '';
  const mockResAccept: any = {
    status: (code: number) => {
      statusCode = code;
      return mockResAccept;
    },
    json: (data: any) => {
      statusMessage = data.message;
      return mockResAccept;
    },
  };

  const mockReqAccept: any = {
    params: { id: sampleBooking._id.toString() },
    user: { id: testUserId.toString(), role: UserRole.PROVIDER },
  };

  await acceptBooking(mockReqAccept, mockResAccept, (err: any) => {
    throw err;
  });

  assert.strictEqual(statusCode, 400, 'Must return 400 when offline provider attempts to accept');
  assert.ok(
    statusMessage.includes('Not Available') || statusMessage.includes('Ready to Work'),
    `Message must indicate provider is not available: ${statusMessage}`
  );
  console.log('✓ acceptBooking correctly prevented offline provider from accepting.\n');

  // Test 6: Verify getProviderBookings filters unassigned requests when isAvailable is false
  console.log('Test 6: Verifying getProviderBookings filters out new requests when offline...');
  let bookingsResult: any = null;
  const mockResGetBookings: any = {
    json: (data: any) => {
      bookingsResult = data;
      return mockResGetBookings;
    },
  };

  const mockReqGetBookings: any = {
    user: { id: testUserId.toString(), role: UserRole.PROVIDER },
  };

  await getProviderBookings(mockReqGetBookings, mockResGetBookings, (err: any) => {
    throw err;
  });

  assert.strictEqual(bookingsResult.success, true);
  assert.strictEqual(bookingsResult.isAvailable, false);
  // sampleBooking is unassigned, so it must NOT appear when offline!
  const foundUnassigned = bookingsResult.bookings.some(
    (b: any) => b._id.toString() === sampleBooking._id.toString()
  );
  assert.strictEqual(foundUnassigned, false, 'Unassigned booking must NOT appear when isAvailable is false');
  console.log('✓ Unassigned new bookings correctly hidden when provider is offline.\n');

  // Test 7: Verify accepted bookings remain visible when offline
  console.log('Test 7: Verifying accepted bookings remain visible even when offline...');
  const acceptedBooking = await Booking.create({
    bookingNumber: `CP-ACCEPTED-${Date.now().toString().slice(-4)}`,
    bookingSource: 'ONLINE',
    createdById: testCustomer._id,
    customerId: testCustomer._id,
    customerDetails: {
      name: 'Ramesh Patel',
      phone: '9876543210',
      email: 'ramesh@example.com',
    },
    pricing: {
      baseFee: 450,
      totalAmount: 450,
    },
    providerId: testUserId,
    assignedProviderId: testUserId,
    serviceCategoryId: testCatId,
    serviceId: testServiceId,
    serviceMode: 'HOME_VISIT',
    bookingDate: new Date().toISOString().split('T')[0],
    timeSlot: { startTime: '14:00', endTime: '15:00' },
    status: BookingStatus.ACCEPTED,
  });

  await getProviderBookings(mockReqGetBookings, mockResGetBookings, (err: any) => {
    throw err;
  });

  const foundAccepted = bookingsResult.bookings.some(
    (b: any) => b._id.toString() === acceptedBooking._id.toString()
  );
  assert.strictEqual(foundAccepted, true, 'Existing accepted booking MUST remain visible when offline');
  console.log('✓ Existing accepted booking remains visible and manageable when offline.\n');

  // Test 8: Toggling ON brings back unassigned requests
  console.log('Test 8: Verifying turning ON availability shows unassigned requests again...');
  await ProviderProfile.findOneAndUpdate({ userId: testUserId }, { isAvailable: true });

  await getProviderBookings(mockReqGetBookings, mockResGetBookings, (err: any) => {
    throw err;
  });

  assert.strictEqual(bookingsResult.isAvailable, true);
  const foundUnassignedNow = bookingsResult.bookings.some(
    (b: any) => b._id.toString() === sampleBooking._id.toString()
  );
  assert.strictEqual(foundUnassignedNow, true, 'Unassigned booking MUST appear when isAvailable is true');
  console.log('✓ Unassigned new bookings correctly visible when provider is online.\n');

  // Cleanup test documents
  await ProviderProfile.deleteOne({ userId: testUserId });
  await User.deleteMany({ _id: { $in: [testUserId, testCustomer._id] } });
  await Booking.deleteMany({ _id: { $in: [sampleBooking._id, acceptedBooking._id] } });

  await mongoose.disconnect();
  console.log('=== ALL AVAILABILITY TESTS PASSED SUCCESSFULLY! ===\n');
}

runAvailabilityTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
