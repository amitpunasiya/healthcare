import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import User from '../models/User';
import CustomerProfile from '../models/CustomerProfile';
import ProviderProfile from '../models/ProviderProfile';
import ServiceCategory from '../models/ServiceCategory';
import Notification from '../models/Notification';
import AdminBroadcast, { IAdminBroadcastRecipient } from '../models/AdminBroadcast';
import { AuthRequest } from '../middlewares/auth';
import { UserRole } from '../constants/enums';
import { emitUserNotification } from '../services/socketService';
import { sendPushNotificationToUsers } from '../services/pushNotificationService';

/**
 * Mask phone number for display privacy while keeping last 4 digits identifiable.
 */
const maskPhoneNumber = (phone?: string): string => {
  if (!phone || phone.length < 6) return phone || 'N/A';
  const clean = phone.replace(/\s+/g, '');
  if (clean.length <= 4) return clean;
  const start = clean.slice(0, 2);
  const end = clean.slice(-4);
  const masked = '*'.repeat(Math.max(2, clean.length - 6));
  return `${start}${masked}${end}`;
};

/**
 * 1. SEARCH & LIST NOTIFICATION RECIPIENTS (Admin Only)
 * Separately filters Patients or Providers with real-time counts.
 */
export const getAdminNotificationRecipients = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const rawRole = ((req.query.role as string) || (req.query.audience as string) || '').toUpperCase();
    let roleParam = '';
    if (rawRole === 'CUSTOMER' || rawRole === 'CUSTOMERS' || rawRole === 'PATIENT' || rawRole === 'PATIENTS') {
      roleParam = 'CUSTOMER';
    } else if (rawRole === 'PROVIDER' || rawRole === 'PROVIDERS') {
      roleParam = 'PROVIDER';
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid role query. Must be either CUSTOMER/PATIENTS or PROVIDER/PROVIDERS.',
      });
    }

    const search = ((req.query.search as string) || '').trim();
    const categorySlug = ((req.query.category as string) || '').trim().toLowerCase();
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const page = Math.max(parseInt(req.query.page as string) || 1, 1);
    const skip = (page - 1) * limit;

    if (roleParam === 'CUSTOMER') {
      // Base user filter for active patients
      const userFilter: any = {
        role: UserRole.CUSTOMER,
        isActive: true,
        isBlocked: { $ne: true },
      };

      if (search) {
        userFilter.$or = [
          { email: new RegExp(search, 'i') },
          { phone: new RegExp(search, 'i') },
          { carePulseId: new RegExp(search, 'i') },
        ];
      }

      // Fetch customer users
      const totalCount = await User.countDocuments(userFilter);
      const users = await User.find(userFilter)
        .select('_id carePulseId email phone isActive isBlocked verificationStatus createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

      const userIds = users.map((u) => u._id);
      const profiles = await CustomerProfile.find({ userId: { $in: userIds } }).lean();
      const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));

      const recipients = users.map((u) => {
        const prof = profileMap.get(u._id.toString());
        return {
          _id: u._id.toString(),
          userId: u._id.toString(),
          name: prof?.fullName || u.email?.split('@')[0] || 'Patient',
          carePulseId: u.carePulseId || `CP-CUS-${u._id.toString().slice(-6).toUpperCase()}`,
          phone: maskPhoneNumber(u.phone),
          rawPhone: u.phone || '',
          email: u.email,
          role: 'CUSTOMER',
          status: u.isBlocked ? 'Blocked' : u.isActive ? 'Active' : 'Inactive',
          isActive: u.isActive,
          isBlocked: u.isBlocked,
        };
      });

      return res.json({
        success: true,
        role: 'CUSTOMER',
        totalCount,
        page,
        limit,
        recipients,
      });
    } else {
      // PROVIDER RECIPIENTS
      const userFilter: any = {
        role: UserRole.PROVIDER,
        isActive: true,
        isBlocked: { $ne: true },
      };

      if (search) {
        userFilter.$or = [
          { email: new RegExp(search, 'i') },
          { phone: new RegExp(search, 'i') },
          { carePulseId: new RegExp(search, 'i') },
        ];
      }

      let categoryDoc: any = null;
      if (categorySlug && categorySlug !== 'all') {
        categoryDoc = await ServiceCategory.findOne({
          $or: [
            { slug: categorySlug },
            { slug: categorySlug.replace(/_/g, '-') },
            { name: new RegExp(categorySlug.replace(/[-_]/g, ' '), 'i') },
          ],
        }).lean();
      }

      // Filter providers who match category if specified
      let profileUserIds: mongoose.Types.ObjectId[] | null = null;
      if (categoryDoc) {
        const matchingProfiles = await ProviderProfile.find({
          $or: [
            { category: categoryDoc._id },
            { serviceCategory: categoryDoc.slug },
            { serviceCategory: new RegExp(categoryDoc.slug.replace(/[-_]/g, ' '), 'i') },
          ],
        })
          .select('userId category')
          .lean();

        profileUserIds = matchingProfiles.map((p) => p.userId);
        userFilter._id = { $in: profileUserIds };
      }

      const totalCount = await User.countDocuments(userFilter);
      const users = await User.find(userFilter)
        .select('_id carePulseId email phone isActive isBlocked verificationStatus createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

      const userIds = users.map((u) => u._id);
      const profiles = await ProviderProfile.find({ userId: { $in: userIds } })
        .populate('category', 'name slug')
        .lean();
      const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));

      const recipients = users.map((u) => {
        const prof: any = profileMap.get(u._id.toString());
        const catName = prof?.category?.name || 'General Healthcare';
        return {
          _id: u._id.toString(),
          userId: u._id.toString(),
          name: prof?.fullName || u.email?.split('@')[0] || 'Healthcare Specialist',
          carePulseId: u.carePulseId || `CP-PRV-${u._id.toString().slice(-6).toUpperCase()}`,
          categoryName: catName,
          categorySlug: prof?.category?.slug || '',
          verificationStatus: u.verificationStatus || 'VERIFIED',
          phone: maskPhoneNumber(u.phone),
          rawPhone: u.phone || '',
          email: u.email,
          role: 'PROVIDER',
          status: u.isBlocked ? 'Blocked' : u.isActive ? 'Active' : 'Inactive',
          isActive: u.isActive,
          isBlocked: u.isBlocked,
        };
      });

      return res.json({
        success: true,
        role: 'PROVIDER',
        totalCount,
        page,
        limit,
        recipients,
      });
    }
  } catch (error) {
    next(error);
  }
};

