import mongoose from 'mongoose';
import axios from 'axios';
import DeviceToken, { IDeviceToken, DevicePlatform, PushTokenType } from '../models/DeviceToken';
import User from '../models/User';
import Booking from '../models/Booking';
import { UserRole } from '../constants/enums';
import { messaging, hasFirebaseCredentials } from '../config/firebaseAdmin';

export interface PushDeliveryResult {
  sent: number;
  failed: number;
  skipped: number;
  reason: string;
  details?: Array<{
    token: string;
    status: 'DELIVERED' | 'FAILED' | 'SKIPPED';
    error?: string;
  }>;
}

export interface RegisterDeviceTokenParams {
  userId: string | mongoose.Types.ObjectId;
  role: UserRole;
  token: string;
  tokenType?: PushTokenType;
  platform?: DevicePlatform;
  deviceName?: string;
  appVersion?: string;
}

/**
 * Detect whether a token is an Expo push token or native FCM token
 */
export const detectTokenType = (token: string): PushTokenType => {
  if (token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[')) {
    return 'EXPO';
  }
  return 'FCM';
};

/**
 * 1. Register or update an authenticated user's device push token securely.
 * Reassigns token if device switched users to prevent cross-account push leakage.
 */
export const registerDeviceToken = async (
  params: RegisterDeviceTokenParams
): Promise<IDeviceToken> => {
  const {
    userId,
    role,
    token,
    tokenType = detectTokenType(token),
    platform = 'android',
    deviceName = '',
    appVersion = '1.0.0',
  } = params;

  if (!token || !token.trim()) {
    throw new Error('Push device token is required.');
  }

  const cleanToken = token.trim();
  const uId = new mongoose.Types.ObjectId(userId.toString());

  // Upsert: associate token with the authenticated user & current role
  const existing = await DeviceToken.findOne({ token: cleanToken });

  if (existing) {
    existing.userId = uId;
    existing.role = role;
    existing.tokenType = tokenType;
    existing.platform = platform;
    if (deviceName) existing.deviceName = deviceName;
    if (appVersion) existing.appVersion = appVersion;
    existing.isActive = true;
    existing.lastUsedAt = new Date();
    await existing.save();
    console.log(`[PushService] Re-associated token for User ${userId} (${role})`);
    return existing;
  }

  const newToken = await DeviceToken.create({
    userId: uId,
    role,
    token: cleanToken,
    tokenType,
    platform,
    deviceName,
    appVersion,
    isActive: true,
    lastUsedAt: new Date(),
  });

  console.log(`[PushService] Registered new device token for User ${userId} (${role})`);
  return newToken;
};

/**
 * 2. Unregister device token (e.g., upon user logout or notification disable)
 */
export const unregisterDeviceToken = async (
  userId: string | mongoose.Types.ObjectId,
  token: string
): Promise<boolean> => {
  if (!token) return false;
  const result = await DeviceToken.updateOne(
    { token: token.trim(), userId: new mongoose.Types.ObjectId(userId.toString()) },
    { $set: { isActive: false, lastUsedAt: new Date() } }
  );
  return result.modifiedCount > 0;
};

/**
 * 3. Fetch active device tokens for a given user
 */
export const getUserActiveTokens = async (
  userId: string | mongoose.Types.ObjectId
): Promise<IDeviceToken[]> => {
  return DeviceToken.find({
    userId: new mongoose.Types.ObjectId(userId.toString()),
    isActive: true,
  });
};

/**
 * 4. Send Push Notification to a list of user IDs
 * Respects:
 * - Active/Blocked user status
 * - User notification preferences (preferences.notifications.push)
 * - Device token platform and tokenType (FCM vs Expo)
 * - Records honest delivery, skips, and provider responses
 */
export const sendPushNotificationToUsers = async (options: {
  userIds: (string | mongoose.Types.ObjectId)[];
  title: string;
  body: string;
  data?: Record<string, any>;
  notificationType?: string;
  expectedRole?: UserRole;
}): Promise<PushDeliveryResult> => {
  const { userIds, title, body, data = {}, expectedRole } = options;

  if (!userIds || userIds.length === 0) {
    return {
      sent: 0,
      failed: 0,
      skipped: 0,
      reason: 'No user IDs provided for push dispatch',
    };
  }

  // 1. Resolve eligible users with active push preference
  const mongoUserIds = userIds.map((id) => new mongoose.Types.ObjectId(id.toString()));
  const userFilter: any = {
    _id: { $in: mongoUserIds },
    isActive: true,
    isBlocked: { $ne: true },
  };
  if (expectedRole) {
    userFilter.role = expectedRole;
  }

  const users = await User.find(userFilter)
    .select('_id role preferences isBlocked isActive')
    .lean();

  const eligibleUserIds: mongoose.Types.ObjectId[] = [];
  let optedOutCount = 0;

  for (const u of users) {
    // If user explicitly disabled push notifications in preferences
    if (u.preferences?.notifications?.push === false) {
      optedOutCount++;
    } else {
      eligibleUserIds.push(u._id);
    }
  }

  if (eligibleUserIds.length === 0) {
    return {
      sent: 0,
      failed: 0,
      skipped: userIds.length,
      reason:
        optedOutCount > 0
          ? `${optedOutCount} recipients opted out of push notifications in settings`
          : 'No active eligible user accounts found',
    };
  }

  // 2. Fetch active device tokens for eligible users
  const tokenFilter: any = {
    userId: { $in: eligibleUserIds },
    isActive: true,
  };
  if (expectedRole) {
    tokenFilter.role = expectedRole;
  }

  const deviceTokens = await DeviceToken.find(tokenFilter).lean();

  if (deviceTokens.length === 0) {
    return {
      sent: 0,
      failed: 0,
      skipped: eligibleUserIds.length,
      reason: 'No registered push notification device tokens found for eligible recipients',
      details: [],
    };
  }

  const fcmTokens: any[] = [];
  const expoTokens: any[] = [];

  for (const dt of deviceTokens) {
    if (dt.tokenType === 'EXPO' || dt.token.startsWith('ExponentPushToken[')) {
      expoTokens.push(dt);
    } else {
      fcmTokens.push(dt);
    }
  }

  let totalSent = 0;
  let totalFailed = 0;
  const details: Array<{ token: string; status: 'DELIVERED' | 'FAILED' | 'SKIPPED'; error?: string }> = [];

  // Convert payload data values to strings (FCM requirement)
  const stringData: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) {
    stringData[k] = typeof v === 'string' ? v : JSON.stringify(v);
  }

  // 3. Process FCM Tokens
  if (fcmTokens.length > 0) {
    const hasCreds = hasFirebaseCredentials();

    if (!hasCreds || !messaging) {
      console.warn(
        '[PushService] Native push notifications (FCM) credentials are not configured in environment. Skipping native FCM delivery.'
      );
      for (const t of fcmTokens) {
        details.push({
          token: t.token,
          status: 'SKIPPED',
          error: 'Firebase Cloud Messaging (FCM) service account credentials are not configured in environment',
        });
      }
    } else {
      // Dispatch via Firebase Admin FCM Multicast in chunks of 500
      const FCM_BATCH_SIZE = 500;
      for (let i = 0; i < fcmTokens.length; i += FCM_BATCH_SIZE) {
        const batch = fcmTokens.slice(i, i + FCM_BATCH_SIZE);
        const registrationTokens = batch.map((b) => b.token);

        try {
          const response = await messaging.sendEachForMulticast({
            tokens: registrationTokens,
            notification: {
              title,
              body,
            },
            data: stringData,
            android: {
              priority: 'high',
              notification: {
                channelId: 'carepulse_default',
                sound: 'default',
                icon: 'ic_notification',
                color: '#0284c7',
              },
            },
            apns: {
              payload: {
                aps: {
                  sound: 'default',
                  badge: 1,
                },
              },
            },
          });

          response.responses.forEach((resp, idx) => {
            const token = registrationTokens[idx];
            if (resp.success) {
              totalSent++;
              details.push({ token, status: 'DELIVERED' });
            } else {
              totalFailed++;
              const errCode = resp.error?.code || 'UNKNOWN_ERROR';
              const errMsg = resp.error?.message || 'FCM dispatch error';
              details.push({ token, status: 'FAILED', error: `${errCode}: ${errMsg}` });

              // Auto-deactivate invalid/unregistered tokens
              if (
                errCode === 'messaging/registration-token-not-registered' ||
                errCode === 'messaging/invalid-registration-token'
              ) {
                DeviceToken.updateOne({ token }, { $set: { isActive: false } }).catch(() => {});
              }
            }
          });
        } catch (fcmBatchErr: any) {
          console.error('[PushService] FCM batch error:', fcmBatchErr?.message);
          totalFailed += batch.length;
          batch.forEach((b) => {
            details.push({
              token: b.token,
              status: 'FAILED',
              error: fcmBatchErr?.message || 'FCM request failure',
            });
          });
        }
      }
    }
  }

  // 4. Process Expo Tokens
  if (expoTokens.length > 0) {
    const expoMessages = expoTokens.map((t) => ({
      to: t.token,
      sound: 'default',
      title,
      body,
      data: stringData,
      channelId: 'carepulse_default',
    }));

    try {
      const expoRes = await axios.post('https://exp.host/--/api/v2/push/send', expoMessages, {
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      });

      const tickets = expoRes.data?.data || [];
      tickets.forEach((ticket: any, idx: number) => {
        const token = expoTokens[idx].token;
        if (ticket.status === 'ok') {
          totalSent++;
          details.push({ token, status: 'DELIVERED' });
        } else {
          totalFailed++;
          const errDetail = ticket.message || ticket.details?.error || 'Expo push error';
          details.push({ token, status: 'FAILED', error: errDetail });

          if (ticket.details?.error === 'DeviceNotRegistered') {
            DeviceToken.updateOne({ token }, { $set: { isActive: false } }).catch(() => {});
          }
        }
      });
    } catch (expoErr: any) {
      console.error('[PushService] Expo push API error:', expoErr?.message);
      totalFailed += expoTokens.length;
      expoTokens.forEach((t) => {
        details.push({
          token: t.token,
          status: 'FAILED',
          error: expoErr?.message || 'Expo API network failure',
        });
      });
    }
  }

  // Construct honest summary reason
  let reason = '';
  const skippedCount = eligibleUserIds.length - (totalSent + totalFailed);

  if (totalSent > 0) {
    reason = `Successfully dispatched to ${totalSent} device(s)${totalFailed > 0 ? `, ${totalFailed} failed` : ''}`;
  } else if (totalFailed > 0) {
    reason = `Failed to deliver to ${totalFailed} registered device(s)`;
  } else {
    reason = 'Native push notifications (FCM) are not configured in environment';
  }

  return {
    sent: totalSent,
    failed: totalFailed,
    skipped: Math.max(0, skippedCount),
    reason,
    details,
  };
};

