import assert from 'assert';
import mongoose from 'mongoose';
import User from '../models/User';
import ProviderProfile from '../models/ProviderProfile';
import Booking from '../models/Booking';
import Review from '../models/Review';
import ServiceCategory from '../models/ServiceCategory';
import Service from '../models/Service';
import { UserRole, VerificationStatus, BookingStatus, BookingSource, ServiceMode } from '../constants/enums';
import { createReview, getBookingReview, getProviderReviews } from '../controllers/reviewController';
import { getPreviouslyBookedProviders } from '../controllers/bookingController';
import { connectDB } from '../config/db';

async function runTests() {
  console.log('=== RUNNING PROVIDER RATINGS, REVIEWS & PREVIOUS PROVIDERS TEST SUITE ===\n');

  await connectDB();

  const customerId = new mongoose.Types.ObjectId();
  const provider1Id = new mongoose.Types.ObjectId();
  const provider2Id = new mongoose.Types.ObjectId();
  const otherCustomerId = new mongoose.Types.ObjectId();

  // Find or create test categories
  let physioCat = await ServiceCategory.findOne({ slug: 'physiotherapy' });
  if (!physioCat) {
    physioCat = await ServiceCategory.create({
      name: 'Physiotherapy',
      slug: 'physiotherapy',
      description: 'Physiotherapy services',
    });
  }
  const physioCatId = physioCat._id;

  let otCat = await ServiceCategory.findOne({ slug: 'occupational-therapy' });
  if (!otCat) {
    otCat = await ServiceCategory.create({
      name: 'Occupational Therapy',
      slug: 'occupational-therapy',
      description: 'OT services',
    });
  }
  const otCatId = otCat._id;

  // Create test services
  let physioService = await Service.findOne({ categoryId: physioCatId, isActive: true });
  if (!physioService) {
    physioService = await Service.create({
      name: 'Home Physiotherapy Session',
      categoryId: physioCatId,
      basePrice: 500,
      durationMinutes: 60,
      isActive: true,
    });
  }
  const physioServiceId = physioService._id;

  // Create test users
  await User.create([
    { _id: customerId, email: `cust_${Date.now()}@test.com`, phone: '9876543210', role: UserRole.CUSTOMER, fullName: 'Rohit Customer', isActive: true },
    { _id: otherCustomerId, email: `other_${Date.now()}@test.com`, phone: '9876543211', role: UserRole.CUSTOMER, fullName: 'Other Customer', isActive: true },
    { _id: provider1Id, email: `p1_${Date.now()}@test.com`, phone: '9876543212', role: UserRole.PROVIDER, fullName: 'Dr. Rahul Sharma', verificationStatus: VerificationStatus.VERIFIED, isActive: true },
    { _id: provider2Id, email: `p2_${Date.now()}@test.com`, phone: '9876543213', role: UserRole.PROVIDER, fullName: 'Dr. Amit Patel', verificationStatus: VerificationStatus.VERIFIED, isActive: true },
  ]);

  // Create Provider Profiles
  await ProviderProfile.create([
    {
      userId: provider1Id,
      fullName: 'Dr. Rahul Sharma',
      category: physioCatId,
      qualification: 'BPT, MPT Ortho',
      experienceYears: 6,
      chargesPerSession: 500,
      servicesOffered: [physioServiceId],
      homeVisitAvailable: true,
      isAvailable: true,
      availabilityStatus: 'available',
      city: 'Indore',
      rating: 5.0,
      reviewCount: 0,
    },
    {
      userId: provider2Id,
      fullName: 'Dr. Amit Patel',
      category: physioCatId,
      qualification: 'BPT',
      experienceYears: 4,
      chargesPerSession: 450,
      servicesOffered: [physioServiceId],
      homeVisitAvailable: true,
      isAvailable: false, // offline provider
      availabilityStatus: 'offline',
      city: 'Indore',
      rating: 5.0,
      reviewCount: 0,
    },
  ]);

  // Create Completed Bookings
  const booking1 = await Booking.create({
    bookingNumber: `CP-TEST-${Date.now()}-1`,
    bookingSource: BookingSource.ONLINE,
    createdById: customerId,
    customerId,
    customerDetails: { name: 'Rohit Customer', phone: '9876543210' },
    providerId: provider1Id,
    serviceCategoryId: physioCatId,
    serviceId: physioServiceId,
    serviceMode: ServiceMode.HOME_VISIT,
    bookingDate: '2026-10-01',
    timeSlot: { startTime: '10:00', endTime: '11:00' },
    pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500 },
    status: BookingStatus.COMPLETED,
    statusHistory: [{ status: BookingStatus.COMPLETED, changedBy: provider1Id, timestamp: new Date() }],
    createdAt: new Date('2026-10-01T10:00:00Z'),
  });

  const booking2 = await Booking.create({
    bookingNumber: `CP-TEST-${Date.now()}-2`,
    bookingSource: BookingSource.ONLINE,
    createdById: customerId,
    customerId,
    customerDetails: { name: 'Rohit Customer', phone: '9876543210' },
    providerId: provider2Id,
    serviceCategoryId: physioCatId,
    serviceId: physioServiceId,
    serviceMode: ServiceMode.HOME_VISIT,
    bookingDate: '2026-09-28',
    timeSlot: { startTime: '11:00', endTime: '12:00' },
    pricing: { baseFee: 450, homeCollectionFee: 0, discountFee: 0, totalAmount: 450 },
    status: BookingStatus.PAID,
    statusHistory: [{ status: BookingStatus.PAID, changedBy: customerId, timestamp: new Date() }],
    createdAt: new Date('2026-09-28T10:00:00Z'),
  });

  // Non-completed booking (IN_PROGRESS)
  const bookingInProgress = await Booking.create({
    bookingNumber: `CP-TEST-${Date.now()}-3`,
    bookingSource: BookingSource.ONLINE,
    createdById: customerId,
    customerId,
    customerDetails: { name: 'Rohit Customer', phone: '9876543210' },
    providerId: provider1Id,
    serviceCategoryId: physioCatId,
    serviceId: physioServiceId,
    serviceMode: ServiceMode.HOME_VISIT,
    bookingDate: '2026-10-06',
    timeSlot: { startTime: '14:00', endTime: '15:00' },
    pricing: { baseFee: 500, homeCollectionFee: 0, discountFee: 0, totalAmount: 500 },
    status: BookingStatus.IN_PROGRESS,
    statusHistory: [{ status: BookingStatus.IN_PROGRESS, changedBy: provider1Id, timestamp: new Date() }],
  });

  // Helper response builder
  const createMockRes = () => {
    let statusCode = 200;
    let data: any = null;
    const res: any = {
      status: (code: number) => {
        statusCode = code;
        return res;
      },
      json: (d: any) => {
        data = d;
        return res;
      },
    };
    return { res, getStatus: () => statusCode, getData: () => data };
  };

  // -------------------------------------------------------------
  // TEST 1: Review can ONLY be submitted after booking completion
  // -------------------------------------------------------------
  console.log('Test 1: Review cannot be submitted for in-progress booking...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      body: { bookingId: bookingInProgress._id.toString(), rating: 5, comment: 'Great service' },
    };
    await createReview(req, res, () => {});
    assert.strictEqual(getStatus(), 400, 'Must return 400 when booking is not completed');
    console.log('✓ In-progress booking review blocked correctly.\n');
  }

  // -------------------------------------------------------------
  // TEST 2: Customer can only review their OWN booking
  // -------------------------------------------------------------
  console.log('Test 2: Another customer cannot review someone else\'s booking...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: otherCustomerId.toString(), role: UserRole.CUSTOMER },
      body: { bookingId: booking1._id.toString(), rating: 5, comment: 'Fake review' },
    };
    await createReview(req, res, () => {});
    assert.strictEqual(getStatus(), 403, 'Must return 403 unauthorized for other customer');
    console.log('✓ Unauthorized review attempt blocked with 403.\n');
  }

  // -------------------------------------------------------------
  // TEST 3: Submit valid 1-5 star review for completed booking
  // -------------------------------------------------------------
  console.log('Test 3: Customer submits 5-star review on completed booking...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      body: { bookingId: booking1._id.toString(), rating: 5, comment: 'Dr. Rahul was very punctual and helpful!' },
    };
    await createReview(req, res, () => {});
    assert.strictEqual(getStatus(), 201, 'Must return 201 created');
    assert.strictEqual(getData().success, true);
    assert.strictEqual(getData().review.rating, 5);

    // Verify Provider Profile was updated with average rating and review count
    const p1Profile = await ProviderProfile.findOne({ userId: provider1Id });
    assert.strictEqual(p1Profile?.reviewCount, 1);
    assert.strictEqual(p1Profile?.rating, 5.0);
    console.log('✓ Review created and ProviderProfile rating/reviewCount updated.\n');
  }

  // -------------------------------------------------------------
  // TEST 4: Prevent duplicate review on same booking
  // -------------------------------------------------------------
  console.log('Test 4: Customer cannot review same booking twice...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      body: { bookingId: booking1._id.toString(), rating: 4, comment: 'Duplicate review try' },
    };
    await createReview(req, res, () => {});
    assert.strictEqual(getStatus(), 409, 'Must return 409 conflict for duplicate review');
    console.log('✓ Duplicate review blocked.\n');
  }

  // -------------------------------------------------------------
  // TEST 5: Query Provider Public Reviews & Rating Summary
  // -------------------------------------------------------------
  console.log('Test 5: Querying Provider Reviews...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      params: { providerId: provider1Id.toString() },
    };
    await getProviderReviews(req, res, () => {});
    assert.strictEqual(getStatus(), 200);
    assert.strictEqual(getData().totalReviews, 1);
    assert.strictEqual(getData().averageRating, 5.0);
    assert.strictEqual(getData().reviews.length, 1);
    console.log('✓ Provider reviews summary query working properly.\n');
  }

  // -------------------------------------------------------------
  // TEST 6: Previously Booked Providers Query (Category match & Deduplication)
  // -------------------------------------------------------------
  console.log('Test 6: Querying Previously Booked Providers for Physiotherapy...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      query: { categoryId: physioCatId.toString(), city: 'Indore' },
    };
    await getPreviouslyBookedProviders(req, res, () => {});
    assert.strictEqual(getStatus(), 200);
    assert.strictEqual(getData().success, true);
    assert.strictEqual(getData().count, 2, 'Should return both Dr. Rahul and Dr. Amit');

    // First should be Dr. Rahul (most recent booking: 2026-10-01 vs 2026-09-28)
    assert.strictEqual(getData().providers[0].providerId.toString(), provider1Id.toString());
    assert.strictEqual(getData().providers[0].fullName, 'Dr. Rahul Sharma');
    assert.strictEqual(getData().providers[0].isAvailable, true);
    assert.strictEqual(getData().providers[0].isVerified, true);
    assert.strictEqual(getData().providers[0].rating, 5.0);
    assert.strictEqual(getData().providers[0].reviewCount, 1);

    // Second should be Dr. Amit (offline)
    assert.strictEqual(getData().providers[1].providerId.toString(), provider2Id.toString());
    assert.strictEqual(getData().providers[1].fullName, 'Dr. Amit Patel');
    assert.strictEqual(getData().providers[1].isAvailable, false);
    console.log('✓ Most-recent ordering and availability flags validated.\n');
  }

  // -------------------------------------------------------------
  // TEST 7: Category Filtering (Occupational Therapy has 0 past bookings)
  // -------------------------------------------------------------
  console.log('Test 7: Querying Previously Booked Providers for Occupational Therapy (None booked yet)...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: customerId.toString(), role: UserRole.CUSTOMER },
      query: { categoryId: otCatId.toString() },
    };
    await getPreviouslyBookedProviders(req, res, () => {});
    assert.strictEqual(getStatus(), 200);
    assert.strictEqual(getData().count, 0, 'Should return 0 providers for unbooked category');
    console.log('✓ Category isolation validated.\n');
  }

  // -------------------------------------------------------------
  // TEST 8: Customer isolation (Other customer has no bookings)
  // -------------------------------------------------------------
  console.log('Test 8: Other customer cannot see first customer\'s previously booked providers...');
  {
    const { res, getStatus, getData } = createMockRes();
    const req: any = {
      user: { id: otherCustomerId.toString(), role: UserRole.CUSTOMER },
      query: { categoryId: physioCatId.toString() },
    };
    await getPreviouslyBookedProviders(req, res, () => {});
    assert.strictEqual(getStatus(), 200);
    assert.strictEqual(getData().count, 0, 'Must not leak other customers\' providers');
    console.log('✓ Multi-tenant customer security validated.\n');
  }

  console.log('🎉 ALL TESTS PASSED SUCCESSFULLY! 🎉\n');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