/**
 * 2. SEND ADMIN NOTIFICATION (Admin Only)
 * Broadcasts in batches, isolates roles, updates history with channel audit.
 */
export const sendAdminNotification = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const adminUser = req.user!;
    const {
      targetAudience, // 'PATIENTS' | 'PROVIDERS'
      selectionType, // 'ALL' | 'CATEGORY' | 'CUSTOM'
      categorySlug,
      selectedUserIds,
      title,
      message,
      actionLabel,
      actionUrl,
      idempotencyKey,
    } = req.body;

    // Strict Validation
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Notification title is required.' });
    }
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Notification message is required.' });
    }
    if (title.trim().length > 120) {
      return res.status(400).json({ success: false, message: 'Title exceeds maximum 120 characters.' });
    }
    if (message.trim().length > 600) {
      return res.status(400).json({ success: false, message: 'Message exceeds maximum 600 characters.' });
    }
    if (targetAudience !== 'PATIENTS' && targetAudience !== 'PROVIDERS') {
      return res.status(400).json({
        success: false,
        message: 'Invalid target audience. Must be PATIENTS or PROVIDERS.',
      });
    }

    // Idempotency check: prevent duplicate send from accidental retries
    if (idempotencyKey) {
      const existing = await AdminBroadcast.findOne({ idempotencyKey });
      if (existing) {
        return res.json({
          success: true,
          message: 'Notification already dispatched with this request key.',
          broadcast: existing,
          isDuplicate: true,
        });
      }
    }

    // 1. Resolve Target Users with Strict Role Isolation
    const targetRole = targetAudience === 'PATIENTS' ? UserRole.CUSTOMER : UserRole.PROVIDER;
    const recipientFilter: any = {
      role: targetRole,
      isActive: true,
      isBlocked: { $ne: true },
    };

    let resolvedCategoryDoc: any = null;
    const isCustom =
      selectionType === 'CUSTOM' ||
      (req.body.sendToAll === false && Array.isArray(selectedUserIds) && selectedUserIds.length > 0) ||
      (Array.isArray(selectedUserIds) && selectedUserIds.length > 0 && selectionType !== 'ALL' && !req.body.sendToAll);
    const catSlug = ((categorySlug || req.body.serviceCategory || '') as string).trim().toLowerCase();
    const isCategory = (selectionType === 'CATEGORY' || !!catSlug) && catSlug !== 'all' && !isCustom;

    if (targetAudience === 'PROVIDERS' && isCategory && catSlug) {
      resolvedCategoryDoc = await ServiceCategory.findOne({
        $or: [
          { slug: catSlug },
          { slug: catSlug.replace(/_/g, '-') },
          { name: new RegExp(catSlug.replace(/[-_]/g, ' '), 'i') },
        ],
      }).lean();

      if (resolvedCategoryDoc) {
        const matchingProfiles = await ProviderProfile.find({
          $or: [
            { category: resolvedCategoryDoc._id },
            { serviceCategory: resolvedCategoryDoc.slug },
            { serviceCategory: new RegExp(resolvedCategoryDoc.slug.replace(/[-_]/g, ' '), 'i') },
          ],
        })
          .select('userId')
          .lean();
        const pIds = matchingProfiles.map((p) => p.userId);
        recipientFilter._id = { $in: pIds };
      }
    } else if (isCustom && Array.isArray(selectedUserIds) && selectedUserIds.length > 0) {
      const validMongoIds = selectedUserIds.filter((id: string) => mongoose.Types.ObjectId.isValid(id));
      recipientFilter._id = { $in: validMongoIds };
    }

    // Query all eligible recipient documents
    const recipientUsers = await User.find(recipientFilter)
      .select('_id carePulseId email phone role')
      .lean();

    if (recipientUsers.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No eligible recipients found for the selected criteria.',
      });
    }

    // Fetch names for summary
    const recipientUserIds = recipientUsers.map((u) => u._id);
    let nameMap = new Map<string, string>();

    if (targetAudience === 'PATIENTS') {
      const profiles = await CustomerProfile.find({ userId: { $in: recipientUserIds } }).select('userId fullName').lean();
      profiles.forEach((p) => nameMap.set(p.userId.toString(), p.fullName));
    } else {
      const profiles = await ProviderProfile.find({ userId: { $in: recipientUserIds } }).select('userId fullName').lean();
      profiles.forEach((p) => nameMap.set(p.userId.toString(), p.fullName));
    }

    // Fetch Admin Name
    const adminDoc = await User.findById(adminUser.id).select('fullName email').lean();
    const adminName = (adminDoc as any)?.fullName || adminDoc?.email?.split('@')[0] || 'System Admin';

    // 2. Create Initial Broadcast Log (Status: QUEUED)
    const broadcastLog = await AdminBroadcast.create({
      title: title.trim(),
      message: message.trim(),
      actionLabel: actionLabel?.trim() || undefined,
      actionUrl: actionUrl?.trim() || undefined,
      targetAudience,
      selectionType: selectionType || 'ALL',
      categorySlug: resolvedCategoryDoc?.slug || categorySlug || undefined,
      categoryName: resolvedCategoryDoc?.name || undefined,
      recipientCount: recipientUsers.length,
      successfulSends: 0,
      failedSends: 0,
      deliveryStatus: 'QUEUED',
      channels: {
        inApp: { sent: 0, failed: 0 },
        socket: { sent: 0, failed: 0 },
        push: {
          sent: 0,
          skipped: recipientUsers.length,
          reason: 'Native push notifications (FCM/VAPID) are not configured in environment',
        },
      },
      recipientsSummary: [],
      createdBy: {
        adminId: adminUser.id,
        name: adminName,
        email: adminDoc?.email || '',
      },
      idempotencyKey: idempotencyKey || undefined,
    });

    // 3. Process Sends in Controlled Batches of 50 (Prevents Event-Loop Blocking)
    const BATCH_SIZE = 50;
    let successfulCount = 0;
    let failedCount = 0;
    let socketSentCount = 0;
    const recipientsSummary: IAdminBroadcastRecipient[] = [];

    const now = new Date();

    for (let i = 0; i < recipientUsers.length; i += BATCH_SIZE) {
      const batch = recipientUsers.slice(i, i + BATCH_SIZE);

      const notificationDocs = batch.map((u) => ({
        userId: u._id,
        title: title.trim(),
        message: message.trim(),
        type: 'ADMIN_BROADCAST',
        actionLabel: actionLabel?.trim() || undefined,
        actionUrl: actionUrl?.trim() || undefined,
        broadcastId: broadcastLog._id,
        read: false,
        createdAt: now,
        updatedAt: now,
      }));

      try {
        const createdNotifs = await Notification.insertMany(notificationDocs);
        successfulCount += createdNotifs.length;

        // Dispatch real-time Socket.IO event to each user's room
        for (const notif of createdNotifs) {
          try {
            const emitted = emitUserNotification(notif.userId.toString(), {
              _id: notif._id.toString(),
              title: notif.title,
              message: notif.message,
              type: notif.type,
              actionLabel: notif.actionLabel,
              actionUrl: notif.actionUrl,
              read: false,
              createdAt: notif.createdAt.toISOString(),
            });
            if (emitted) socketSentCount++;
          } catch (sockErr) {
            console.debug('Socket emit error for user:', notif.userId, sockErr);
          }
        }

        // Record recipients summary (keep up to first 250 for detailed review)
        if (recipientsSummary.length < 250) {
          batch.forEach((u) => {
            const rName = nameMap.get(u._id.toString()) || u.email?.split('@')[0] || 'User';
            recipientsSummary.push({
              userId: u._id,
              name: rName,
              carePulseId: u.carePulseId,
              role: u.role,
              status: 'DELIVERED',
            });
          });
        }
      } catch (batchError: any) {
        console.error('Batch insert failure for admin broadcast:', batchError);
        failedCount += batch.length;
        batch.forEach((u) => {
          if (recipientsSummary.length < 250) {
            recipientsSummary.push({
              userId: u._id,
              name: nameMap.get(u._id.toString()) || 'User',
              carePulseId: u.carePulseId,
              role: u.role,
              status: 'FAILED',
              error: batchError?.message || 'DB batch insert error',
            });
          }
        });
      }
    }

    // 4. Dispatch Push Notifications via FCM / Native Push Channel
    let pushResult = {
      sent: 0,
      failed: 0,
      skipped: recipientUsers.length,
      reason: 'Native push notifications (FCM) are not configured in environment',
    };

    try {
      pushResult = await sendPushNotificationToUsers({
        userIds: recipientUsers.map((u) => u._id),
        title: title.trim(),
        body: message.trim(),
        data: {
          broadcastId: broadcastLog._id.toString(),
          type: 'ADMIN_BROADCAST',
          actionLabel: actionLabel?.trim() || '',
          actionUrl: actionUrl?.trim() || '',
        },
        notificationType: 'ADMIN_BROADCAST',
        expectedRole: targetRole,
      });
    } catch (pushErr: any) {
      console.error('[AdminNotification] Push delivery exception:', pushErr?.message);
      pushResult.reason = `Push delivery error: ${pushErr?.message || 'Unknown error'}`;
    }

    // 5. Update Broadcast Log with Final Results
    const finalStatus =
      failedCount === 0
        ? 'SENT'
        : successfulCount > 0
        ? 'PARTIALLY_FAILED'
        : 'FAILED';

    broadcastLog.deliveryStatus = finalStatus;
    broadcastLog.successfulSends = successfulCount;
    broadcastLog.failedSends = failedCount;
    broadcastLog.channels.inApp = { sent: successfulCount, failed: failedCount };
    broadcastLog.channels.socket = { sent: socketSentCount, failed: 0 };
    broadcastLog.channels.push = {
      sent: pushResult.sent,
      failed: pushResult.failed,
      skipped: pushResult.skipped,
      reason: pushResult.reason,
    };
    broadcastLog.recipientsSummary = recipientsSummary;
    await broadcastLog.save();

    return res.status(201).json({
      success: true,
      message: `Notification successfully dispatched to ${successfulCount} ${targetAudience.toLowerCase()}.`,
      broadcast: broadcastLog,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. GET NOTIFICATION HISTORY (Admin Only)
 */
export const getAdminNotificationHistory = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const page = Math.max(parseInt(req.query.page as string) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const audience = (req.query.audience as string || '').toUpperCase();
    const status = (req.query.status as string || '').toUpperCase();
    const search = (req.query.search as string || '').trim();
    const skip = (page - 1) * limit;

    const filter: any = {};
    if (audience && audience !== 'ALL') {
      filter.targetAudience = audience;
    }
    if (status && status !== 'ALL') {
      filter.deliveryStatus = status;
    }
    if (search) {
      filter.$or = [
        { title: new RegExp(search, 'i') },
        { message: new RegExp(search, 'i') },
        { 'createdBy.name': new RegExp(search, 'i') },
      ];
    }

    const totalCount = await AdminBroadcast.countDocuments(filter);
    const broadcasts = await AdminBroadcast.find(filter)
      .select('-recipientsSummary')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    return res.json({
      success: true,
      totalCount,
      page,
      limit,
      broadcasts,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 4. GET SINGLE NOTIFICATION HISTORY DETAIL (Admin Only)
 */
export const getAdminNotificationHistoryDetail = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid broadcast ID.' });
    }

    const broadcast = await AdminBroadcast.findById(id).lean();
    if (!broadcast) {
      return res.status(404).json({ success: false, message: 'Broadcast notification not found.' });
    }

    return res.json({
      success: true,
      broadcast,
    });
  } catch (error) {
    next(error);
  }
};