/**
 * 5. Dispatches instant push notifications for a new booking request to eligible providers.
 * Strictly prevents duplicate dispatches for the same booking event (idempotency guard).
 * Masks all patient personal data to avoid lock-screen privacy exposure.
 */
export const sendBookingRequestPushNotifications = async (options: {
  booking: any;
  categoryName: string;
  recipientUserIds: (string | mongoose.Types.ObjectId)[];
}): Promise<PushDeliveryResult> => {
  const { booking, categoryName, recipientUserIds } = options;

  if (!recipientUserIds || recipientUserIds.length === 0) {
    return {
      sent: 0,
      failed: 0,
      skipped: 0,
      reason: 'No recipient provider IDs supplied for booking request notification',
    };
  }

  const bookingId = booking._id || booking.id;

  // Deduplication guard: Atomically ensure push notification is dispatched only once per booking request
  const alreadySent = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      pushNotificationDispatchedAt: { $exists: false },
    },
    {
      $set: { pushNotificationDispatchedAt: new Date() },
    },
    { new: true }
  );

  if (!alreadySent && booking.pushNotificationDispatchedAt) {
    console.log(
      `[PushService] Deduplication: Push notification already dispatched for Booking #${booking.bookingNumber || bookingId}. Skipping duplicate dispatch.`
    );
    return {
      sent: 0,
      failed: 0,
      skipped: recipientUserIds.length,
      reason: 'Duplicate booking notification prevented by deduplication guard',
    };
  }

  const cleanCategoryName = (categoryName || 'Healthcare Service').trim();
  const title = 'New Vitlojas Booking Request';
  const body = `A patient near you needs ${cleanCategoryName}. Open Vitlojas to view and respond.`;

  // Sanitized payload - ZERO patient personal information (no name, phone, or private address)
  const pushData = {
    type: 'NEW_BOOKING_REQUEST',
    bookingId: bookingId.toString(),
    bookingNumber: booking.bookingNumber || '',
    serviceCategoryName: cleanCategoryName,
    serviceMode: booking.serviceMode || 'HOME_VISIT',
    timeSlot:
      typeof booking.timeSlot === 'object' && booking.timeSlot
        ? `${booking.timeSlot.startTime || ''} - ${booking.timeSlot.endTime || ''}`
        : String(booking.timeSlot || ''),
    requestedAt: new Date().toISOString(),
  };

  console.log(
    `[PushService] Dispatching new booking push notification for Booking #${booking.bookingNumber || bookingId} (${cleanCategoryName}) to ${recipientUserIds.length} candidate recipient(s)`
  );

  return sendPushNotificationToUsers({
    userIds: recipientUserIds,
    title,
    body,
    data: pushData,
    notificationType: 'NEW_BOOKING_REQUEST',
    expectedRole: UserRole.PROVIDER,
  });
};

