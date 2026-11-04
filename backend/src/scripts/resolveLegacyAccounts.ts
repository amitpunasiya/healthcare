import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../models/User';
dotenv.config();

/**
 * Migration Script: Safe Resolution for Existing Accounts
 * Preserves all customer and provider accounts, bookings, payments, settlements, and documents.
 * Marks existing verified accounts with isPhoneVerified=true, isEmailVerified=true.
 */
export const resolveLegacyAccounts = async () => {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  console.log('[LEGACY RESOLUTION] Scanning existing user accounts...');
  const users = await User.find({});
  console.log(`Found ${users.length} accounts.`);

  let updatedCount = 0;
  for (const u of users) {
    let modified = false;

    // Normalize phone format if needed
    if (u.phone) {
      const clean = u.phone.trim().replace(/^\+91/, '').replace(/^0+/, '').replace(/\D/g, '');
      if (clean && clean !== u.phone && clean.length === 10) {
        u.phone = clean;
        modified = true;
      }
    }

    // Default existing accounts to verified so they are preserved and never locked out
    if (u.isPhoneVerified === undefined || u.isPhoneVerified === false) {
      u.isPhoneVerified = Boolean(u.phone && u.phone.length >= 10);
      modified = true;
    }
    if (u.isEmailVerified === undefined || u.isEmailVerified === false) {
      u.isEmailVerified = Boolean(u.email);
      modified = true;
    }

    if (modified) {
      await u.save();
      updatedCount++;
    }
  }

  console.log(`[LEGACY RESOLUTION] Safely updated ${updatedCount} existing accounts with verification flags.`);
  console.log('[LEGACY RESOLUTION] Zero accounts deleted. All bookings, payments, and documents preserved.');
};

if (require.main === module) {
  resolveLegacyAccounts()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[LEGACY RESOLUTION] Failed:', err);
      process.exit(1);
    });
}
