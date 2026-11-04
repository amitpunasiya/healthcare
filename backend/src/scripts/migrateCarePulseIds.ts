import mongoose from 'mongoose';
import { env } from '../config/env';
import User from '../models/User';
import Complaint from '../models/Complaint';
import Booking from '../models/Booking';
import { getNextCarePulseId } from '../utils/carePulseIdGenerator';

async function runMigration() {
  console.log('================================================================');
  console.log('🔄 CAREPULSE ID BACKWARD COMPATIBILITY MIGRATION');
  console.log('================================================================');

  await mongoose.connect(env.MONGODB_URI);
  console.log('Connected to MongoDB');

  // 1. Migrate Users missing carePulseId
  const usersMissingId = await User.find({
    $or: [{ carePulseId: { $exists: false } }, { carePulseId: null }, { carePulseId: '' }],
  }).sort({ createdAt: 1 });

  console.log(`\nFound ${usersMissingId.length} users requiring CarePulse ID generation.`);

  let migratedCount = 0;
  for (const user of usersMissingId) {
    const carePulseId = await getNextCarePulseId(user.role);
    user.carePulseId = carePulseId;
    await user.save();
    migratedCount++;
    console.log(`[USER MIGRATED] ${user.email} (${user.role}) -> ${carePulseId}`);
  }

  console.log(`✅ Successfully assigned CarePulse IDs to ${migratedCount} users.`);

  // 2. Migrate Complaints missing reporterCarePulseId / reportedUserCarePulseId
  const complaints = await Complaint.find({
    $or: [
      { reporterCarePulseId: { $exists: false } },
      { reporterCarePulseId: null },
      { reportedUserCarePulseId: { $exists: false } },
      { reportedUserCarePulseId: null },
    ],
  });

  console.log(`\nFound ${complaints.length} complaints to backfill CarePulse IDs.`);
  let updatedComplaints = 0;

  for (const comp of complaints) {
    let changed = false;
    if (!comp.reporterCarePulseId && comp.reporterId) {
      const reporter = await User.findById(comp.reporterId).select('carePulseId').lean();
      if (reporter?.carePulseId) {
        comp.reporterCarePulseId = reporter.carePulseId;
        changed = true;
      }
    }

    if (!comp.reportedUserCarePulseId && comp.reportedUserId) {
      const reported = await User.findById(comp.reportedUserId).select('carePulseId').lean();
      if (reported?.carePulseId) {
        comp.reportedUserCarePulseId = reported.carePulseId;
        changed = true;
      }
    }

    if (changed) {
      await comp.save();
      updatedComplaints++;
    }
  }

  console.log(`✅ Successfully updated ${updatedComplaints} complaints with CarePulse IDs.`);

  // 3. Migrate Bookings missing customerCarePulseId / providerCarePulseId
  const bookings = await Booking.find({
    $or: [
      { customerCarePulseId: { $exists: false } },
      { customerCarePulseId: null },
      { providerCarePulseId: { $exists: false } },
      { providerCarePulseId: null },
    ],
  });

  console.log(`\nFound ${bookings.length} bookings to backfill CarePulse IDs.`);
  let updatedBookings = 0;

  for (const bk of bookings) {
    let changed = false;
    if (!bk.customerCarePulseId && bk.customerId) {
      const cust = await User.findById(bk.customerId).select('carePulseId').lean();
      if (cust?.carePulseId) {
        bk.customerCarePulseId = cust.carePulseId;
        changed = true;
      }
    }

    if (!bk.providerCarePulseId && bk.providerId) {
      const prov = await User.findById(bk.providerId).select('carePulseId').lean();
      if (prov?.carePulseId) {
        bk.providerCarePulseId = prov.carePulseId;
        changed = true;
      }
    }

    if (changed) {
      await bk.save();
      updatedBookings++;
    }
  }

  console.log(`✅ Successfully updated ${updatedBookings} bookings with CarePulse IDs.`);

  console.log('\n================================================================');
  console.log('🎉 MIGRATION COMPLETED SUCCESSFULLY!');
  console.log('================================================================');
  await mongoose.disconnect();
}

runMigration().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
