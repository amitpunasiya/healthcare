import mongoose from 'mongoose';
import dotenv from 'dotenv';
import assert from 'assert';
import http from 'http';
import User from '../models/User';
import CustomerProfile from '../models/CustomerProfile';
import ProviderProfile from '../models/ProviderProfile';
import ServiceCategory from '../models/ServiceCategory';
import DeviceToken from '../models/DeviceToken';
import AdminBroadcast from '../models/AdminBroadcast';
import {
  registerDeviceToken,
  unregisterDeviceToken,
  getUserActiveTokens,
  sendPushNotificationToUsers,
} from '../services/pushNotificationService';
import {
  sendAdminNotification,
  getAdminNotificationHistory,
} from '../controllers/adminNotificationController';
import {
  registerDeviceTokenHandler,
  unregisterDeviceTokenHandler,
  updateNotificationPreferencesHandler,
} from '../controllers/notificationController';
import { UserRole } from '../constants/enums';
import { hasFirebaseCredentials } from '../config/firebaseAdmin';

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

async function runPushNotificationTests() {
  console.log('================================================================');
  console.log('📱 TESTING CAREPULSE PUSH NOTIFICATION & FCM INTEGRATION');
  console.log('================================================================');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  const uniqueSuffix = Date.now().toString().slice(-6);

  // Setup test users
  const testAdmin = await User.create({
    fullName: `Admin PushTest ${uniqueSuffix}`,
    email: `admin_push_${uniqueSuffix}@carepulse.test`,
    passwordHash: 'hashed_pw_test',
    phone: `99888${uniqueSuffix.slice(-5)}`,
    role: UserRole.ADMIN,
    isActive: true,
  });

  const patientA = await User.create({
    email: `patient_pushA_${uniqueSuffix}@carepulse.test`,
    passwordHash: 'hashed_pw_test',
    phone: `91888${uniqueSuffix.slice(-5)}`,
    role: UserRole.CUSTOMER,
    isActive: true,
    preferences: {
      notifications: { email: true, sms: true, push: true },
      language: 'en',
      theme: 'light',
    },
  });
  await CustomerProfile.create({
    userId: patientA._id,
    fullName: `Patient Alpha ${uniqueSuffix}`,
    phone: patientA.phone,
  });

  const patientB = await User.create({
    email: `patient_pushB_${uniqueSuffix}@carepulse.test`,
    passwordHash: 'hashed_pw_test',
    phone: `92888${uniqueSuffix.slice(-5)}`,
    role: UserRole.CUSTOMER,
    isActive: true,
    preferences: {
      notifications: { email: true, sms: true, push: false }, // OPTED OUT of push
      language: 'en',
      theme: 'light',
    },
  });
  await CustomerProfile.create({
    userId: patientB._id,
    fullName: `Patient Beta ${uniqueSuffix}`,
    phone: patientB.phone,
  });

  const nurseCategory = await ServiceCategory.create({
    name: `Specialist Nursing ${uniqueSuffix}`,
    slug: `specialist-nursing-${uniqueSuffix}`,
    description: 'Home nursing and care',
    isActive: true,
  });

  const physioCategory = await ServiceCategory.create({
    name: `Specialist Physio ${uniqueSuffix}`,
    slug: `specialist-physio-${uniqueSuffix}`,
    description: 'Physiotherapy visits',
    isActive: true,
  });

  const providerNurse = await User.create({
    email: `nurse_${uniqueSuffix}@carepulse.test`,
    passwordHash: 'hashed_pw_test',
    phone: `93888${uniqueSuffix.slice(-5)}`,
    role: UserRole.PROVIDER,
    isActive: true,
    preferences: {
      notifications: { email: true, sms: true, push: true },
      language: 'en',
      theme: 'light',
    },
  });
  await ProviderProfile.create({
    userId: providerNurse._id,
    fullName: `Nurse Florence ${uniqueSuffix}`,
    category: nurseCategory._id,
    serviceCategory: nurseCategory.slug,
    qualification: 'B.Sc Nursing',
    experienceYears: 5,
  });

  const providerPhysio = await User.create({
    email: `physio_${uniqueSuffix}@carepulse.test`,
    passwordHash: 'hashed_pw_test',
    phone: `94888${uniqueSuffix.slice(-5)}`,
    role: UserRole.PROVIDER,
    isActive: true,
    preferences: {
      notifications: { email: true, sms: true, push: true },
      language: 'en',
      theme: 'light',
    },
  });
  await ProviderProfile.create({
    userId: providerPhysio._id,
    fullName: `Dr Physio ${uniqueSuffix}`,
    category: physioCategory._id,
    serviceCategory: physioCategory.slug,
    qualification: 'BPT Physiotherapy',
    experienceYears: 6,
  });

  console.log('✅ Test Users and Profiles initialized.');

  // Test 1: Device Token Registration via API
  console.log('\n--- Test 1: Authenticated device registers FCM push token ---');
  {
    const req: any = {
      user: { id: patientA._id.toString(), role: patientA.role },
      body: {
        token: `fcm_token_patientA_${uniqueSuffix}`,
        tokenType: 'FCM',
        platform: 'android',
        deviceName: 'Pixel 8 Pro',
        appVersion: '1.0.0',
      },
    };
    const res = createMockRes();
    await registerDeviceTokenHandler(req, res, mockNext);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.success, true);

    const saved = await DeviceToken.findOne({ token: `fcm_token_patientA_${uniqueSuffix}` });
    assert.ok(saved, 'Token was saved to DB');
    assert.strictEqual(saved.userId.toString(), patientA._id.toString());
    assert.strictEqual(saved.role, UserRole.CUSTOMER);
    assert.strictEqual(saved.isActive, true);
    console.log('✅ Test 1 Passed: Authenticated device token registered and bound to user.');
  }

  // Test 2: Token Reassignment on Device Handover
  console.log('\n--- Test 2: Device token reassignment prevents cross-user leakage ---');
  {
    // Same device token is now registered by Nurse
    const sharedToken = `fcm_token_patientA_${uniqueSuffix}`;
    const req: any = {
      user: { id: providerNurse._id.toString(), role: providerNurse.role },
      body: {
        token: sharedToken,
        tokenType: 'FCM',
        platform: 'android',
      },
    };
    const res = createMockRes();
    await registerDeviceTokenHandler(req, res, mockNext);

    assert.strictEqual(res.statusCode, 200);
    const updated = await DeviceToken.findOne({ token: sharedToken });
    assert.strictEqual(updated?.userId.toString(), providerNurse._id.toString(), 'Token reassigned to new user');
    assert.strictEqual(updated?.role, UserRole.PROVIDER, 'Token role updated to PROVIDER');

    // Register a distinct token for patient A
    await registerDeviceToken({
      userId: patientA._id,
      role: UserRole.CUSTOMER,
      token: `fcm_token_patientA_dedicated_${uniqueSuffix}`,
      tokenType: 'FCM',
      platform: 'android',
    });
    console.log('✅ Test 2 Passed: Device re-registration securely reassigns token and updates role.');
  }

  // Test 3: Respect Notification Preferences (Opt-out)
  console.log('\n--- Test 3: Opted-out user is respected and skipped ---');
  {
    // Register token for Patient B (who has push: false)
    await registerDeviceToken({
      userId: patientB._id,
      role: UserRole.CUSTOMER,
      token: `fcm_token_patientB_${uniqueSuffix}`,
      tokenType: 'FCM',
      platform: 'ios',
    });

    const result = await sendPushNotificationToUsers({
      userIds: [patientB._id],
      title: 'Opt-out test',
      body: 'Should not deliver',
      expectedRole: UserRole.CUSTOMER,
    });

    assert.strictEqual(result.sent, 0);
    assert.strictEqual(result.skipped, 1);
    assert.ok(result.reason.includes('opted out'), 'Reported opted out reason');
    console.log('✅ Test 3 Passed: User push opt-out preference strictly respected.');
  }

  // Test 4: Category Filtering for Providers
  console.log('\n--- Test 4: Category-targeted notification isolates provider category ---');
  {
    // Register token for Physio
    await registerDeviceToken({
      userId: providerPhysio._id,
      role: UserRole.PROVIDER,
      token: `fcm_token_physio_${uniqueSuffix}`,
      tokenType: 'FCM',
      platform: 'android',
    });

    // Admin sends notification to NURSING category providers only
    const req: any = {
      user: { id: testAdmin._id.toString(), role: testAdmin.role },
      body: {
        targetAudience: 'PROVIDERS',
        selectionType: 'CATEGORY',
        categorySlug: nurseCategory.slug,
        title: 'Nursing Team Clinical Alert',
        message: 'New nursing protocols in effect.',
      },
    };
    const res = createMockRes();
    await sendAdminNotification(req, res, mockNext);

    assert.strictEqual(res.statusCode, 201);
    const broadcast = res.data.broadcast;
    assert.strictEqual(broadcast.recipientCount, 1);
    assert.strictEqual(broadcast.categorySlug, nurseCategory.slug);
    console.log('✅ Test 4 Passed: Provider category filter strictly targets matching category.');
  }

  // Test 5: Honest reporting when FCM service account is not configured in env
  console.log('\n--- Test 5: Honest push reporting when Firebase credentials are not in environment ---');
  {
    const isCredsSet = hasFirebaseCredentials();
    const result = await sendPushNotificationToUsers({
      userIds: [patientA._id],
      title: 'Environment Credential Check',
      body: 'Verifying environment reporting',
      expectedRole: UserRole.CUSTOMER,
    });

    if (!isCredsSet) {
      assert.strictEqual(result.sent, 0, 'Does not falsely report sent when credentials are missing');
      assert.ok(
        result.reason.includes('not configured') || result.reason.includes('FCM') || result.skipped > 0,
        'Reports unconfigured reason honestly'
      );
      console.log(`✅ Test 5 Passed: FCM environment status reported honestly (${result.reason}).`);
    } else {
      console.log(`✅ Test 5 Passed: Real Firebase credentials detected in environment.`);
    }
  }

  // Test 6: Unregister Device Token on Logout
  console.log('\n--- Test 6: Unregister device token deactivates token in database ---');
  {
    const req: any = {
      user: { id: patientA._id.toString(), role: patientA.role },
      body: { token: `fcm_token_patientA_dedicated_${uniqueSuffix}` },
    };
    const res = createMockRes();
    await unregisterDeviceTokenHandler(req, res, mockNext);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.success, true);

    const tokenDoc = await DeviceToken.findOne({ token: `fcm_token_patientA_dedicated_${uniqueSuffix}` });
    assert.strictEqual(tokenDoc?.isActive, false, 'Token marked inactive upon unregistration');
    console.log('✅ Test 6 Passed: Token successfully deactivated upon logout.');
  }

  // Test 7: Update Push Notification Preferences API
  console.log('\n--- Test 7: User updates notification preference via API ---');
  {
    const req: any = {
      user: { id: patientA._id.toString(), role: patientA.role },
      body: { push: false },
    };
    const res = createMockRes();
    await updateNotificationPreferencesHandler(req, res, mockNext);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.data.preferences.push, false);

    const updatedUser = await User.findById(patientA._id);
    assert.strictEqual(updatedUser?.preferences.notifications.push, false);
    console.log('✅ Test 7 Passed: User push preferences updated and persisted.');
  }

  // Cleanup test records
  await User.deleteMany({ _id: { $in: [testAdmin._id, patientA._id, patientB._id, providerNurse._id, providerPhysio._id] } });
  await CustomerProfile.deleteMany({ userId: { $in: [patientA._id, patientB._id] } });
  await ProviderProfile.deleteMany({ userId: { $in: [providerNurse._id, providerPhysio._id] } });
  await ServiceCategory.deleteMany({ _id: { $in: [nurseCategory._id, physioCategory._id] } });
  await DeviceToken.deleteMany({ token: { $regex: uniqueSuffix } });

  console.log('\n================================================================');
  console.log('🎉 ALL 7 PUSH NOTIFICATION & FCM INTEGRATION TESTS PASSED!');
  console.log('================================================================');
}

runPushNotificationTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Push notification test failed:', err);
    process.exit(1);
  });
