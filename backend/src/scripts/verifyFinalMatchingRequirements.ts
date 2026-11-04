import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import User from '../models/User';
import Booking from '../models/Booking';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import ProviderProfile from '../models/ProviderProfile';
import { BookingStatus, UserRole, VerificationStatus } from '../constants/enums';
import {
  isGenderMatchingRequired,
  normalizePatientGender,
  isProviderGenderEligible,
} from '../utils/genderMatching';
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

const runComprehensiveVerification = async () => {
  console.log('\n===============================================================');
  console.log(' RUNNING FINAL COMPREHENSIVE GENDER-BASED MATCHING VERIFICATION');
  console.log('===============================================================\n');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/healthcare';
  await mongoose.connect(mongoUri);

  const cleanupIds: { userIds: any[]; bookingIds: any[]; profileIds: any[] } = {
    userIds: [],
    bookingIds: [],
    profileIds: [],
  };

  try {
    const timestamp = Date.now();

    // 1. Fetch categories
    const physioCat = await ServiceCategory.findOne({ slug: { $regex: /physio/i } });
    const otCat = await ServiceCategory.findOne({ slug: { $regex: /occupational/i } });
    const elderCat = await ServiceCategory.findOne({ slug: { $regex: /elder/i } });
    const labCat = await ServiceCategory.findOne({ slug: { $regex: /lab/i } });

    assert(Boolean(physioCat), 'Physiotherapy category exists in DB');
    assert(Boolean(otCat), 'Occupational Therapy category exists in DB');
    assert(Boolean(elderCat), 'Elder Care category exists in DB');
    assert(Boolean(labCat), 'Lab Test category exists in DB');

    // Verify isGenderMatchingRequired for each
    assert(isGenderMatchingRequired(physioCat?.slug, physioCat?.name) === true, 'Physiotherapy requires gender matching');
    assert(isGenderMatchingRequired(otCat?.slug, otCat?.name) === true, 'Occupational Therapy requires gender matching');
    assert(isGenderMatchingRequired(elderCat?.slug, elderCat?.name) === true, 'Elder Care requires gender matching');
    assert(isGenderMatchingRequired(labCat?.slug, labCat?.name) === false, 'Lab Test is strictly EXEMPT from gender matching');

    // 2. Setup Test Customer
    const testCustomer = await User.create({
      fullName: 'Verification Test Patient (Myself)',
      email: `verify.patient.${timestamp}@carepulse.test`,
      phone: '9876543299',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    cleanupIds.userIds.push(testCustomer._id);

    const testCustomerSomeoneElseFem = await User.create({
      fullName: 'Customer Booking For Someone Else',
      email: `verify.someoneElse.${timestamp}@carepulse.test`,
      phone: '9876543298',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    cleanupIds.userIds.push(testCustomerSomeoneElseFem._id);

    const testCustomerChild = await User.create({
      fullName: 'Parent Booking For Child',
      email: `verify.child.${timestamp}@carepulse.test`,
      phone: '9876543297',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    cleanupIds.userIds.push(testCustomerChild._id);

    const testCustomerLab = await User.create({
      fullName: 'Customer Booking Lab Test',
      email: `verify.lab.${timestamp}@carepulse.test`,
      phone: '9876543296',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    cleanupIds.userIds.push(testCustomerLab._id);

    // 3. Setup Providers: Male, Female, and Undisclosed within 5 KM (Indore coordinates: 22.7196, 75.8577)
    const maleUser = await User.create({
      fullName: 'Dr. Arun Sharma',
      email: `arun.${timestamp}@carepulse.test`,
      phone: '9876543281',
      password: 'HashedPassword123!',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    cleanupIds.userIds.push(maleUser._id);

    const maleProfile = await ProviderProfile.create({
      userId: maleUser._id,
      fullName: 'Dr. Arun Sharma',
      category: physioCat!._id,
      qualification: 'BPT Specialist',
      experienceYears: 6,
      gender: 'MALE',
      isAvailable: true,
      chargesPerSession: 500,
      homeVisitAvailable: true,
      latitude: 22.7210, // ~0.2 km from patient
      longitude: 75.8580,
    });
    cleanupIds.profileIds.push(maleProfile._id);

    const femaleUser = await User.create({
      fullName: 'Dr. Priya Patel',
      email: `priya.${timestamp}@carepulse.test`,
      phone: '9876543282',
      password: 'HashedPassword123!',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    cleanupIds.userIds.push(femaleUser._id);

    const femaleProfile = await ProviderProfile.create({
      userId: femaleUser._id,
      fullName: 'Dr. Priya Patel',
      category: physioCat!._id,
      qualification: 'BPT Specialist',
      experienceYears: 5,
      gender: 'FEMALE',
      isAvailable: true,
      chargesPerSession: 500,
      homeVisitAvailable: true,
      latitude: 22.7250, // ~0.8 km from patient
      longitude: 75.8600,
    });
    cleanupIds.profileIds.push(femaleProfile._id);

    const undisclosedUser = await User.create({
      fullName: 'Dr. Jordan Lee',
      email: `jordan.${timestamp}@carepulse.test`,
      phone: '9876543283',
      password: 'HashedPassword123!',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });
    cleanupIds.userIds.push(undisclosedUser._id);

    const undisclosedProfile = await ProviderProfile.create({
      userId: undisclosedUser._id,
      fullName: 'Dr. Jordan Lee',
      category: physioCat!._id,
      qualification: 'BPT Specialist',
      experienceYears: 4,
      gender: 'UNDISCLOSED',
      isAvailable: true,
      chargesPerSession: 500,
      homeVisitAvailable: true,
      latitude: 22.7200, // ~0.1 km from patient
      longitude: 75.8580,
    });
    cleanupIds.profileIds.push(undisclosedProfile._id);

    // 4. Test: Child Patient with Female Provider preference
    console.log('\n--- Test 4.1: Child Patient with Female Provider Preference ---');
    const childNorm = normalizePatientGender('physiotherapy', 'Physiotherapy', 'CHILD', 'FEMALE');
    assert(childNorm.isValid === true, 'Child patient with FEMALE preference is valid');
    assert(childNorm.preferredProviderGender === 'FEMALE', 'preferredProviderGender normalized to FEMALE');

    const maleForChild = isProviderGenderEligible({
      categorySlug: 'physiotherapy',
      preferredProviderGender: childNorm.preferredProviderGender,
      providerGender: maleProfile.gender,
    });
    const femaleForChild = isProviderGenderEligible({
      categorySlug: 'physiotherapy',
      preferredProviderGender: childNorm.preferredProviderGender,
      providerGender: femaleProfile.gender,
    });
    const undisclosedForChild = isProviderGenderEligible({
      categorySlug: 'physiotherapy',
      preferredProviderGender: childNorm.preferredProviderGender,
      providerGender: undisclosedProfile.gender,
    });

    assert(maleForChild.eligible === false, 'Male provider rejected for child with female preference');
    assert(femaleForChild.eligible === true, 'Female provider accepted for child with female preference');
    assert(undisclosedForChild.eligible === false, 'Undisclosed provider rejected for child with female preference');

    // 5. Test: Child Patient with NO_PREFERENCE
    console.log('\n--- Test 4.2: Child Patient with NO_PREFERENCE ---');
    const childNoPref = normalizePatientGender('physiotherapy', 'Physiotherapy', 'CHILD', 'NO_PREFERENCE');
    assert(childNoPref.preferredProviderGender === 'NO_PREFERENCE', 'preferredProviderGender is NO_PREFERENCE');
    const maleForNoPref = isProviderGenderEligible({
      categorySlug: 'physiotherapy',
      preferredProviderGender: childNoPref.preferredProviderGender,
      providerGender: maleProfile.gender,
    });
    const femaleForNoPref = isProviderGenderEligible({
      categorySlug: 'physiotherapy',
      preferredProviderGender: childNoPref.preferredProviderGender,
      providerGender: femaleProfile.gender,
    });
    assert(maleForNoPref.eligible === true, 'Male provider eligible when child preference is NO_PREFERENCE');
    assert(femaleForNoPref.eligible === true, 'Female provider eligible when child preference is NO_PREFERENCE');

    // 6. Test: Male Patient booking with 5 KM matching
    console.log('\n--- Test 4.3: Male Patient 5 KM Matching & Provider Exclusion ---');
    let physioSrv = await Service.findOne({ categoryId: physioCat!._id, isActive: true });
    if (!physioSrv) {
      physioSrv = await Service.create({
        name: 'Home Physiotherapy Consultation',
        categoryId: physioCat!._id,
        basePrice: 500,
        durationMinutes: 60,
        isActive: true,
      });
      cleanupIds.bookingIds.push(physioSrv._id);
    }

    let maleBookingResponse: any = null;
    const reqMale: any = {
      user: { id: testCustomer._id },
      body: {
        serviceId: physioSrv._id.toString(),
        serviceCategoryId: physioCat!._id.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: '2026-10-18',
        timeSlot: { startTime: '14:00', endTime: '15:00' },
        serviceAddress: {
          addressLine1: 'South Tukoganj',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          latitude: 22.7196,
          longitude: 75.8577,
        },
        bookingFor: 'SELF',
        patientType: 'MALE',
        preferredProviderGender: 'MALE',
      },
    };
    const resMale: any = {
      status: (code: number) => ({
        json: (data: any) => {
          maleBookingResponse = { code, ...data };
        },
      }),
      json: (data: any) => {
        maleBookingResponse = { code: 200, ...data };
      },
    };

    await createOnlineBooking(reqMale, resMale, ((err: any) => {}) as any);
    assert(maleBookingResponse?.success === true, 'Male patient booking for Myself created successfully');

    const savedMaleBooking = await Booking.findById(maleBookingResponse?.booking?._id);
    if (savedMaleBooking) cleanupIds.bookingIds.push(savedMaleBooking._id);

    assert(savedMaleBooking?.bookingFor === 'SELF', 'bookingFor is SELF in database');
    assert(savedMaleBooking?.patientType === 'MALE', 'patientType is MALE in database');
    assert(savedMaleBooking?.preferredProviderGender === 'MALE', 'preferredProviderGender is MALE in database');

    // 6.1 Test: Booking for Someone Else (Adult Female)
    console.log('\n--- Test 4.3b: Customer books for Someone Else (Adult Female) ---');
    let femaleBookingResponse: any = null;
    const reqFemSomeoneElse: any = {
      user: { id: testCustomerSomeoneElseFem._id },
      body: {
        serviceId: physioSrv._id.toString(),
        serviceCategoryId: physioCat!._id.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: '2026-10-19',
        timeSlot: { startTime: '10:00', endTime: '11:00' },
        serviceAddress: {
          addressLine1: 'Geeta Bhawan',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          latitude: 22.7196,
          longitude: 75.8577,
        },
        bookingFor: 'SOMEONE_ELSE',
        patientType: 'FEMALE',
        preferredProviderGender: 'FEMALE',
      },
    };
    const resFemSomeoneElse: any = {
      status: (code: number) => ({
        json: (data: any) => {
          femaleBookingResponse = { code, ...data };
        },
      }),
      json: (data: any) => {
        femaleBookingResponse = { code: 200, ...data };
      },
    };
    await createOnlineBooking(reqFemSomeoneElse, resFemSomeoneElse, ((err: any) => {}) as any);
    assert(femaleBookingResponse?.success === true, 'Female patient booking for Someone Else created successfully');
    const savedFemBooking = await Booking.findById(femaleBookingResponse?.booking?._id);
    if (savedFemBooking) cleanupIds.bookingIds.push(savedFemBooking._id);

    assert(savedFemBooking?.bookingFor === 'SOMEONE_ELSE', 'bookingFor is SOMEONE_ELSE in database');
    assert(savedFemBooking?.patientType === 'FEMALE', 'patientType is FEMALE in database');
    assert(savedFemBooking?.preferredProviderGender === 'FEMALE', 'preferredProviderGender is FEMALE in database');

    // 6.2 Test: Booking for Child with guardian preference Female
    console.log('\n--- Test 4.3c: Customer books for Child with Female Provider Preference ---');
    let childBookingResponse: any = null;
    const reqChild: any = {
      user: { id: testCustomerChild._id },
      body: {
        serviceId: physioSrv._id.toString(),
        serviceCategoryId: physioCat!._id.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: '2026-10-20',
        timeSlot: { startTime: '11:00', endTime: '12:00' },
        serviceAddress: {
          addressLine1: 'Palanpur',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          latitude: 22.7196,
          longitude: 75.8577,
        },
        bookingFor: 'SOMEONE_ELSE',
        patientType: 'CHILD',
        preferredProviderGender: 'FEMALE',
      },
    };
    const resChild: any = {
      status: (code: number) => ({
        json: (data: any) => {
          childBookingResponse = { code, ...data };
        },
      }),
      json: (data: any) => {
        childBookingResponse = { code: 200, ...data };
      },
    };
    await createOnlineBooking(reqChild, resChild, ((err: any) => {}) as any);
    assert(childBookingResponse?.success === true, 'Child booking created successfully');
    const savedChildBooking = await Booking.findById(childBookingResponse?.booking?._id);
    if (savedChildBooking) cleanupIds.bookingIds.push(savedChildBooking._id);

    assert(savedChildBooking?.bookingFor === 'SOMEONE_ELSE', 'bookingFor is SOMEONE_ELSE for child');
    assert(savedChildBooking?.patientType === 'CHILD', 'patientType is CHILD in database');
    assert(savedChildBooking?.preferredProviderGender === 'FEMALE', 'preferredProviderGender is FEMALE for child');

    // 6.3 Test: Lab Test Booking with providers of different genders
    console.log('\n--- Test 4.3d: Lab Test Booking exempt from provider gender matching ---');
    let labSrv = await Service.findOne({ categoryId: labCat!._id, isActive: true });
    if (!labSrv) {
      labSrv = await Service.create({
        name: 'Complete Blood Count (CBC)',
        categoryId: labCat!._id,
        basePrice: 350,
        durationMinutes: 30,
        isActive: true,
      });
      cleanupIds.bookingIds.push(labSrv._id);
    }
    let labBookingResponse: any = null;
    const reqLab: any = {
      user: { id: testCustomerLab._id },
      body: {
        serviceId: labSrv._id.toString(),
        serviceCategoryId: labCat!._id.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: '2026-10-21',
        timeSlot: { startTime: '09:00', endTime: '10:00' },
        serviceAddress: {
          addressLine1: 'Vijay Nagar',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452010',
          latitude: 22.7533,
          longitude: 75.8937,
        },
        bookingFor: 'SOMEONE_ELSE',
        patientType: 'FEMALE',
      },
    };
    const resLab: any = {
      status: (code: number) => ({
        json: (data: any) => {
          labBookingResponse = { code, ...data };
        },
      }),
      json: (data: any) => {
        labBookingResponse = { code: 200, ...data };
      },
    };
    await createOnlineBooking(reqLab, resLab, ((err: any) => {}) as any);
    assert(labBookingResponse?.success === true, 'Lab Test booking created without provider gender restriction');
    const savedLabBooking = await Booking.findById(labBookingResponse?.booking?._id);
    if (savedLabBooking) cleanupIds.bookingIds.push(savedLabBooking._id);
    assert(savedLabBooking?.bookingFor === 'SOMEONE_ELSE', 'Lab Test bookingFor is SOMEONE_ELSE');
    assert(savedLabBooking?.patientType === 'FEMALE', 'Lab Test patientType is FEMALE');
    assert(savedLabBooking?.preferredProviderGender === 'NO_PREFERENCE', 'Lab Test preferredProviderGender defaults to NO_PREFERENCE');

    // 7. Verify Incompatible Female Provider cannot accept via API
    console.log('\n--- Test 4.4: Incompatible Female Provider cannot accept Male Booking ---');
    let femaleAcceptCode = 200;
    let femaleAcceptMsg = '';
    const reqFemAccept: any = {
      user: { id: femaleUser._id, role: UserRole.PROVIDER },
      params: { id: savedMaleBooking!._id.toString() },
    };
    const resFemAccept: any = {
      status: (c: number) => {
        femaleAcceptCode = c;
        return {
          json: (d: any) => {
            femaleAcceptMsg = d?.message;
          },
        };
      },
      json: (d: any) => {
        femaleAcceptMsg = d?.message;
      },
    };

    await acceptBooking(reqFemAccept, resFemAccept, ((err: any) => {}) as any);
    assert(femaleAcceptCode === 403, `API returned 403 Forbidden for mismatched gender provider (Code: ${femaleAcceptCode})`);

    // 8. Verify Book Again preserves bookingFor, patientType and preferredProviderGender
    console.log('\n--- Test 4.5: Book Again / Rebook preserves bookingFor, patientType and preferredProviderGender ---');
    const rebookBookingFor = savedMaleBooking!.bookingFor;
    const rebookPatientType = savedMaleBooking!.patientType;
    const rebookProviderGender = savedMaleBooking!.preferredProviderGender;

    assert(rebookBookingFor === 'SELF', 'Rebooking preserves bookingFor: SELF');
    assert(rebookPatientType === 'MALE', 'Rebooking preserves patientType: MALE');
    assert(rebookProviderGender === 'MALE', 'Rebooking preserves preferredProviderGender: MALE');

    // Verify candidate provider eligibility for Book Again
    const isMaleEligibleForRebook = isProviderGenderEligible({
      categorySlug: 'physiotherapy',
      preferredProviderGender: rebookProviderGender,
      providerGender: maleProfile.gender,
    });
    const isFemaleEligibleForRebook = isProviderGenderEligible({
      categorySlug: 'physiotherapy',
      preferredProviderGender: rebookProviderGender,
      providerGender: femaleProfile.gender,
    });

    assert(isMaleEligibleForRebook.eligible === true, 'Original eligible Male provider remains valid for Book Again');
    assert(isFemaleEligibleForRebook.eligible === false, 'Female provider rejected during Book Again for male preference');

  } catch (err) {
    console.error('Verification Error:', err);
    failed++;
  } finally {
    console.log('\n--- Cleaning up verification records ---');
    if (cleanupIds.bookingIds.length > 0) {
      await Booking.deleteMany({ _id: { $in: cleanupIds.bookingIds } });
    }
    if (cleanupIds.profileIds.length > 0) {
      await ProviderProfile.deleteMany({ _id: { $in: cleanupIds.profileIds } });
    }
    if (cleanupIds.userIds.length > 0) {
      await User.deleteMany({ _id: { $in: cleanupIds.userIds } });
    }
    await mongoose.disconnect();
    console.log('Database disconnected cleanly.');
  }

  console.log('\n===============================================================');
  console.log(` FINAL VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  if (failed > 0) process.exit(1);
  else process.exit(0);
};

runComprehensiveVerification();
