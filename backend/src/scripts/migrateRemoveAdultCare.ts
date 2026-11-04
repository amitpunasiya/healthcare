import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { env } from '../config/env';
import ServiceCategory from '../models/ServiceCategory';
import Service from '../models/Service';
import ProviderProfile from '../models/ProviderProfile';
import Booking from '../models/Booking';

async function migrate() {
  console.log('Connecting to MongoDB Atlas...');
  await mongoose.connect(env.MONGODB_URI);
  console.log('Connected to DB successfully.');

  // 1. Locate canonical Elder Care category
  let elderCareCat = await ServiceCategory.findOne({ slug: 'elder-care' });
  if (!elderCareCat) {
    elderCareCat = await ServiceCategory.findOne({ name: 'Elder Care' });
  }

  if (!elderCareCat) {
    console.log('Creating canonical Elder Care category...');
    elderCareCat = await ServiceCategory.create({
      name: 'Elder Care',
      slug: 'elder-care',
      description: 'Compassionate senior care, geriatric nursing, daily living assistance, and companion care.',
      iconName: 'UserCheck',
      displayOrder: 3,
      isActive: true,
    });
  } else {
    elderCareCat.name = 'Elder Care';
    elderCareCat.slug = 'elder-care';
    elderCareCat.isActive = true;
    elderCareCat.displayOrder = 3;
    await elderCareCat.save();
  }

  const canonicalElderCareId = elderCareCat._id;
  console.log('Canonical Elder Care ID:', canonicalElderCareId.toString());

  // 2. Identify all Adult Care categories
  const adultCats = await ServiceCategory.find({
    $or: [{ slug: /adult/i }, { name: /adult/i }],
  });
  const adultCatIds = adultCats.map((c) => c._id);
  console.log(`Found ${adultCats.length} Adult Care categories.`);

  // 3. Backup affected data before modifications
  const backupDir = path.resolve(__dirname, '../../backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const affectedProviders = await ProviderProfile.find({
    $or: [
      { category: { $in: adultCatIds } },
      { categoryId: { $in: adultCatIds } },
    ],
  });

  const affectedServices = await Service.find({
    categoryId: { $in: adultCatIds },
  });

  const affectedBookings = await Booking.find({
    $or: [
      { serviceCategoryId: { $in: adultCatIds } },
      { categoryId: { $in: adultCatIds } },
    ],
  });

  const backupData = {
    timestamp: new Date().toISOString(),
    adultCategories: adultCats,
    affectedProviders,
    affectedServices,
    affectedBookings,
  };

  const backupFile = path.join(backupDir, `backup_adult_care_${Date.now()}.json`);
  fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2));
  console.log(`Saved backup to ${backupFile}`);

  // 4. Migrate Providers: Re-point category to canonical Elder Care
  if (affectedProviders.length > 0) {
    const provUpdateResult = await ProviderProfile.updateMany(
      {
        $or: [
          { category: { $in: adultCatIds } },
          { categoryId: { $in: adultCatIds } },
        ],
      },
      {
        $set: { category: canonicalElderCareId },
      }
    );
    console.log(`Migrated ${provUpdateResult.modifiedCount} providers to Elder Care.`);
  } else {
    console.log('No providers required migration.');
  }

  // 5. Migrate Bookings (if any)
  if (affectedBookings.length > 0) {
    const bookUpdateResult = await Booking.updateMany(
      {
        $or: [
          { serviceCategoryId: { $in: adultCatIds } },
          { categoryId: { $in: adultCatIds } },
        ],
      },
      {
        $set: { serviceCategoryId: canonicalElderCareId },
      }
    );
    console.log(`Migrated ${bookUpdateResult.modifiedCount} bookings to Elder Care.`);
  }

  // 6. Delete duplicate test services under Adult Care
  const serviceDeleteResult = await Service.deleteMany({
    categoryId: { $in: adultCatIds },
  });
  console.log(`Removed ${serviceDeleteResult.deletedCount} obsolete Adult Care services.`);

  // 7. Remove obsolete Adult Care category documents
  const catDeleteResult = await ServiceCategory.deleteMany({
    _id: { $in: adultCatIds },
  });
  console.log(`Removed ${catDeleteResult.deletedCount} Adult Care categories.`);

  // 8. Verify the exactly four valid categories
  const activeCats = await ServiceCategory.find({ isActive: true }).sort({ displayOrder: 1 });
  console.log('\n=== CURRENT ACTIVE CATEGORIES ===');
  for (const c of activeCats) {
    console.log(`- ${c.name} (slug: ${c.slug}, id: ${c._id.toString()})`);
  }

  await mongoose.disconnect();
  console.log('\nMigration completed successfully.');
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
