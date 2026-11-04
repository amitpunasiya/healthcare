import assert from 'assert';
import mongoose from 'mongoose';
import User from '../models/User';
import ProviderProfile from '../models/ProviderProfile';
import Booking from '../models/Booking';
import ServiceCategory from '../models/ServiceCategory';
import Service from '../models/Service';
import { UserRole, VerificationStatus, BookingStatus, BookingSource, ServiceMode } from '../constants/enums';
import {
  createOnlineBooking,
  getPreviouslyBookedProviders,
  rejectBooking,
  getCustomerActiveBooking,
} from '../controllers/bookingController';
import { connectDB } from '../config/db';

function createMockRes() {
  let statusCode = 200;
  let responseData: any = null;
  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: any) {
      responseData = data;
      return res;
    },
  };
  return {
    res,
    getStatus: () => statusCode,
    getData: () => responseData,
  };
}

async function runTests() {
  console.log('=== RUNNING COMPREHENSIVE BOOK AGAIN + REJECTED REQUEST + PREVIOUS PROVIDERS TEST SUITE ===\n');

  await connectDB();

  const customerId = new mongoose.Types.ObjectId();
  const otherCustomerId = new mongoose.Types.ObjectId();
  const provider1Id = new mongoose.Types.ObjectId();
  const provider2Id = new mongoose.Types.ObjectId();
  const provider3Id = new mongoose.Types.ObjectId();

  // 1. Create or fetch test categories
  let physioCat = await ServiceCategory.findOne({
    $or: [{ slug: 'physiotherapy' }, { name: 'Physiotherapy' }, { slug: 'test-physiotherapy' }],
  });
  if (!physioCat) {
    physioCat = await ServiceCategory.create({
      name: `Physio_${Date.now()}`,
      slug: `physio-${Date.now()}`,
      description: 'Physiotherapy care services',
    });
  }
  const physioCatId = physioCat._id;

  let elderCareCat = await ServiceCategory.findOne({
    $or: [{ slug: 'elder-care' }, { name: 'Elder Care' }],
  });
  if (!elderCareCat) {
    elderCareCat = await ServiceCategory.create({
      name: 'Elder Care',
      slug: 'elder-care',
      description: 'Compassionate senior care, geriatric nursing, and daily assistance',
      isActive: true,
    });
  }
  const elderCareCatId = elderCareCat._id;

  // 2. Create test services
  let physioService = await Service.findOne({ categoryId: physioCatId, isActive: true });
  if (!physioService) {
    physioService = await Service.create({
      name: 'General Physiotherapy',
      description: 'Comprehensive at-home physiotherapy rehabilitation',
      categoryId: physioCatId,
      basePrice: 450,
      durationMinutes: 45,
      serviceModesSupported: [ServiceMode.HOME_VISIT],
      engagementTypesSupported: ['ONE_TIME'],
      isActive: true,
    });
  }
  const physioServiceId = physioService._id;

  let elderService = await Service.findOne({ categoryId: elderCareCatId, isActive: true });
  if (!elderService) {
    elderService = await Service.create({
      name: 'Elderly Assistance Visit',
      description: 'Supportive eldercare assistance and physical monitoring',
      categoryId: elderCareCatId,
      basePrice: 600,
      durationMinutes: 60,
      serviceModesSupported: [ServiceMode.HOME_VISIT],
      engagementTypesSupported: ['ONE_TIME'],
      isActive: true,
    });
  }
  const elderServiceId = elderService._id;

  // 3. Create test users
  const runId = Math.floor(100000 + Math.random() * 900000);
  const customerCarePulseId = `CP-CUST-${runId}`;
  const otherCustomerCarePulseId = `CP-CUST-${runId + 1}`;
  const provider1CarePulseId = `CP-PROV-${runId + 2}`;
  const provider2CarePulseId = `CP-PROV-${runId + 3}`;
  const provider3CarePulseId = `CP-PROV-${runId + 4}`;
  const phoneSuffix = Math.floor(1000 + Math.random() * 9000);

  await User.create([
    {
      _id: customerId,
      email: `cust_rebook_${Date.now()}_${runId}@test.com`,
      phone: `98${phoneSuffix}0001`,
      role: UserRole.CUSTOMER,
      carePulseId: customerCarePulseId,
      isActive: true,
    },
    {
      _id: otherCustomerId,
      email: `other_cust_${Date.now()}_${runId}@test.com`,
      phone: `98${phoneSuffix}0002`,
      role: UserRole.CUSTOMER,
      carePulseId: otherCustomerCarePulseId,
      isActive: true,
    },
    {
      _id: provider1Id,
      email: `p1_rebook_${Date.now()}_${runId}@test.com`,
      phone: `98${phoneSuffix}0003`,
      role: UserRole.PROVIDER,
      carePulseId: provider1CarePulseId,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    },
    {
      _id: provider2Id,
      email: `p2_rebook_${Date.now()}_${runId}@test.com`,
      phone: `98${phoneSuffix}0004`,
      role: UserRole.PROVIDER,
      carePulseId: provider2CarePulseId,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    },
    {
      _id: provider3Id,
      email: `p3_rebook_${Date.now()}_${runId}@test.com`,
      phone: `98${phoneSuffix}0005`,
      role: UserRole.PROVIDER,
      carePulseId: provider3CarePulseId,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    },
  ]);

  // 4. Provider Profiles
  await ProviderProfile.create([
    {
      userId: provider1Id,
      fullName: 'Rahul Sharma',
      category: physioCatId,
      qualification: 'BPT, MPT',
      experienceYears: 7,
      chargesPerSession: 450,
      homeVisitAvailable: true,
      clinicVisitAvailable: false,
      isAvailable: true,
      latitude: 22.7196,
      longitude: 75.8577, // Indore center (~2.1 km away)
      serviceLocations: ['Indore'],
      workingHours: [],
      rating: 4.8,
      ratingCount: 124,
      totalCompletedBookings: 150,
    },
    {
      userId: provider2Id,
      fullName: 'Dr. Amit Patel',
      category: physioCatId,
      qualification: 'BPT, Sports Physio',
      experienceYears: 5,
      chargesPerSession: 500,
      homeVisitAvailable: true,
      clinicVisitAvailable: false,
      isAvailable: true,
      latitude: 22.7250,
      longitude: 75.8650, // Indore center (~3.4 km away)
      serviceLocations: ['Indore'],
      workingHours: [],
      rating: 4.6,
      ratingCount: 88,
      totalCompletedBookings: 90,
    },
    {
      userId: provider3Id,
      fullName: 'Dr. Neha Verma',
      category: elderCareCatId,
      qualification: 'Senior Care Specialist',
      experienceYears: 8,
      chargesPerSession: 600,
      homeVisitAvailable: true,
      clinicVisitAvailable: false,
      isAvailable: true,
      latitude: 22.7300,
      longitude: 75.8700,
      serviceLocations: ['Indore'],
      workingHours: [],
      rating: 4.9,
      ratingCount: 65,
      totalCompletedBookings: 70,
    },
  ]);

  console.log('✓ Test seed data initialized successfully.\n');

  // --------------------------------------------------------------------------
  // TEST 1: Past Completed Booking in Customer History
  // --------------------------------------------------------------------------
  console.log('Test 1: Creating completed booking for customer with Rahul Sharma...');
  const pastDate1 = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000); // 5 days ago
  const completedBooking1 = await Booking.create({
    bookingNumber: `BK-TEST-${Date.now()}-1`,
    bookingSource: BookingSource.ONLINE,
    createdById: customerId,
    customerId,
    customerCarePulseId,
    customerDetails: {
      name: 'Rohit Customer',
      phone: '9811001100',
    },
    providerId: provider1Id,
    providerCarePulseId: provider1CarePulseId,
    serviceCategoryId: physioCatId,
    serviceCategory: 'Physiotherapy',
    serviceId: physioServiceId,
    serviceMode: ServiceMode.HOME_VISIT,
    bookingDate: pastDate1.toISOString().split('T')[0],
    timeSlot: { startTime: '10:00', endTime: '11:00' },
    status: BookingStatus.COMPLETED,
    paymentStatus: 'PAID',
    serviceAddress: {
      addressLine1: 'Flat 402, Lotus Pride',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452001',
      latitude: 22.7196,
      longitude: 75.8577,
    },
    pricing: { baseFee: 450, totalAmount: 450 },
    createdAt: pastDate1,
  });

  assert.ok(completedBooking1._id, 'Completed booking must exist in DB');
  console.log('✓ Completed booking created with ID:', completedBooking1._id.toString());

  // --------------------------------------------------------------------------
  // TEST 2: Most Recent Provider First & Deduplication
  // --------------------------------------------------------------------------
  console.log('\nTest 2: Creating another booking with Rahul Sharma 2 days ago + Amit Patel 3 days ago...');
  const pastDate2 = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000); // 3 days ago with Amit Patel
  await Booking.create({
    bookingNumber: `BK-TEST-${Date.now()}-2`,
    bookingSource: BookingSource.ONLINE,
    createdById: customerId,
    customerId,
    customerCarePulseId,
    customerDetails: {
      name: 'Rohit Customer',
      phone: '9811001100',
    },
    providerId: provider2Id,
    providerCarePulseId: provider2CarePulseId,
    serviceCategoryId: physioCatId,
    serviceCategory: 'Physiotherapy',
    serviceId: physioServiceId,
    serviceMode: ServiceMode.HOME_VISIT,
    bookingDate: pastDate2.toISOString().split('T')[0],
    timeSlot: { startTime: '14:00', endTime: '15:00' },
    status: BookingStatus.COMPLETED,
    paymentStatus: 'PAID',
    pricing: { baseFee: 500, totalAmount: 500 },
    createdAt: pastDate2,
  });

  const pastDate3 = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000); // 2 days ago with Rahul Sharma (second booking)
  await Booking.create({
    bookingNumber: `BK-TEST-${Date.now()}-3`,
    bookingSource: BookingSource.ONLINE,
    createdById: customerId,
    customerId,
    customerCarePulseId,
    customerDetails: {
      name: 'Rohit Customer',
      phone: '9811001100',
    },
    providerId: provider1Id,
    providerCarePulseId: provider1CarePulseId,
    serviceCategoryId: physioCatId,
    serviceCategory: 'Physiotherapy',
    serviceId: physioServiceId,
    serviceMode: ServiceMode.HOME_VISIT,
    bookingDate: pastDate3.toISOString().split('T')[0],
    timeSlot: { startTime: '16:00', endTime: '17:00' },
    status: BookingStatus.COMPLETED,
    paymentStatus: 'PAID',
    pricing: { baseFee: 450, totalAmount: 450 },
    createdAt: pastDate3,
  });

  // Query previously booked providers for customer
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      query: { categoryId: physioCatId.toString() },
    };
    await getPreviouslyBookedProviders(req, res, () => {});

    assert.strictEqual(getStatus(), 200);
    const data = getData();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.count, 2, 'Should return exactly 2 unique providers despite Rahul Sharma booked twice');

    // Rahul Sharma was booked 2 days ago, Amit was booked 3 days ago -> Rahul Sharma must be FIRST!
    assert.strictEqual(data.providers[0].providerId, provider1Id.toString(), 'Rahul Sharma must be first (most recent)');
    assert.strictEqual(data.providers[0].fullName, 'Rahul Sharma');
    assert.strictEqual(data.providers[1].providerId, provider2Id.toString(), 'Amit Patel must be second');
    console.log('✓ Most recent first ordering and deduplication validated successfully.');
  }

  // --------------------------------------------------------------------------
  // TEST 3: Category Isolation
  // --------------------------------------------------------------------------
  console.log('\nTest 3: Validating category isolation (Elder Care vs Physiotherapy)...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      query: { categoryId: elderCareCatId.toString() },
    };
    await getPreviouslyBookedProviders(req, res, () => {});

    assert.strictEqual(getStatus(), 200);
    const data = getData();
    assert.strictEqual(data.count, 0, 'Elder care should have 0 providers because customer only booked Physio');
    console.log('✓ Category isolation validated.');
  }

  // --------------------------------------------------------------------------
  // TEST 4: Multi-Tenant Security (Other customer cannot see customer providers)
  // --------------------------------------------------------------------------
  console.log('\nTest 4: Validating multi-tenant customer isolation...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: otherCustomerId.toString(), role: UserRole.CUSTOMER },
      query: { categoryId: physioCatId.toString() },
    };
    await getPreviouslyBookedProviders(req, res, () => {});

    assert.strictEqual(getStatus(), 200);
    const data = getData();
    assert.strictEqual(data.count, 0, 'Other customer must have 0 previous providers');
    console.log('✓ Multi-tenant customer isolation validated.');
  }

  // --------------------------------------------------------------------------
  // TEST 5: Book Again creates NEW Booking with rebookedFromBookingId
  // --------------------------------------------------------------------------
  console.log('\nTest 5: Testing "Book Again" flow creating NEW booking with rebookedFromBookingId...');
  let newRebookedBookingId: string = '';
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      body: {
        serviceCategoryId: physioCatId.toString(),
        serviceId: physioServiceId.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        providerId: provider1Id.toString(),
        bookingDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        timeSlot: { startTime: '11:00', endTime: '12:00' },
        serviceAddress: {
          addressLine1: 'Flat 402, Lotus Pride',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          latitude: 22.7196,
          longitude: 75.8577,
        },
        rebookedFromBookingId: completedBooking1._id.toString(),
      },
    };
    await createOnlineBooking(req, res, () => {});

    if (getStatus() !== 201) {
      console.error('Test 5 error payload:', getData());
    }

    assert.strictEqual(getStatus(), 201, 'Booking must be created with 201');
    const data = getData();
    assert.strictEqual(data.success, true);
    newRebookedBookingId = data.booking._id;

    // Verify new booking has rebookedFromBookingId stored
    const newBookingDoc = await Booking.findById(newRebookedBookingId);
    assert.ok(newBookingDoc, 'New booking document must exist');
    assert.strictEqual(
      newBookingDoc.rebookedFromBookingId?.toString(),
      completedBooking1._id.toString(),
      'New booking must reference the original booking ID'
    );
    assert.strictEqual(newBookingDoc.providerId?.toString(), provider1Id.toString());
    assert.strictEqual(newBookingDoc.customerCarePulseId, customerCarePulseId);
    assert.strictEqual(newBookingDoc.providerCarePulseId, provider1CarePulseId);

    // Verify old booking was NOT mutated or altered
    const originalBookingDoc = await Booking.findById(completedBooking1._id);
    assert.strictEqual(originalBookingDoc?.status, BookingStatus.COMPLETED, 'Original booking status must remain COMPLETED');
    console.log('✓ Book Again created new booking with rebookedFromBookingId, old booking preserved untouched.');
  }

  // --------------------------------------------------------------------------
  // TEST 6: Provider Rejection sets REJECTED status + audit fields
  // --------------------------------------------------------------------------
  console.log('\nTest 6: Specialist Rahul Sharma rejects booking request...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: provider1Id.toString(), role: UserRole.PROVIDER },
      params: { id: newRebookedBookingId },
      body: {
        reason: 'Currently out of station for clinic conference',
      },
    };
    await rejectBooking(req, res, () => {});

    assert.strictEqual(getStatus(), 200);
    const data = getData();
    assert.strictEqual(data.success, true);

    // Verify database state of rejected booking
    const rejectedBookingDoc = await Booking.findById(newRebookedBookingId);
    assert.ok(rejectedBookingDoc);
    assert.strictEqual(rejectedBookingDoc.status, BookingStatus.REJECTED, 'Status must be REJECTED');
    assert.ok(rejectedBookingDoc.rejectedAt, 'rejectedAt timestamp must be recorded');
    assert.strictEqual(rejectedBookingDoc.rejectionReason, 'Currently out of station for clinic conference');
    assert.strictEqual(rejectedBookingDoc.rejectedBy?.toString(), provider1Id.toString());
    console.log('✓ Provider rejection properly stored with REJECTED status, reason, rejectedAt, and rejectedBy.');
  }

  // --------------------------------------------------------------------------
  // TEST 7: Customer active booking check exposes rejected booking
  // --------------------------------------------------------------------------
  console.log('\nTest 7: Validating Customer active booking returns rejected request notification...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
    };
    await getCustomerActiveBooking(req, res, () => {});

    assert.strictEqual(getStatus(), 200);
    const data = getData();
    assert.strictEqual(data.success, true);
    assert.ok(data.rejectedBooking, 'Customer must receive rejectedBooking payload');
    assert.strictEqual(data.rejectedBooking._id.toString(), newRebookedBookingId.toString());
    assert.strictEqual(data.rejectedBooking.status, BookingStatus.REJECTED);
    console.log('✓ Customer immediately sees rejected booking on home / active queries.');
  }

  // --------------------------------------------------------------------------
  // TEST 8: Exclude Rejected Provider from subsequent Previous Providers list
  // --------------------------------------------------------------------------
  console.log('\nTest 8: Validating excludeProviderIds filters out rejected provider (Rahul Sharma)...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      query: {
        categoryId: physioCatId.toString(),
        excludeProviderIds: provider1Id.toString(),
      },
    };
    await getPreviouslyBookedProviders(req, res, () => {});

    assert.strictEqual(getStatus(), 200);
    const data = getData();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.count, 1, 'Only 1 provider should remain (Amit Patel)');
    assert.strictEqual(data.providers[0].providerId, provider2Id.toString(), 'Provider 2 (Amit Patel) must be returned');
    console.log('✓ Exclude rejected provider logic successfully filters out Rahul Sharma from next attempt.');
  }

  // --------------------------------------------------------------------------
  // TEST 9: Second Attempt with Alternative Previous Provider (Amit Patel)
  // --------------------------------------------------------------------------
  console.log('\nTest 9: Customer sends request to alternate previous provider (Amit Patel)...');
  let secondBookingId = '';
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      body: {
        serviceCategoryId: physioCatId.toString(),
        serviceId: physioServiceId.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        providerId: provider2Id.toString(),
        bookingDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        timeSlot: { startTime: '11:00', endTime: '12:00' },
        serviceAddress: {
          addressLine1: 'Flat 402, Lotus Pride',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          latitude: 22.7196,
          longitude: 75.8577,
        },
        rebookedFromBookingId: newRebookedBookingId, // Chained from rejected attempt
      },
    };
    await createOnlineBooking(req, res, () => {});

    assert.strictEqual(getStatus(), 201);
    const data = getData();
    secondBookingId = data.booking._id;
    assert.ok(secondBookingId);
    console.log('✓ Second booking successfully created for Amit Patel with lineage link.');
  }

  // --------------------------------------------------------------------------
  // TEST 10: Second Provider Rejection & Multiple Exclusions
  // --------------------------------------------------------------------------
  console.log('\nTest 10: Second provider (Amit Patel) also rejects request...');
  {
    const { res, getStatus } = createMockRes();
    const req: any = {
      user: { id: provider2Id.toString(), role: UserRole.PROVIDER },
      params: { id: secondBookingId },
      body: { reason: 'Slot already booked at clinic' },
    };
    await rejectBooking(req, res, () => {});
    assert.strictEqual(getStatus(), 200);

    // Verify both providers are excluded when passing multiple IDs
    const { res: res2, getStatus: getStatus2, getData: getData2 } = createMockRes();
    const req2: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      query: {
        categoryId: physioCatId.toString(),
        excludeProviderIds: `${provider1Id.toString()},${provider2Id.toString()}`,
      },
    };
    await getPreviouslyBookedProviders(req2, res2, () => {});
    assert.strictEqual(getStatus2(), 200);
    assert.strictEqual(getData2().count, 0, 'Both rejected providers successfully excluded');
    console.log('✓ Multiple rejected providers exclusion confirmed (0 remaining in Physiotherapy).');
  }

  console.log('\n🎉 ALL 10 CORE VERIFICATION SUITES PASSED FLAWLESSLY! 🎉\n');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
