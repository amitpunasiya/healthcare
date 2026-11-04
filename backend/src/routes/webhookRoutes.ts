import { Router, Request, Response } from 'express';
import User from '../models/User';
import CustomerProfile from '../models/CustomerProfile';
import { UserRole } from '../constants/enums';
import { auth as firebaseAuth } from '../config/firebaseAdmin';

const router = Router();

/**
 * Webhook / Event Synchronization Endpoint for Managed Identity Provider (Firebase/Clerk/Supabase).
 * Handles user lifecycle events: creation, update, and deletion.
 */
router.post('/auth-events', async (req: Request, res: Response) => {
  try {
    const { eventType, user: eventUser } = req.body;

    if (!eventType || !eventUser) {
      return res.status(400).json({ success: false, message: 'Invalid webhook payload structure' });
    }

    const uid = eventUser.uid || eventUser.id;
    const email = (eventUser.email || '').toLowerCase().trim();

    switch (eventType) {
      case 'user.created': {
        let user = await User.findOne({ authProviderId: uid });
        if (!user && email) {
          user = await User.findOne({ email });
        }

        if (!user) {
          user = await User.create({
            authProviderId: uid,
            email,
            phone: eventUser.phone || '',
            role: eventUser.role || UserRole.CUSTOMER,
            plan: 'standard',
            preferences: {
              notifications: { email: true, sms: true },
              language: 'en',
              theme: 'light',
            },
            isActive: true,
          });

          await CustomerProfile.create({
            userId: user._id,
            fullName: eventUser.displayName || email.split('@')[0],
            gender: 'OTHER',
            addresses: [],
          });
          console.log(`[AUTH WEBHOOK] User created: ${email} (UID: ${uid})`);
        }
        break;
      }

      case 'user.deleted': {
        const deletedUser = await User.findOneAndUpdate(
          { authProviderId: uid },
          { isActive: false },
          { new: true }
        );
        console.log(`[AUTH WEBHOOK] User deactivated on provider deletion: UID ${uid} (${deletedUser?.email})`);
        break;
      }

      default:
        console.log(`[AUTH WEBHOOK] Received unhandled event: ${eventType}`);
    }

    return res.json({ success: true, received: true });
  } catch (error: any) {
    console.error('[AUTH WEBHOOK ERROR]:', error?.message);
    return res.status(500).json({ success: false, message: 'Webhook event processing failed' });
  }
});

/**
 * Synchronize current Firebase user session with MongoDB database.
 * SECURITY NOTICE: Disabled in accordance with Vitlojas authentication rules.
 * All logins strictly require registered mobile number OTP.
 */
router.post('/sync-session', async (_req: Request, res: Response) => {
  return res.status(403).json({
    success: false,
    message: 'Direct social session synchronization is disabled. Vitlojas authentication strictly requires registered mobile number OTP.',
  });
});

export default router;
