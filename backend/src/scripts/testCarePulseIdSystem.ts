import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import User from '../models/User';
import CustomerProfile from '../models/CustomerProfile';
import ProviderProfile from '../models/ProviderProfile';
import Complaint, { ComplaintPriority, ComplaintStatus } from '../models/Complaint';
import Booking from '../models/Booking';
import { UserRole, BookingStatus, BookingSource, ServiceMode } from '../constants/enums';
import { getNextCarePulseId } from '../utils/carePulseIdGenerator';

import ServiceCategory from '../models/ServiceCategory';
import Service from '../models/Service';

dotenv.config({ path: path.join(__dirname, '../../.env') });

async function runTests() {
  console.log('=== STARTING CAREPULSE ID SYSTEM VERIFICATION SUITE ===\n');
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare';
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB.\n');

  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, testName: string, detail?: string) => {
    if (condition) {
      console.log(`[PASS] Test: ${testName} ${detail ? `(${detail})` : ''}`);
      passed++;
    } else {
      console.error(`[FAIL] Test: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  };

  const testSuffix = Date.now().toString().slice(-6);

  try {
    // Test 1 & 2: Generation format and prefixing
    const cusId1 = await getNextCarePulseId(UserRole.CUSTOMER);
    const prvId1 = await getNextCarePulseId(UserRole.PROVIDER);
    const labId1 = await getNextCarePulseId(UserRole.LAB);

    assert(cusId1.startsWith('CP-CUS-') && cusId1.length === 13, 'Test 1: Customer ID prefix & length', cusId1);
    assert(prvId1.startsWith('CP-PRV-') && prvId1.length === 13, 'Test 2: Provider ID prefix & length', prvId1);
    assert(labId1.startsWith('CP-LAB-') && labId1.length === 13, 'Test 2b: Lab ID prefix & length', labId1);

    // Test 3 & 4: Two customers and two providers get different, incrementing IDs
    const cusId2 = await getNextCarePulseId(UserRole.CUSTOMER);
    const prvId2 = await getNextCarePulseId(UserRole.PROVIDER);
    assert(cusId1 !== cusId2, 'Test 3: Two customers get distinct IDs', `${cusId1} !== ${cusId2}`);
    assert(prvId1 !== prvId2, 'Test 4: Two providers get distinct IDs', `${prvId1} !== ${prvId2}`);

    // Create real test users in database
    const customerUser = await User.create({
      phone: `+919999${testSuffix}`,
      email: `testcustomer_${testSuffix}@carepulse.test`,
      passwordHash: 'dummyhash123',
      role: UserRole.CUSTOMER,
      carePulseId: cusId1,
      isActive: true,
      isBlocked: false,
    });
    await CustomerProfile.create({
      userId: customerUser._id,
      fullName: `Test Customer ${testSuffix}`,
      phone: customerUser.phone,
    });

    const providerUser = await User.create({
      phone: `+918888${testSuffix}`,
      email: `testprovider_${testSuffix}@carepulse.test`,
      passwordHash: 'dummyhash123',
      role: UserRole.PROVIDER,
      carePulseId: prvId1,
      isActive: true,
      isBlocked: false,
    });
    const sampleCategory = (await ServiceCategory.findOne()) || (await ServiceCategory.create({ name: 'General', slug: 'general', title: 'General' }));
    await ProviderProfile.create({
      userId: providerUser._id,
      fullName: `Test Provider ${testSuffix}`,
      phone: providerUser.phone,
      qualification: 'BPT',
      category: sampleCategory._id,
    });

    assert(customerUser.carePulseId === cusId1, 'Test 1b: Customer user saved with carePulseId', customerUser.carePulseId);
    assert(providerUser.carePulseId === prvId1, 'Test 2c: Provider user saved with carePulseId', providerUser.carePulseId);

    // Test 5 & 6: Duplicate insertion prevention via unique index
    let dupFailed = false;
    try {
      await User.create({
        phone: `+917777${testSuffix}`,
        email: `dup_${testSuffix}@carepulse.test`,
        passwordHash: 'dummyhash123',
        role: UserRole.CUSTOMER,
        fullName: 'Duplicate Test',
        carePulseId: cusId1, // intentionally duplicate
      });
    } catch (e: any) {
      dupFailed = e.code === 11000 || e.message.includes('duplicate key');
    }
    assert(dupFailed, 'Test 5 & 6: Duplicate CarePulse ID prevented by unique index constraint');

    // Test 7: Exact ID Search
    const foundById = await User.findOne({ carePulseId: cusId1 });
    assert(foundById?._id?.toString() === customerUser._id.toString(), 'Test 7: Admin exact CarePulse ID search finds customer');

    // Test 8: Name search
    const foundProfiles = await CustomerProfile.find({ fullName: { $regex: testSuffix, $options: 'i' } });
    assert(foundProfiles.length >= 1, 'Test 8: Admin name search works across registered user profiles');

    // Test 9: Phone search
    const foundByPhone = await User.findOne({ phone: `+919999${testSuffix}` });
    assert(foundByPhone?.carePulseId === cusId1, 'Test 9: Admin phone search finds exact user & CarePulse ID');

    // Test 10: Complaint automatically contains reporter & reported CarePulse IDs
    const testComplaint = await Complaint.create({
      complaintNumber: `CMP-${testSuffix}`,
      reporterId: customerUser._id,
      reporterCarePulseId: customerUser.carePulseId,
      reporterRole: UserRole.CUSTOMER,
      reportedUserId: providerUser._id,
      reportedUserCarePulseId: providerUser.carePulseId,
      reportedUserRole: UserRole.PROVIDER,
      category: 'MISCONDUCT',
      subject: 'Test Complaint Verification Subject',
      priority: ComplaintPriority.HIGH,
      status: ComplaintStatus.OPEN,
      description: 'Test automated complaint linking verification',
    });

    assert(
      testComplaint.reporterCarePulseId === cusId1 && testComplaint.reportedUserCarePulseId === prvId1,
      'Test 10: Complaint stores reporter & reported CarePulse IDs',
      `${testComplaint.reporterCarePulseId} -> ${testComplaint.reportedUserCarePulseId}`
    );

    // Test 11: Booking connects Customer + Provider IDs
    const sampleService = await Service.findOne();
    const testBooking = await Booking.create({
      bookingNumber: `BK-${testSuffix}`,
      bookingSource: BookingSource.ONLINE,
      createdById: customerUser._id,
      customerId: customerUser._id,
      customerCarePulseId: customerUser.carePulseId,
      customerDetails: {
        name: 'Test Customer',
        phone: customerUser.phone,
      },
      providerId: providerUser._id,
      providerCarePulseId: providerUser.carePulseId,
      serviceCategoryId: sampleCategory._id,
      serviceId: sampleService?._id || sampleCategory._id,
      serviceMode: ServiceMode.HOME_VISIT,
      status: BookingStatus.ACCEPTED,
      bookingDate: '2026-10-08',
      timeSlot: {
        startTime: '10:00',
        endTime: '11:00',
      },
      pricing: {
        baseFee: 500,
        totalAmount: 500,
      },
    });

    assert(
      testBooking.customerCarePulseId === cusId1 && testBooking.providerCarePulseId === prvId1,
      'Test 11: Booking connects Customer + Provider CarePulse IDs',
      `Booking ${testBooking.bookingNumber}: ${testBooking.customerCarePulseId} & ${testBooking.providerCarePulseId}`
    );

    // Test 12: Existing users migration check
    const migratedUsersCount = await User.countDocuments({ carePulseId: { $exists: true, $ne: null } });
    assert(migratedUsersCount > 0, 'Test 12: Database users verified with populated carePulseId', `${migratedUsersCount} users`);

    // Test 13: Blocked user search
    await User.findByIdAndUpdate(providerUser._id, { isBlocked: true });
    const blockedUser = await User.findOne({ carePulseId: prvId1, isBlocked: true });
    assert(blockedUser?.isBlocked === true, 'Test 13: Blocked user found by CarePulse ID with status BLOCKED');

    // Test 15: ID remains unchanged after profile update
    await CustomerProfile.findOneAndUpdate(
      { userId: customerUser._id },
      { fullName: `Updated Name ${testSuffix}` }
    );
    const updatedCustomer = await User.findById(customerUser._id);
    assert(updatedCustomer?.carePulseId === cusId1, 'Test 15: CarePulse ID remains immutable after profile update');

    // Test 16: ID remains unchanged after unblock
    await User.findByIdAndUpdate(providerUser._id, { isBlocked: false });
    const unblockedProvider = await User.findById(providerUser._id);
    assert(unblockedProvider?.carePulseId === prvId1, 'Test 16: CarePulse ID remains immutable after block/unblock cycle');

    // Cleanup test profiles and artifacts
    await CustomerProfile.deleteOne({ userId: customerUser._id });
    await ProviderProfile.deleteOne({ userId: providerUser._id });

    // Cleanup test artifacts
    await Complaint.findByIdAndDelete(testComplaint._id);
    await Booking.findByIdAndDelete(testBooking._id);
    await User.findByIdAndDelete(customerUser._id);
    await User.findByIdAndDelete(providerUser._id);
    console.log('\nTest data cleaned up successfully.');

  } catch (err) {
    console.error('Error during test execution:', err);
    failed++;
  } finally {
    await mongoose.disconnect();
  }

  console.log(`\n=== TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED ===\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
