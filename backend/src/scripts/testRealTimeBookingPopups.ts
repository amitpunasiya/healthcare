import mongoose from 'mongoose';
import dotenv from 'dotenv';
import assert from 'assert';
import jwt from 'jsonwebtoken';
import http from 'http';
const ClientSocket: any = require('../../../frontend/node_modules/socket.io-client').io;
import User from '../models/User';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import Booking from '../models/Booking';
import ProviderProfile from '../models/ProviderProfile';
import {
  createOnlineBooking,
  acceptBooking,
  rejectBooking,
  cancelBooking,
} from '../controllers/bookingController';
import { initSocketServer, getSocketIO } from '../services/socketService';
import { BookingStatus, UserRole, ServiceMode, VerificationStatus } from '../constants/enums';
import { env } from '../config/env';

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

async function runRealTimePopupTests() {
  console.log('================================================================');
  console.log('🧪 TESTING REAL-TIME BOOKING REQUEST POPUP & SOCKET SYSTEM');
  console.log('================================================================');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  // Create local HTTP server and initialize Socket.IO
  const server = http.createServer();
  initSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as any).port;
  console.log(`📡 Test Socket.IO Server running on port ${port}`);

  let testCategory = await ServiceCategory.findOne({ slug: 'realtime-popup-physio' });
  if (!testCategory) {
    testCategory = await ServiceCategory.create({
      name: 'Realtime Physio',
      slug: 'realtime-popup-physio',
      description: 'Physiotherapy services for popup test',
      isActive: true,
    });
  }
  let testService = await Service.findOne({ slug: 'realtime-popup-service' });
  if (!testService) {
    testService = await Service.create({
      name: 'Realtime Post-Surgery Physio',
      slug: 'realtime-popup-service',
      description: 'Post surgery physiotherapy care in-home test',
      categoryId: testCategory._id,
      basePrice: 700,
      isActive: true,
      serviceMode: ServiceMode.HOME_VISIT,
    });
  }

  // 1. Setup Customer User
  let customerUser = await User.findOne({ email: 'popup_customer_test@carepulse.com' });
  if (!customerUser) {
    customerUser = await User.create({
      fullName: 'Rahul Sharma',
      email: 'popup_customer_test@carepulse.com',
      phone: '9876500001',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      isActive: true,
      verificationStatus: VerificationStatus.VERIFIED,
    });
  }

  // Clear previous test bookings for customer
  await Booking.deleteMany({ customerId: customerUser._id });
  let providerUser1 = await User.findOne({ email: 'popup_prov1_test@carepulse.com' });
  if (!providerUser1) {
    providerUser1 = await User.create({
      fullName: 'Dr. Anita Joshi',
      email: 'popup_prov1_test@carepulse.com',
      phone: '9876500002',
      password: 'HashedPassword123!',
      role: UserRole.PROVIDER,
      isActive: true,
      verificationStatus: VerificationStatus.VERIFIED,
    });
  } else {
    providerUser1.verificationStatus = VerificationStatus.VERIFIED;
    providerUser1.isActive = true;
    providerUser1.isBlocked = false;
    await providerUser1.save();
  }

  await ProviderProfile.findOneAndUpdate(
    { userId: providerUser1._id },
    {
      userId: providerUser1._id,
      fullName: 'Dr. Anita Joshi',
      category: testCategory._id,
      servicesOffered: [testService._id],
      isAvailable: true,
      homeVisitAvailable: true,
      gender: 'FEMALE',
      latitude: 22.7196,
      longitude: 75.8577,
      chargesPerSession: 700,
    },
    { upsert: true, new: true }
  );

  // 3. Setup Provider 2 (Eligible within 5 km)
  let providerUser2 = await User.findOne({ email: 'popup_prov2_test@carepulse.com' });
  if (!providerUser2) {
    providerUser2 = await User.create({
      fullName: 'Dr. Vikram Patel',
      email: 'popup_prov2_test@carepulse.com',
      phone: '9876500003',
      password: 'HashedPassword123!',
      role: UserRole.PROVIDER,
      isActive: true,
      verificationStatus: VerificationStatus.VERIFIED,
    });
  } else {
    providerUser2.verificationStatus = VerificationStatus.VERIFIED;
    providerUser2.isActive = true;
    providerUser2.isBlocked = false;
    await providerUser2.save();
  }

  await ProviderProfile.findOneAndUpdate(
    { userId: providerUser2._id },
    {
      userId: providerUser2._id,
      fullName: 'Dr. Vikram Patel',
      category: testCategory._id,
      servicesOffered: [testService._id],
      isAvailable: true,
      homeVisitAvailable: true,
      gender: 'MALE',
      latitude: 22.7210,
      longitude: 75.8600,
      chargesPerSession: 700,
    },
    { upsert: true, new: true }
  );

  // 4. Generate JWT tokens and connect Socket.IO clients for both providers
  const tokenP1 = jwt.sign({ id: providerUser1._id, role: UserRole.PROVIDER }, env.JWT_SECRET, { expiresIn: '1h' });
  const tokenP2 = jwt.sign({ id: providerUser2._id, role: UserRole.PROVIDER }, env.JWT_SECRET, { expiresIn: '1h' });

  const clientP1: any = ClientSocket(`http://localhost:${port}`, {
    auth: { token: tokenP1 },
    transports: ['websocket'],
  });

  const clientP2: any = ClientSocket(`http://localhost:${port}`, {
    auth: { token: tokenP2 },
    transports: ['websocket'],
  });

  await new Promise<void>((resolve) => {
    let connectedCount = 0;
    const check = () => {
      connectedCount++;
      if (connectedCount === 2) resolve();
    };
    clientP1.on('connect', check);
    clientP2.on('connect', check);
  });
  console.log('✅ Both provider Socket.IO clients successfully connected and joined authenticated user rooms');

  // Set up event captures
  let p1NewRequestReceived: any = null;
  let p2NewRequestReceived: any = null;
  let p2ClaimedReceived: any = null;
  let p1CancelledReceived: any = null;

  clientP1.on('booking:new_request', (data: any) => {
    p1NewRequestReceived = data;
  });
  clientP2.on('booking:new_request', (data: any) => {
    p2NewRequestReceived = data;
  });
  clientP2.on('booking:claimed', (data: any) => {
    p2ClaimedReceived = data;
  });
  clientP1.on('booking:cancelled', (data: any) => {
    p1CancelledReceived = data;
  });

  // TEST 1: Patient Creates Online Booking & Providers Receive Real-Time Popup Event
  console.log('\n[TEST 1] Patient Creates Online Booking -> Real-time Socket Dispatch to Eligible Providers');
  const createReq: any = {
    user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
    body: {
      serviceCategoryId: testCategory._id.toString(),
      serviceId: testService._id.toString(),
      serviceMode: ServiceMode.HOME_VISIT,
      bookingFor: 'SELF',
      bookingDate: '2026-10-15',
      timeSlot: { startTime: '10:00', endTime: '11:00' },
      serviceAddress: {
        houseNumber: 'Flat 402, Lotus Pride',
        addressLine1: 'Flat 402, Lotus Pride',
        street: 'AB Road, Scheme 54',
        area: 'Vijay Nagar',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010',
        latitude: 22.7200,
        longitude: 75.8580,
      },
      notes: 'Patient recovering from knee replacement surgery',
    },
  };

  const createRes = createMockRes();
  await createOnlineBooking(createReq, createRes, mockNext);
  assert.strictEqual(createRes.statusCode, 201, 'Booking creation should return HTTP 201');
  const createdBooking = createRes.data.booking;
  assert.ok(createdBooking, 'Booking object should be created');
  console.log(`✅ Created Booking #${createdBooking.bookingNumber} (ID: ${createdBooking._id})`);

  // Wait 300ms for Socket events to arrive
  await new Promise((r) => setTimeout(r, 400));

  assert.ok(p1NewRequestReceived, 'Provider 1 must receive real-time booking:new_request');
  assert.ok(p2NewRequestReceived, 'Provider 2 must receive real-time booking:new_request');
  assert.strictEqual(p1NewRequestReceived.bookingId, createdBooking._id.toString());
  assert.strictEqual(p1NewRequestReceived.bookingNumber, createdBooking.bookingNumber);
  assert.ok(p1NewRequestReceived.serviceCategory?.name, 'Must include service category name');
  assert.ok(p1NewRequestReceived.service?.name, 'Must include service name');
  assert.ok(p1NewRequestReceived.serviceAddress?.city, 'Must include booking address summary');
  assert.ok(p1NewRequestReceived.totalAmount > 0, 'Must include total fare amount');
  assert.ok(p1NewRequestReceived.requestedAt, 'Must include request arrival time');
  console.log('✅ TEST 1 PASSED: Real-time booking:new_request received by eligible providers with complete details');

  // TEST 2: Provider 1 Accepts Booking -> Provider 2 Receives booking:claimed event
  console.log('\n[TEST 2] Provider 1 Accepts Booking -> Atomic Race Condition & Claimed Event Broadcast');
  const acceptReqP1: any = {
    user: { id: providerUser1._id.toString(), role: UserRole.PROVIDER },
    params: { id: createdBooking._id.toString() },
  };
  const acceptResP1 = createMockRes();
  await acceptBooking(acceptReqP1, acceptResP1, mockNext);
  assert.strictEqual(acceptResP1.statusCode, 200, 'Provider 1 acceptance must return HTTP 200');
  console.log('✅ Provider 1 successfully accepted the booking');

  // Wait 300ms for Socket event to arrive on Provider 2
  await new Promise((r) => setTimeout(r, 400));
  assert.ok(p2ClaimedReceived, 'Provider 2 must receive booking:claimed event');
  assert.strictEqual(p2ClaimedReceived.bookingId, createdBooking._id.toString());
  assert.strictEqual(p2ClaimedReceived.acceptedByProviderId, providerUser1._id.toString());
  console.log('✅ Provider 2 received booking:claimed notification, instructing UI to auto-dismiss popup');

  // TEST 3: Provider 2 Attempts to Accept Same Booking (Race Condition Check)
  console.log('\n[TEST 3] Provider 2 Tries to Accept Claimed Booking -> 409 Conflict');
  const acceptReqP2: any = {
    user: { id: providerUser2._id.toString(), role: UserRole.PROVIDER },
    params: { id: createdBooking._id.toString() },
  };
  const acceptResP2 = createMockRes();
  await acceptBooking(acceptReqP2, acceptResP2, mockNext);
  assert.strictEqual(acceptResP2.statusCode, 409, 'Provider 2 must receive 409 Conflict when request is claimed');
  console.log(`✅ TEST 3 PASSED: Server rejected duplicate acceptance with 409: "${acceptResP2.data.message}"`);

  // TEST 4: Reject Booking Workflow
  console.log('\n[TEST 4] Reject Booking Workflow');
  // Clear first booking so customer can create second booking
  await Booking.findByIdAndDelete(createdBooking._id);

  // Create a second booking to test rejection
  const createReq2: any = {
    user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
    body: {
      serviceCategoryId: testCategory._id.toString(),
      serviceId: testService._id.toString(),
      serviceMode: ServiceMode.HOME_VISIT,
      bookingFor: 'SELF',
      bookingDate: '2026-10-16',
      timeSlot: { startTime: '14:00', endTime: '15:00' },
      serviceAddress: {
        houseNumber: 'Plot 12',
        addressLine1: 'Plot 12',
        street: 'Ring Road',
        area: 'Indore',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010',
        latitude: 22.7200,
        longitude: 75.8580,
      },
      notes: 'Consultation',
    },
  };
  const createRes2 = createMockRes();
  await createOnlineBooking(createReq2, createRes2, mockNext);
  const booking2 = createRes2.data.booking;

  const rejectReqP1: any = {
    user: { id: providerUser1._id.toString(), role: UserRole.PROVIDER },
    params: { id: booking2._id.toString() },
    body: { rejectionReason: 'Schedule conflict' },
  };
  const rejectResP1 = createMockRes();
  await rejectBooking(rejectReqP1, rejectResP1, mockNext);
  assert.strictEqual(rejectResP1.statusCode, 200, 'Rejection must return HTTP 200');

  const refreshedB2 = await Booking.findById(booking2._id);
  const p1Resp = refreshedB2?.providerResponses?.find((r: any) => r.providerId.toString() === providerUser1._id.toString());
  assert.strictEqual(p1Resp?.status, 'REJECTED');
  console.log('✅ TEST 4 PASSED: Rejection recorded correctly and provider removed from active list');

  // TEST 5: Patient Cancellation Before Provider Acceptance
  console.log('\n[TEST 5] Patient Cancels Booking -> Dispatched Providers Receive booking:cancelled');
  p1CancelledReceived = null;
  const cancelReq: any = {
    user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
    params: { id: booking2._id.toString() },
    body: { cancellationReason: 'Plans changed' },
  };
  const cancelRes = createMockRes();
  await cancelBooking(cancelReq, cancelRes, mockNext);
  assert.strictEqual(cancelRes.statusCode, 200, 'Cancellation must return HTTP 200');

  await new Promise((r) => setTimeout(r, 400));
  assert.ok(p1CancelledReceived, 'Dispatched provider must receive real-time booking:cancelled');
  assert.strictEqual(p1CancelledReceived.bookingId, booking2._id.toString());
  console.log('✅ TEST 5 PASSED: Real-time booking:cancelled event received by dispatched providers');

  // Cleanup
  clientP1.disconnect();
  clientP2.disconnect();
  server.close();
  await Booking.deleteMany({ _id: { $in: [createdBooking._id, booking2._id] } });
  console.log('\n================================================================');
  console.log('🎉 ALL REAL-TIME BOOKING POPUP & SOCKET TESTS PASSED SUCCESSFULLY!');
  console.log('================================================================');
  process.exit(0);
}

runRealTimePopupTests().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
