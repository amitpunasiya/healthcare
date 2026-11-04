import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import User from '../models/User';
import Booking from '../models/Booking';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import ProviderProfile from '../models/ProviderProfile';
import LabProfile from '../models/LabProfile';
import { BookingStatus, UserRole, VerificationStatus, ServiceMode, EngagementType } from '../constants/enums';
import { createOnlineBooking, acceptBooking } from '../controllers/bookingController';

let passed = 0;
let failed = 0;

const assert = (condition: boolean, msg: string) => {
  if (condition) {
    console.log(`  ✓ PASSED: ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAILED: ${msg}`);
    failed++;
  }
};

const runE2E = async () => {
  console.log('\n===============================================================');
  console.log(' RUNNING END-TO-END GENDER MATCHING DATABASE VERIFICATION     ');
  console.log('===============================================================\n');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/healthcare';
  await mongoose.connect(mongoUri);

  const createdIds: { userIds: any[]; bookingIds: any[]; profileIds: any[] } = {
    userIds: [],
    bookingIds: [],
    profileIds: [],
  };

  try {
    const timestamp = Date.now();

    // 1. Find or verify Physiotherapy and Lab Test categories
    const physioCat = await ServiceCategory.findOne({ slug: { $regex: /physio/i }, isActive: true }) || await ServiceCategory.findOne({ slug: { $regex: /physio/i } });
    const labCat = await ServiceCategory.findOne({ slug: { $regex: /lab/i }, isActive: true }) || await ServiceCategory.findOne({ slug: { $regex: /lab/i } });

    if (!physioCat) throw new Error('Physiotherapy category not found in DB');
    if (!labCat) throw new Error('Lab Test category not found in DB');

    let physioSrv = await Service.findOne({ categoryId: physioCat._id, isActive: true });
    if (!physioSrv) {
      physioSrv = await Service.create({
        name: 'Physiotherapy Consultation & Therapy',
        categoryId: physioCat._id,
        basePrice: 500,
        durationMinutes: 60,
        isActive: true,
      });
      createdIds.bookingIds.push(physioSrv._id); // track for cleanup
    }

    let labSrv = await Service.findOne({ categoryId: labCat._id, isActive: true });
    if (!labSrv) {
      labSrv = await Service.create({
        name: 'Complete Blood Count (CBC) Lab Test',
        categoryId: labCat._id,
        basePrice: 350,
        durationMinutes: 30,
        isActive: true,
      });
      createdIds.bookingIds.push(labSrv._id); // track for cleanup
    }

    // 2. Create Test Customer
    const customer = await User.create({
      fullName: 'E2E Gender Test Patient',
      email: `gender.patient.${timestamp}@carepulse.test`,
      phone: '9876543210',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    createdIds.userIds.push(customer._id);

    // 3. Create Male Provider with MALE profile
    const maleUser = await User.create({
      fullName: 'Dr. Male Specialist',
      email: `male.spec.${timestamp}@carepulse.test`,
      phone: '9876543211',
      password: 'HashedPassword123!',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    createdIds.userIds.push(maleUser._id);

    const maleProfile = await ProviderProfile.create({
      userId: maleUser._id,
      fullName: 'Dr. Male Specialist',
      category: physioCat._id,
      qualification: 'BPT Specialist',
      experienceYears: 5,
      gender: 'MALE',
      isAvailable: true,
      chargesPerSession: 500,
      homeVisitAvailable: true,
    });
    createdIds.profileIds.push(maleProfile._id);

    // 4. Create Female Provider with FEMALE profile
    const femaleUser = await User.create({
      fullName: 'Dr. Female Specialist',
      email: `female.spec.${timestamp}@carepulse.test`,
      phone: '9876543212',
      password: 'HashedPassword123!',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    createdIds.userIds.push(femaleUser._id);

    const femaleProfile = await ProviderProfile.create({
      userId: femaleUser._id,
      fullName: 'Dr. Female Specialist',
      category: physioCat._id,
      qualification: 'BPT Specialist',
      experienceYears: 4,
      gender: 'FEMALE',
      isAvailable: true,
      chargesPerSession: 500,
      homeVisitAvailable: true,
    });
    createdIds.profileIds.push(femaleProfile._id);

    // 5. Test 1: Booking with Female Patient & Female Provider preference saved in DB
    console.log('\n--- Step 1: Create Restricted Booking with Female Patient & Female Provider ---');
    let capturedResponse: any = null;
    const req1: any = {
      user: { id: customer._id },
      body: {
        serviceId: physioSrv._id.toString(),
        serviceCategoryId: physioCat._id.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: '2026-10-15',
        timeSlot: { startTime: '10:00', endTime: '11:00' },
        serviceAddress: {
          addressLine1: '123 MG Road',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          latitude: 22.7196,
          longitude: 75.8577,
        },
        patientType: 'FEMALE',
        preferredProviderGender: 'FEMALE',
      },
    };
    const res1: any = {
      status: (code: number) => ({
        json: (data: any) => {
          capturedResponse = { code, ...data };
          return capturedResponse;
        },
      }),
      json: (data: any) => {
        capturedResponse = { code: 200, ...data };
        return capturedResponse;
      },
    };

    await createOnlineBooking(req1, res1, ((err: any) => {
      console.error('Error in next() creating booking 1:', err);
    }) as any);

    console.log('createOnlineBooking response:', capturedResponse);

    assert(capturedResponse?.success === true, 'Online booking created successfully');
    const b1 = await Booking.findById(capturedResponse?.booking?._id);
    if (b1) createdIds.bookingIds.push(b1._id);

    assert(b1?.patientType === 'FEMALE', 'patientType is saved as FEMALE in database');
    assert(b1?.preferredProviderGender === 'FEMALE', 'preferredProviderGender is saved as FEMALE in database');

    // 6. Test 2: Incompatible Provider (Male) tries to accept Female booking -> Must be Rejected (403)
    console.log('\n--- Step 2: Incompatible Male Provider tries to accept Female booking ---');
    let acceptMaleResponse: any = null;
    let acceptMaleCode = 200;
    const reqAcceptMale: any = {
      user: { id: maleUser._id, role: UserRole.PROVIDER },
      params: { id: b1!._id.toString() },
    };
    const resAcceptMale: any = {
      status: (code: number) => {
        acceptMaleCode = code;
        return {
          json: (data: any) => {
            acceptMaleResponse = data;
          },
        };
      },
      json: (data: any) => {
        acceptMaleResponse = data;
      },
    };

    await acceptBooking(reqAcceptMale, resAcceptMale, ((err: any) => {}) as any);

    assert(
      acceptMaleCode === 403 && acceptMaleResponse?.success === false,
      `Male provider cannot accept Female-preferred booking (Status: ${acceptMaleCode}, Msg: ${acceptMaleResponse?.message})`
    );

    // 7. Test 3: Compatible Provider (Female) accepts Female booking -> Must Succeed
    console.log('\n--- Step 3: Compatible Female Provider accepts Female booking ---');
    let acceptFemaleResponse: any = null;
    let acceptFemaleCode = 200;
    const reqAcceptFemale: any = {
      user: { id: femaleUser._id, role: UserRole.PROVIDER },
      params: { id: b1!._id.toString() },
    };
    const resAcceptFemale: any = {
      status: (code: number) => {
        acceptFemaleCode = code;
        return {
          json: (data: any) => {
            acceptFemaleResponse = data;
          },
        };
      },
      json: (data: any) => {
        acceptFemaleResponse = data;
      },
    };

    await acceptBooking(reqAcceptFemale, resAcceptFemale, ((err: any) => {}) as any);

    assert(
      acceptFemaleResponse?.success === true,
      `Female provider accepts matching booking successfully (Status: ${acceptFemaleResponse?.booking?.status})`
    );

    // 8. Test 4: Lab Test Booking - Exempt from gender restrictions
    console.log('\n--- Step 4: Lab Test Booking Exemption Verification ---');
    const labCustomer = await User.create({
      fullName: 'Male Lab Test Patient',
      email: `lab.patient.${timestamp}@carepulse.test`,
      phone: '9876543214',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    createdIds.userIds.push(labCustomer._id);

    const labUser = await User.create({
      fullName: 'City Diagnostic Center',
      email: `lab.${timestamp}@carepulse.test`,
      phone: '9876543213',
      password: 'HashedPassword123!',
      role: UserRole.LAB,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    createdIds.userIds.push(labUser._id);

    const labProfile = await LabProfile.create({
      userId: labUser._id,
      labName: 'City Diagnostic Center',
      contactPerson: 'Lab Incharge',
      phone: '9876543213',
      email: `lab.${timestamp}@carepulse.test`,
      addressLine1: '456 Palasia',
      city: 'Indore',
      state: 'Madhya Pradesh',
      pincode: '452001',
      latitude: 22.7196,
      longitude: 75.8577,
      homeSampleCollectionAvailable: true,
    });
    createdIds.profileIds.push(labProfile._id);

    let labCapturedResponse: any = null;
    const reqLab: any = {
      user: { id: labCustomer._id },
      body: {
        serviceId: labSrv._id.toString(),
        serviceCategoryId: labCat._id.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: '2026-10-16',
        timeSlot: { startTime: '08:00', endTime: '09:00' },
        serviceAddress: {
          addressLine1: '456 Palasia',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          latitude: 22.7196,
          longitude: 75.8577,
        },
        patientType: 'MALE',
        labId: labUser._id.toString(),
      },
    };
    const resLab: any = {
      status: (code: number) => ({
        json: (data: any) => {
          labCapturedResponse = { code, ...data };
        },
      }),
      json: (data: any) => {
        labCapturedResponse = { code: 200, ...data };
      },
    };

    await createOnlineBooking(reqLab, resLab, ((err: any) => {
      console.error('Lab test booking err in next():', err);
    }) as any);

    console.log('labCapturedResponse:', labCapturedResponse);

    assert(
      labCapturedResponse?.success === true,
      'Lab test allows male patient booking with verified lab without gender restriction'
    );
    const labBooking = await Booking.findById(labCapturedResponse?.booking?._id);
    if (labBooking) createdIds.bookingIds.push(labBooking._id);
    assert(
      labBooking?.preferredProviderGender === 'NO_PREFERENCE',
      'Lab test booking preferredProviderGender defaults safely to NO_PREFERENCE'
    );

    // 9. Test 5: Backward compatibility - Booking without gender fields remains functional
    console.log('\n--- Step 5: Legacy Booking Compatibility ---');
    const legacyBooking = await Booking.create({
      bookingNumber: `LEGACY-${timestamp}`,
      createdById: customer._id,
      bookingSource: 'ONLINE',
      customerId: customer._id,
      customerDetails: { name: 'Legacy Customer', phone: '9876543210' },
      serviceId: physioSrv._id,
      serviceCategoryId: physioCat._id,
      serviceMode: 'HOME_VISIT',
      engagementType: 'ONE_TIME',
      bookingDate: '2026-10-14',
      timeSlot: { startTime: '11:00', endTime: '12:00' },
      serviceAddress: { addressLine1: 'Old Street', city: 'Indore', state: 'MP', pincode: '452001' },
      status: BookingStatus.COMPLETED,
      pricing: { baseFee: 450, totalAmount: 450 },
      // Note: patientType and preferredProviderGender intentionally left undefined
    });
    createdIds.bookingIds.push(legacyBooking._id);

    const reloadedLegacy = await Booking.findById(legacyBooking._id);
    assert(
      reloadedLegacy !== null && reloadedLegacy.status === BookingStatus.COMPLETED,
      'Legacy booking without gender fields retrieves and functions with zero crash'
    );
    assert(
      reloadedLegacy?.patientType === undefined && reloadedLegacy?.preferredProviderGender === undefined,
      'Legacy booking fields remain cleanly undefined without schema validation error'
    );
  } catch (err) {
    console.error('E2E Test Execution Error:', err);
    failed++;
  } finally {
    // Cleanup created test records
    console.log('\n--- Cleaning up temporary test records ---');
    if (createdIds.bookingIds.length > 0) {
      await Booking.deleteMany({ _id: { $in: createdIds.bookingIds } });
    }
    if (createdIds.profileIds.length > 0) {
      await ProviderProfile.deleteMany({ _id: { $in: createdIds.profileIds } });
    }
    if (createdIds.userIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdIds.userIds } });
    }
    await mongoose.disconnect();
    console.log(`Cleanup complete. Database disconnected.`);
  }

  console.log('\n===============================================================');
  console.log(` E2E DATABASE VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  if (failed > 0) process.exit(1);
  else process.exit(0);
};

runE2E();
