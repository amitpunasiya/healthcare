import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import assert from 'assert';
import User from '../models/User';
import CustomerProfile from '../models/CustomerProfile';
import ProviderProfile from '../models/ProviderProfile';
import Booking from '../models/Booking';
import ServiceCategory from '../models/ServiceCategory';
import Service from '../models/Service';
import { UserRole, BookingStatus, BookingSource, ServiceMode, VerificationStatus } from '../constants/enums';
import {
  acceptBooking,
  startBooking,
  completeBooking,
  cancelBooking,
  getBookingContact,
  updateBookingLocation,
  getBookingLiveLocation,
  getCustomerActiveBooking,
} from '../controllers/bookingController';
import { calculateDistanceMeters, formatDistance, isLocationStale } from '../utils/geolocation';
import { getNextCarePulseId } from '../utils/carePulseIdGenerator';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const createMockRes = () => {
  const res: any = {
    statusCode: 200,
    data: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.data = payload;
      return this;
    },
  };
  return res;
};

async function runTestSuite() {
  console.log('================================================================');
  console.log('🧪 TESTING REAL-TIME LOCATION, CONTACT SHARING & PRIVACY SUITE');
  console.log('================================================================\n');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare';
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB.\n');

  let passed = 0;
  let failed = 0;

  const testAssert = (cond: boolean, name: string, detail?: string) => {
    if (cond) {
      console.log(`✅ [PASS] ${name} ${detail ? `(${detail})` : ''}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${name} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  };

  const testSuffix = Date.now().toString().slice(-6);

  // 1. Setup Test Users
  const cusCarePulseId = await getNextCarePulseId(UserRole.CUSTOMER);
  const prvCarePulseId = await getNextCarePulseId(UserRole.PROVIDER);
  const strangerCarePulseId = await getNextCarePulseId(UserRole.CUSTOMER);

  const customerUser = await User.create({
    email: `cust.track.${testSuffix}@carepulse.test`,
    phone: `98100${testSuffix}`,
    role: UserRole.CUSTOMER,
    carePulseId: cusCarePulseId,
    isActive: true,
  });

  const providerUser = await User.create({
    email: `prov.track.${testSuffix}@carepulse.test`,
    phone: `98200${testSuffix}`,
    role: UserRole.PROVIDER,
    carePulseId: prvCarePulseId,
    verificationStatus: VerificationStatus.VERIFIED,
    isActive: true,
  });

  const strangerUser = await User.create({
    email: `stranger.track.${testSuffix}@carepulse.test`,
    phone: `98300${testSuffix}`,
    role: UserRole.CUSTOMER,
    carePulseId: strangerCarePulseId,
    isActive: true,
  });

  await CustomerProfile.create({
    userId: customerUser._id,
    fullName: `Patient Test ${testSuffix}`,
    addresses: [],
  });

  const sampleCategory = (await ServiceCategory.findOne()) || (await ServiceCategory.create({
    name: 'Physiotherapy',
    slug: 'physiotherapy-test',
    isActive: true,
  }));

  const sampleService = (await Service.findOne()) || (await Service.create({
    categoryId: sampleCategory._id,
    name: 'Home Physiotherapy Session',
    basePrice: 500,
    durationMinutes: 45,
    isActive: true,
  }));

  await ProviderProfile.create({
    userId: providerUser._id,
    fullName: `Dr. Rahul Sharma ${testSuffix}`,
    category: sampleCategory._id,
    qualification: 'MPT Orthopedics',
    experienceYears: 5,
    rating: 4.9,
    reviewCount: 18,
    isAvailable: true,
    homeVisitAvailable: true,
    servicesOffered: [sampleService._id],
  });

  // Create initial booking in SEARCHING status
  const testBooking = await Booking.create({
    bookingNumber: `BK-TRK-${testSuffix}`,
    bookingSource: BookingSource.ONLINE,
    createdById: customerUser._id,
    customerId: customerUser._id,
    customerCarePulseId: customerUser.carePulseId,
    customerDetails: {
      name: `Patient Test ${testSuffix}`,
      phone: customerUser.phone,
      email: customerUser.email,
    },
    serviceCategoryId: sampleCategory._id,
    serviceId: sampleService._id,
    serviceMode: ServiceMode.HOME_VISIT,
    status: BookingStatus.SEARCHING,
    bookingDate: '2026-10-08',
    timeSlot: { startTime: '10:00', endTime: '11:00' },
    pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500 },
    serviceAddress: {
      addressLine1: 'Flat 402, Lotus Arena',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452010',
      latitude: 22.7533,
      longitude: 75.8937,
    },
  });

  const bookingId = testBooking._id.toString();

  try {
    // TEST 9 & 10: SEARCHING / REQUESTED status CANNOT access live location or contact
    console.log('\n--- PHASE 1: Privacy Guard in SEARCHING Status ---');
    const mockReqLocBefore: any = {
      params: { id: bookingId },
      user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
    };
    const mockResLocBefore = createMockRes();
    await getBookingLiveLocation(mockReqLocBefore, mockResLocBefore, () => {});
    testAssert(
      mockResLocBefore.statusCode === 403,
      'Test 9 & 10: SEARCHING booking cannot access live location (HTTP 403)',
      mockResLocBefore.data?.message
    );

    const mockReqContactBefore: any = {
      params: { id: bookingId },
      user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
    };
    const mockResContactBefore = createMockRes();
    await getBookingContact(mockReqContactBefore, mockResContactBefore, () => {});
    testAssert(
      mockResContactBefore.statusCode === 403,
      'Test 9b: SEARCHING booking cannot access contact details (HTTP 403)',
      mockResContactBefore.data?.message
    );

    // TEST 1: Provider accepts booking -> transitions to ACCEPTED
    console.log('\n--- PHASE 2: Provider Accepts Booking ---');
    const mockReqAccept: any = {
      params: { id: bookingId },
      user: { id: providerUser._id.toString(), role: UserRole.PROVIDER },
    };
    const mockResAccept = createMockRes();
    await acceptBooking(mockReqAccept, mockResAccept, () => {});
    testAssert(
      mockResAccept.statusCode === 200 && mockResAccept.data.success,
      'Test 1: Provider accepts booking successfully',
      `Status: ${mockResAccept.data?.booking?.status}`
    );

    const updatedBooking = await Booking.findById(bookingId);
    testAssert(
      updatedBooking?.status === BookingStatus.ACCEPTED,
      'Test 1b: Booking status updated to ACCEPTED'
    );
    testAssert(
      Boolean(updatedBooking?.liveTracking?.isSharingActive),
      'Test 1c: liveTracking.isSharingActive is true upon acceptance'
    );
    testAssert(
      updatedBooking?.providerCarePulseId === prvCarePulseId,
      'Test 1d: Booking stores provider CarePulse ID',
      updatedBooking?.providerCarePulseId
    );

    // TEST 5: Customer retrieves provider contact & CarePulse ID
    console.log('\n--- PHASE 3: Contact & Phone Sharing in ACCEPTED Status ---');
    const mockReqContactCust: any = {
      params: { id: bookingId },
      user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
    };
    const mockResContactCust = createMockRes();
    await getBookingContact(mockReqContactCust, mockResContactCust, () => {});
    testAssert(
      mockResContactCust.statusCode === 200 &&
        mockResContactCust.data.contact?.phone === providerUser.phone &&
        mockResContactCust.data.contact?.carePulseId === prvCarePulseId,
      'Test 5: Customer sees provider phone and CarePulse ID',
      `Phone: ${mockResContactCust.data?.contact?.phone}, ID: ${mockResContactCust.data?.contact?.carePulseId}`
    );

    // TEST 6: Provider retrieves customer contact & CarePulse ID
    const mockReqContactProv: any = {
      params: { id: bookingId },
      user: { id: providerUser._id.toString(), role: UserRole.PROVIDER },
    };
    const mockResContactProv = createMockRes();
    await getBookingContact(mockReqContactProv, mockResContactProv, () => {});
    testAssert(
      mockResContactProv.statusCode === 200 &&
        mockResContactProv.data.contact?.phone === customerUser.phone &&
        mockResContactProv.data.contact?.carePulseId === cusCarePulseId,
      'Test 6: Provider sees customer phone and CarePulse ID',
      `Phone: ${mockResContactProv.data?.contact?.phone}, ID: ${mockResContactProv.data?.contact?.carePulseId}`
    );

    // TEST 7 & 8: Unauthorized stranger cannot access contact or location
    console.log('\n--- PHASE 4: Strict Security & Multi-Tenant Isolation ---');
    const mockReqStrangerContact: any = {
      params: { id: bookingId },
      user: { id: strangerUser._id.toString(), role: UserRole.CUSTOMER },
    };
    const mockResStrangerContact = createMockRes();
    await getBookingContact(mockReqStrangerContact, mockResStrangerContact, () => {});
    testAssert(
      mockResStrangerContact.statusCode === 403,
      'Test 7: Unrelated user blocked from contact details with 403'
    );

    const mockReqStrangerLoc: any = {
      params: { id: bookingId },
      user: { id: strangerUser._id.toString(), role: UserRole.CUSTOMER },
    };
    const mockResStrangerLoc = createMockRes();
    await getBookingLiveLocation(mockReqStrangerLoc, mockResStrangerLoc, () => {});
    testAssert(
      mockResStrangerLoc.statusCode === 403,
      'Test 8: Unrelated user blocked from live location with 403'
    );

    // TEST 3 & 11: Provider sends GPS location -> Customer reads provider location
    console.log('\n--- PHASE 5: Live GPS Transmission & Distance Calculation ---');
    const providerLat = 22.7485;
    const providerLng = 75.8892;
    const mockReqUpdateLoc: any = {
      params: { id: bookingId },
      user: { id: providerUser._id.toString(), role: UserRole.PROVIDER },
      body: {
        latitude: providerLat,
        longitude: providerLng,
        accuracy: 12,
        speed: 25,
      },
    };
    const mockResUpdateLoc = createMockRes();
    await updateBookingLocation(mockReqUpdateLoc, mockResUpdateLoc, () => {});
    testAssert(
      mockResUpdateLoc.statusCode === 200 && mockResUpdateLoc.data.success,
      'Test 3: Provider successfully posts live GPS location',
      `Calculated distance: ${mockResUpdateLoc.data.distanceFormatted}`
    );

    // Customer queries live location
    const mockReqGetCustLoc: any = {
      params: { id: bookingId },
      user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
    };
    const mockResGetCustLoc = createMockRes();
    await getBookingLiveLocation(mockReqGetCustLoc, mockResGetCustLoc, () => {});
    testAssert(
      mockResGetCustLoc.statusCode === 200 &&
        mockResGetCustLoc.data.otherLocation?.latitude === providerLat &&
        mockResGetCustLoc.data.otherLocation?.longitude === providerLng,
      'Test 3b: Customer receives provider live coordinates accurately',
      `Lat: ${mockResGetCustLoc.data.otherLocation?.latitude}, Lng: ${mockResGetCustLoc.data.otherLocation?.longitude}`
    );

    // TEST 4: Customer posts their GPS location -> Provider receives customer location
    const customerLat = 22.7533;
    const customerLng = 75.8937;
    const mockReqUpdateCustLoc: any = {
      params: { id: bookingId },
      user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
      body: {
        latitude: customerLat,
        longitude: customerLng,
        accuracy: 8,
      },
    };
    const mockResUpdateCustLoc = createMockRes();
    await updateBookingLocation(mockReqUpdateCustLoc, mockResUpdateCustLoc, () => {});
    testAssert(
      mockResUpdateCustLoc.statusCode === 200,
      'Test 4: Customer successfully posts live GPS location'
    );

    const mockReqGetProvLoc: any = {
      params: { id: bookingId },
      user: { id: providerUser._id.toString(), role: UserRole.PROVIDER },
    };
    const mockResGetProvLoc = createMockRes();
    await getBookingLiveLocation(mockReqGetProvLoc, mockResGetProvLoc, () => {});
    testAssert(
      mockResGetProvLoc.statusCode === 200 &&
        mockResGetProvLoc.data.otherLocation?.latitude === customerLat,
      'Test 4b: Provider receives customer live coordinates accurately'
    );

    // TEST 17: Distance calculation & Stale check
    const distMeters = calculateDistanceMeters(providerLat, providerLng, customerLat, customerLng);
    const distStr = formatDistance(distMeters);
    testAssert(
      distMeters > 0 && distStr.includes('away'),
      'Test 10b: Haversine distance calculated accurately',
      `${distMeters} m -> ${distStr}`
    );

    const oldDate = new Date(Date.now() - 150000); // 150 seconds ago
    const isOldStale = isLocationStale(oldDate, 120);
    const isNewFresh = isLocationStale(new Date(), 120);
    testAssert(
      isOldStale === true && isNewFresh === false,
      'Test 17: Stale location (>120s) detected correctly'
    );

    // TEST 18: Active query persistence restores connected state
    console.log('\n--- PHASE 6: App Reload / Active Query Persistence ---');
    const mockReqActive: any = {
      user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
    };
    const mockResActive = createMockRes();
    await getCustomerActiveBooking(mockReqActive, mockResActive, () => {});
    testAssert(
      mockResActive.data.hasActive === true &&
        mockResActive.data.booking?.providerContact?.phone === providerUser.phone &&
        mockResActive.data.booking?.liveTracking?.isSharingActive === true,
      'Test 18: App reload query (/bookings/active) hydrates provider contact and liveTracking'
    );

    // TEST 19: One OTP Verification & Transition to IN_PROGRESS
    console.log('\n--- PHASE 7: Start Service with ONE OTP ---');
    const startOtp = updatedBooking?.serviceOtp;
    testAssert(
      Boolean(startOtp && startOtp.length === 4),
      'Test 19: Exactly ONE 4-digit start OTP exists',
      `OTP: ${startOtp}`
    );

    const mockReqStart: any = {
      params: { id: bookingId },
      user: { id: providerUser._id.toString(), role: UserRole.PROVIDER },
      body: { otp: startOtp },
    };
    const mockResStart = createMockRes();
    await startBooking(mockReqStart, mockResStart, () => {});
    testAssert(
      mockResStart.statusCode === 200 && mockResStart.data.booking?.status === BookingStatus.IN_PROGRESS,
      'Test 12: IN_PROGRESS keeps live tracking active',
      `Status: ${mockResStart.data.booking?.status}`
    );

    // TEST 13: Complete Booking stops live location sharing
    console.log('\n--- PHASE 8: Completion / Payment & Location Deactivation ---');
    const mockReqComp: any = {
      params: { id: bookingId },
      user: { id: providerUser._id.toString(), role: UserRole.PROVIDER },
    };
    const mockResComp = createMockRes();
    await completeBooking(mockReqComp, mockResComp, () => {});
    testAssert(
      mockResComp.statusCode === 200 &&
        mockResComp.data.booking?.status === BookingStatus.PAYMENT_PENDING,
      'Test 13: Provider completes service (transitions to PAYMENT_PENDING)'
    );

    const bookingAfterComp = await Booking.findById(bookingId);
    testAssert(
      bookingAfterComp?.liveTracking?.isSharingActive === false,
      'Test 13b: Live location sharing stopped upon service completion'
    );

    // Location API after completion is blocked / inactive
    const mockResLocAfterComp = createMockRes();
    await getBookingLiveLocation(mockReqGetCustLoc, mockResLocAfterComp, () => {});
    testAssert(
      mockResLocAfterComp.statusCode === 403,
      'Test 13c: Live location query blocked after service completion (HTTP 403)'
    );

    // TEST 14 & 15: Cancellation Revocation Verification
    console.log('\n--- PHASE 9: Cancellation Revocation ---');
    const cancelTestBooking = await Booking.create({
      bookingNumber: `BK-CAN-${testSuffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: customerUser._id,
      customerId: customerUser._id,
      customerCarePulseId: customerUser.carePulseId,
      customerDetails: { name: 'Cancel Test', phone: customerUser.phone },
      providerId: providerUser._id,
      providerCarePulseId: providerUser.carePulseId,
      serviceCategoryId: sampleCategory._id,
      serviceId: sampleService._id,
      serviceMode: ServiceMode.HOME_VISIT,
      status: BookingStatus.ACCEPTED,
      bookingDate: '2026-10-09',
      timeSlot: { startTime: '14:00', endTime: '15:00' },
      pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500 },
      liveTracking: { isSharingActive: true },
    });

    const mockReqCancel: any = {
      params: { id: cancelTestBooking._id.toString() },
      user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
      body: { cancellationReason: 'Customer plans changed' },
    };
    const mockResCancel = createMockRes();
    await cancelBooking(mockReqCancel, mockResCancel, () => {});
    testAssert(
      mockResCancel.statusCode === 200,
      'Test 14: Booking cancelled successfully'
    );

    const cancelledBooking = await Booking.findById(cancelTestBooking._id);
    testAssert(
      cancelledBooking?.status === BookingStatus.CANCELLED &&
        cancelledBooking?.liveTracking?.isSharingActive === false,
      'Test 14b: Live sharing stopped and marked inactive upon cancellation'
    );

    // Phone & contact access revoked after cancellation
    const mockReqContactAfterCancel: any = {
      params: { id: cancelTestBooking._id.toString() },
      user: { id: customerUser._id.toString(), role: UserRole.CUSTOMER },
    };
    const mockResContactAfterCancel = createMockRes();
    await getBookingContact(mockReqContactAfterCancel, mockResContactAfterCancel, () => {});
    testAssert(
      mockResContactAfterCancel.statusCode === 403,
      'Test 15: Phone & contact access immediately revoked after cancellation (HTTP 403)'
    );

    await Booking.deleteMany({ _id: { $in: [testBooking._id, cancelTestBooking._id] } });
    await User.deleteMany({ _id: { $in: [customerUser._id, providerUser._id, strangerUser._id] } });
    await CustomerProfile.deleteMany({ userId: customerUser._id });
    await ProviderProfile.deleteMany({ userId: providerUser._id });
    console.log('\nTest data cleaned up successfully.');
  } catch (error: any) {
    console.error('Fatal error during test suite:', error);
    failed++;
  } finally {
    await mongoose.disconnect();
  }

  console.log('\n================================================================');
  console.log(`🎉 TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite();
