import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import User from '../models/User';
import Booking from '../models/Booking';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import ProviderProfile from '../models/ProviderProfile';
import Notification from '../models/Notification';
import { BookingStatus, UserRole, VerificationStatus, ServiceMode, EngagementType } from '../constants/enums';
import {
  createOnlineBooking,
  getCustomerActiveBooking,
  getLiveBookingStatus,
  acceptBooking,
  cancelBooking,
  getProviderBookings,
  startBooking,
} from '../controllers/bookingController';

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

const runSuite = async () => {
  console.log('\n===============================================================');
  console.log(' RUNNING CAREPULSE CUSTOMER BOOKING FLOW TEST SUITE            ');
  console.log('===============================================================\n');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/healthcare';
  await mongoose.connect(mongoUri);

  try {
    // Setup test customer and providers
    const testEmailCust = `test.flow.cust.${Date.now()}@carepulse.test`;
    const testEmailProv1 = `test.flow.prov1.${Date.now()}@carepulse.test`;
    const testEmailProv2 = `test.flow.prov2.${Date.now()}@carepulse.test`;

    const custUser = await User.create({
      fullName: 'Test Booking Customer',
      email: testEmailCust,
      phone: '9876543210',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });

    const provUser1 = await User.create({
      fullName: 'Dr. Arjun Mehta (PT)',
      email: testEmailProv1,
      phone: '9876543211',
      password: 'HashedPassword123!',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });

    const provUser2 = await User.create({
      fullName: 'Dr. Priya Sharma (PT)',
      email: testEmailProv2,
      phone: '9876543212',
      password: 'HashedPassword123!',
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });

    // Find or create a Physiotherapy Category and Service
    let cat = await ServiceCategory.findOne({ slug: 'physiotherapy' });
    if (!cat) {
      cat = await ServiceCategory.create({
        name: 'Physiotherapy',
        slug: 'physiotherapy',
        description: 'Physical rehabilitation and mobility care',
        isActive: true,
      });
    }

    let service = await Service.findOne({ categoryId: cat._id });
    if (!service) {
      service = await Service.create({
        name: 'Home Physiotherapy Session',
        description: 'Comprehensive physical therapy session at home',
        categoryId: cat._id,
        basePrice: 450,
        durationMinutes: 60,
        serviceModesSupported: [ServiceMode.HOME_VISIT],
        engagementTypesSupported: [EngagementType.ONE_TIME],
        isActive: true,
      });
    } else {
      service.isActive = true;
      await service.save();
    }

    // Provider profiles: Both active and available in 5km radius
    await ProviderProfile.create({
      userId: provUser1._id,
      fullName: 'Dr. Arjun Mehta (PT)',
      qualification: 'BPT, MPT Ortho',
      category: cat._id,
      servicesOffered: [service._id],
      isAvailable: true,
      homeVisitAvailable: true,
      city: 'Indore',
      pincode: '452001',
      latitude: 22.7196,
      longitude: 75.8577,
    });

    await ProviderProfile.create({
      userId: provUser2._id,
      fullName: 'Dr. Priya Sharma (PT)',
      qualification: 'BPT Neuro',
      category: cat._id,
      servicesOffered: [service._id],
      isAvailable: true,
      homeVisitAvailable: true,
      city: 'Indore',
      pincode: '452001',
      latitude: 22.7200,
      longitude: 75.8580,
    });

    // TEST 1: Request Creation -> exactly ONE time, status is SEARCHING, providerId is null
    console.log('Test 1: Customer creates home visit request');
    const mockReq1: any = {
      user: { id: custUser._id.toString(), role: UserRole.CUSTOMER },
      body: {
        serviceId: service._id.toString(),
        serviceCategoryId: cat._id.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: new Date().toISOString().slice(0, 10),
        timeSlot: { startTime: '10:00', endTime: '11:00' },
        serviceAddress: {
          addressLine1: '132A, Sukhliya',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452010',
          latitude: 22.7210,
          longitude: 75.8590,
        },
      },
    };

    let resCode1 = 200;
    let resData1: any = null;
    const mockRes1: any = {
      status: (code: number) => {
        resCode1 = code;
        return mockRes1;
      },
      json: (data: any) => {
        resData1 = data;
        return mockRes1;
      },
    };

    await createOnlineBooking(mockReq1, mockRes1, (err) => { if (err) console.error(err); });

    if (resCode1 !== 201) {
      console.log('Error from createOnlineBooking:', resData1);
    }

    assert(resCode1 === 201, `Booking created with HTTP 201 (got ${resCode1})`);
    assert(resData1?.success === true, 'Response returns success: true');
    const createdBookingId = resData1?.booking?._id;
    assert(Boolean(createdBookingId), 'Returns created booking ID');

    const freshBooking1 = await Booking.findById(createdBookingId);
    assert(freshBooking1?.status === BookingStatus.SEARCHING, `Status is SEARCHING (got ${freshBooking1?.status})`);
    assert(freshBooking1?.providerId === undefined || freshBooking1?.providerId === null, 'providerId is null / unassigned initially');
    assert((freshBooking1?.nearbyProviderCount || 0) >= 2, `Nearby providers counted correctly within 5 KM (got ${freshBooking1?.nearbyProviderCount})`);

    // TEST 2: Duplicate Request Prevention
    console.log('\nTest 2: Duplicate request prevention while active request exists');
    let resCode2 = 200;
    let resData2: any = null;
    const mockRes2: any = {
      status: (code: number) => {
        resCode2 = code;
        return mockRes2;
      },
      json: (data: any) => {
        resData2 = data;
        return mockRes2;
      },
    };

    await createOnlineBooking(mockReq1, mockRes2, (err) => { if (err) console.error(err); });
    assert(resCode2 === 409, `Duplicate creation blocked with HTTP 409 Conflict (got ${resCode2})`);
    assert(resData2?.alreadyActive === true, 'Returns alreadyActive: true');
    assert(resData2?.activeBookingId?.toString() === createdBookingId?.toString(), 'Returns existing active booking ID');

    // TEST 3: GET /bookings/active returns customer active request
    console.log('\nTest 3: Query active booking via GET /bookings/active');
    const mockReqActive: any = {
      user: { id: custUser._id.toString(), role: UserRole.CUSTOMER },
    };
    let resDataActive: any = null;
    const mockResActive: any = {
      json: (data: any) => {
        resDataActive = data;
        return mockResActive;
      },
    };

    await getCustomerActiveBooking(mockReqActive, mockResActive, (err) => { if (err) console.error(err); });
    assert(resDataActive?.success === true, 'Active query succeeds');
    assert(resDataActive?.hasActive === true, 'hasActive is true');
    assert(resDataActive?.booking?._id?.toString() === createdBookingId?.toString(), 'Active booking matches created request');
    assert(resDataActive?.booking?.serviceOtp === undefined, 'OTP is hidden in SEARCHING state for customer');

    // TEST 4: GET /bookings/:id/live-status
    console.log('\nTest 4: Query live status via GET /bookings/:id/live-status');
    const mockReqLive: any = {
      params: { id: createdBookingId.toString() },
      user: { id: custUser._id.toString(), role: UserRole.CUSTOMER },
    };
    let resDataLive: any = null;
    const mockResLive: any = {
      json: (data: any) => {
        resDataLive = data;
        return mockResLive;
      },
    };

    await getLiveBookingStatus(mockReqLive, mockResLive, (err) => { if (err) console.error(err); });
    assert(resDataLive?.success === true, 'Live status query succeeds');
    assert(resDataLive?.booking?.status === BookingStatus.SEARCHING, 'Live status returns SEARCHING');
    assert(resDataLive?.booking?.serviceOtp === undefined, 'Live status hides OTP while searching for provider');
    assert((resDataLive?.booking?.nearbyProviderCount || 0) >= 2, 'Live status includes nearby provider count');

    // TEST 5: Atomic Acceptance - First provider accepts
    console.log('\nTest 5: Atomic provider acceptance (First Provider Accepts)');
    const mockReqAccept1: any = {
      params: { id: createdBookingId.toString() },
      user: { id: provUser1._id.toString(), role: UserRole.PROVIDER },
    };
    let resCodeAcc1 = 200;
    let resDataAcc1: any = null;
    const mockResAcc1: any = {
      status: (code: number) => {
        resCodeAcc1 = code;
        return mockResAcc1;
      },
      json: (data: any) => {
        resDataAcc1 = data;
        return mockResAcc1;
      },
    };

    await acceptBooking(mockReqAccept1, mockResAcc1, (err) => { if (err) console.error(err); });
    assert(resCodeAcc1 === 200, `Provider 1 accepts successfully with HTTP 200 (got ${resCodeAcc1})`);
    assert(resDataAcc1?.success === true, 'Provider 1 accept response success: true');

    const acceptedBooking = await Booking.findById(createdBookingId);
    assert(acceptedBooking?.status === BookingStatus.ACCEPTED, `Booking status updated to ACCEPTED (got ${acceptedBooking?.status})`);
    assert(acceptedBooking?.providerId?.toString() === provUser1._id.toString(), 'Provider 1 atomically assigned');

    // TEST 6: Atomic Acceptance - Second provider tries to accept SAME booking
    console.log('\nTest 6: Second provider tries to accept already accepted request');
    const mockReqAccept2: any = {
      params: { id: createdBookingId.toString() },
      user: { id: provUser2._id.toString(), role: UserRole.PROVIDER },
    };
    let resCodeAcc2 = 200;
    let resDataAcc2: any = null;
    const mockResAcc2: any = {
      status: (code: number) => {
        resCodeAcc2 = code;
        return mockResAcc2;
      },
      json: (data: any) => {
        resDataAcc2 = data;
        return mockResAcc2;
      },
    };

    await acceptBooking(mockReqAccept2, mockResAcc2, (err) => { if (err) console.error(err); });
    assert(resCodeAcc2 === 409, `Second provider rejected with HTTP 409 Conflict (got ${resCodeAcc2})`);
    assert(resDataAcc2?.success === false, 'Second provider accept fails gracefully');

    // TEST 7: OTP now visible after acceptance
    console.log('\nTest 7: Verification OTP becomes available once ACCEPTED');
    let resDataLiveAccepted: any = null;
    const mockResLiveAccepted: any = {
      json: (data: any) => {
        resDataLiveAccepted = data;
        return mockResLiveAccepted;
      },
    };

    await getLiveBookingStatus(mockReqLive, mockResLiveAccepted, (err) => { if (err) console.error(err); });
    assert(resDataLiveAccepted?.booking?.status === BookingStatus.ACCEPTED, 'Status is ACCEPTED');
    assert(Boolean(resDataLiveAccepted?.booking?.serviceOtp), `Service OTP revealed now: ${resDataLiveAccepted?.booking?.serviceOtp}`);
    assert(Boolean(resDataLiveAccepted?.booking?.assignedProvider), 'Assigned provider details populated');

    const custUser2 = await User.create({
      fullName: 'Test Cancel Customer',
      email: `test.cancel.${Date.now()}@carepulse.test`,
      phone: '9876543299',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });

    // TEST 8: Backend Security - Customer cannot cancel another customer's booking
    console.log('\nTest 8: Backend Security: Customer cannot cancel another customer booking');
    const mockReqUnauthorizedCancel: any = {
      params: { id: createdBookingId.toString() },
      user: { id: custUser2._id.toString(), role: UserRole.CUSTOMER },
      body: { cancellationReason: 'Malicious cancellation attempt' },
    };
    let unauthCode = 200;
    let unauthData: any = null;
    const mockResUnauth: any = {
      status: (code: number) => { unauthCode = code; return mockResUnauth; },
      json: (d: any) => { unauthData = d; return mockResUnauth; },
    };
    await cancelBooking(mockReqUnauthorizedCancel, mockResUnauth, () => {});
    assert(unauthCode === 403, `Unauthorized customer cancellation rejected with HTTP 403 (got ${unauthCode})`);
    assert(unauthData?.message?.includes('Access denied'), `Correct error message returned: "${unauthData?.message}"`);

    // TEST 9: Customer Cancelling an ACCEPTED Booking
    console.log('\nTest 9: Customer Cancelling an ACCEPTED Booking with Reason');
    const mockReqCancelAccepted: any = {
      params: { id: createdBookingId.toString() },
      user: { id: custUser._id.toString(), role: UserRole.CUSTOMER },
      body: { cancellationReason: 'Found another provider' },
    };
    let cancelAcceptedRes: any = null;
    const mockResCancelAccepted: any = {
      status: (code: number) => { return mockResCancelAccepted; },
      json: (d: any) => { cancelAcceptedRes = d; return mockResCancelAccepted; },
    };
    await cancelBooking(mockReqCancelAccepted, mockResCancelAccepted, () => {});
    assert(cancelAcceptedRes?.success === true, 'Cancellation of ACCEPTED booking succeeds');

    const checkAcceptedCancelled = await Booking.findById(createdBookingId);
    assert(checkAcceptedCancelled?.status === BookingStatus.CANCELLED, 'Status transitioned from ACCEPTED to CANCELLED');
    assert(checkAcceptedCancelled?.cancellationReason === 'Found another provider', `Cancellation reason saved: "${checkAcceptedCancelled?.cancellationReason}"`);

    // Verify provider received notification
    const provNotif = await Notification.findOne({
      userId: provUser1._id,
      type: 'BOOKING_CANCELLED',
      bookingId: createdBookingId,
    });
    assert(Boolean(provNotif), 'Provider received BOOKING_CANCELLED notification');
    assert(provNotif?.title === 'Appointment Cancelled by Customer', `Notification title matches: "${provNotif?.title}"`);
    assert(Boolean(provNotif?.message?.includes('Found another provider')), `Notification contains reason: "${provNotif?.message}"`);

    // Verify booking is removed from provider active bookings
    const mockReqProvBookings: any = {
      user: { id: provUser1._id.toString(), role: UserRole.PROVIDER },
    };
    let provBookingsData: any = null;
    const mockResProvBookings: any = {
      json: (d: any) => { provBookingsData = d; return mockResProvBookings; },
    };
    await getProviderBookings(mockReqProvBookings, mockResProvBookings, () => {});
    const isInActiveList = provBookingsData?.bookings?.some((b: any) => b._id.toString() === createdBookingId.toString());
    assert(isInActiveList === false, 'Cancelled booking is excluded from provider active bookings');

    // TEST 10: Rejection of Cancellation once SERVICE_STARTED (IN_PROGRESS after OTP verification)
    console.log('\nTest 10: Cancellation Rejection when SERVICE_STARTED (OTP verified)');
    // Create new booking for custUser2
    const mockReqServiceBooking: any = {
      user: { id: custUser2._id.toString(), role: UserRole.CUSTOMER },
      body: {
        serviceId: service._id.toString(),
        serviceCategoryId: cat._id.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: new Date().toISOString().slice(0, 10),
        timeSlot: { startTime: '16:00', endTime: '17:00' },
        serviceAddress: {
          addressLine1: '202 Palasia Square',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452001',
          latitude: 22.7200,
          longitude: 75.8750,
        },
      },
    };
    let srvBookingData: any = null;
    const mockResSrvBooking: any = {
      status: () => mockResSrvBooking,
      json: (d: any) => { srvBookingData = d; return mockResSrvBooking; },
    };
    await createOnlineBooking(mockReqServiceBooking, mockResSrvBooking, () => {});
    const srvBookingId = srvBookingData?.booking?._id;

    // Provider accepts
    const mockReqAcceptSrv: any = {
      params: { id: srvBookingId.toString() },
      user: { id: provUser1._id.toString(), role: UserRole.PROVIDER },
    };
    const mockResAcceptSrv: any = {
      status: () => mockResAcceptSrv,
      json: () => mockResAcceptSrv,
    };
    await acceptBooking(mockReqAcceptSrv, mockResAcceptSrv, () => {});

    // Provider verifies OTP and starts service
    const freshSrvBooking = await Booking.findById(srvBookingId);
    const startOtp = freshSrvBooking?.serviceOtp;
    const mockReqStartSrv: any = {
      params: { id: srvBookingId.toString() },
      user: { id: provUser1._id.toString(), role: UserRole.PROVIDER },
      body: { otp: startOtp },
    };
    const mockResStartSrv: any = {
      status: () => mockResStartSrv,
      json: () => mockResStartSrv,
    };
    await startBooking(mockReqStartSrv, mockResStartSrv, () => {});
    const inProgressBooking = await Booking.findById(srvBookingId);
    assert(inProgressBooking?.status === BookingStatus.IN_PROGRESS, 'Booking is now IN_PROGRESS (SERVICE_STARTED)');

    // Customer tries to cancel this IN_PROGRESS booking
    const mockReqCancelInProgress: any = {
      params: { id: srvBookingId.toString() },
      user: { id: custUser2._id.toString(), role: UserRole.CUSTOMER },
      body: { cancellationReason: 'Trying to cancel in progress service' },
    };
    let cancelInProgCode = 200;
    let cancelInProgData: any = null;
    const mockResCancelInProg: any = {
      status: (code: number) => { cancelInProgCode = code; return mockResCancelInProg; },
      json: (d: any) => { cancelInProgData = d; return mockResCancelInProg; },
    };
    await cancelBooking(mockReqCancelInProgress, mockResCancelInProg, () => {});
    assert(cancelInProgCode === 400, `Cancellation rejected with HTTP 400 for SERVICE_STARTED (got ${cancelInProgCode})`);
    assert(cancelInProgData?.message?.includes('Cannot cancel an appointment once the service session has started'), `Rejection message correct: "${cancelInProgData?.message}"`);

    // TEST 11: Customer Cancellation in Searching State allows new booking
    console.log('\nTest 11: Customer Cancelling a Search Request allows new booking');
    // Create 3rd booking to test search cancellation
    const custUser3 = await User.create({
      fullName: 'Test Search Cancel Customer',
      email: `test.searchcancel.${Date.now()}@carepulse.test`,
      phone: '9876543298',
      password: 'HashedPassword123!',
      role: UserRole.CUSTOMER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
    });

    const mockReqCancelBooking: any = {
      user: { id: custUser3._id.toString(), role: UserRole.CUSTOMER },
      body: {
        serviceId: service._id.toString(),
        serviceCategoryId: cat._id.toString(),
        serviceMode: 'HOME_VISIT',
        engagementType: 'ONE_TIME',
        bookingDate: new Date().toISOString().slice(0, 10),
        timeSlot: { startTime: '14:00', endTime: '15:00' },
        serviceAddress: {
          addressLine1: '100B, Vijay Nagar',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pincode: '452010',
          latitude: 22.7500,
          longitude: 75.8900,
        },
      },
    };

    let cancelBookingResData: any = null;
    const mockResCancelCreate: any = {
      status: () => mockResCancelCreate,
      json: (d: any) => { cancelBookingResData = d; return mockResCancelCreate; },
    };
    await createOnlineBooking(mockReqCancelBooking, mockResCancelCreate, () => {});
    const cancelTargetId = cancelBookingResData?.booking?._id;

    // Now Cancel search booking
    const mockReqDoCancel: any = {
      params: { id: cancelTargetId.toString() },
      user: { id: custUser3._id.toString(), role: UserRole.CUSTOMER },
      body: { cancellationReason: 'Changed my plans' },
    };
    let doCancelResData: any = null;
    const mockResDoCancel: any = {
      json: (d: any) => { doCancelResData = d; return mockResDoCancel; },
    };
    await cancelBooking(mockReqDoCancel, mockResDoCancel, () => {});
    assert(doCancelResData?.success === true, 'Cancel search booking succeeds');

    const checkCancelledBooking = await Booking.findById(cancelTargetId);
    assert(checkCancelledBooking?.status === BookingStatus.CANCELLED, 'Status changed to CANCELLED');
    assert(checkCancelledBooking?.cancellationReason === 'Changed my plans', `Cancellation reason saved: "${checkCancelledBooking?.cancellationReason}"`);

    // Customer can now create a new booking since previous one is CANCELLED (terminal state)
    let reCreateResCode = 200;
    const mockResReCreate: any = {
      status: (code: number) => { reCreateResCode = code; return mockResReCreate; },
      json: () => mockResReCreate,
    };
    await createOnlineBooking(mockReqCancelBooking, mockResReCreate, () => {});
    assert(reCreateResCode === 201, `Customer successfully allowed to create new booking after cancellation (got ${reCreateResCode})`);

    // Clean up test records
    await Booking.deleteMany({ customerId: { $in: [custUser._id, custUser2._id, custUser3._id] } });
    await ProviderProfile.deleteMany({ userId: { $in: [provUser1._id, provUser2._id] } });
    await User.deleteMany({ _id: { $in: [custUser._id, custUser2._id, custUser3._id, provUser1._id, provUser2._id] } });

    console.log('\n===============================================================');
    console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('===============================================================\n');

    await mongoose.disconnect();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Test execution error:', err);
    await mongoose.disconnect();
    process.exit(1);
  }
};

runSuite();
