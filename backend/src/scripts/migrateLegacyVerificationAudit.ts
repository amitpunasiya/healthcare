import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function migrateLegacyVerificationAudit() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  await mongoose.connect(mongoUri);

  const db = mongoose.connection.db!;
  const usersCollection = db.collection('users');
  const otpCollection = db.collection('authotps');

  console.log('--- EXECUTING SAFE LEGACY VERIFICATION AUDIT & RECTIFICATION ---');

  const users = await usersCollection.find({}).toArray();
  const otps = await otpCollection.find({ verified: true }).toArray();

  const verifiedPhones = new Set(otps.filter(o => o.purpose === 'PHONE_REGISTRATION' || o.purpose === 'PHONE_LOGIN').map(o => o.identifier));
  const verifiedEmails = new Set(otps.filter(o => o.purpose === 'EMAIL_REGISTRATION').map(o => o.identifier));

  let rectCount = 0;
  for (const u of users) {
    const p = (u.phone || '').trim().replace(/\D/g, '');
    const cleanPhone = p.length > 10 ? p.slice(-10) : p;
    const cleanEmail = (u.email || '').trim().toLowerCase();

    const hasPhoneEvidence = cleanPhone && verifiedPhones.has(cleanPhone);
    const hasEmailEvidence = cleanEmail && verifiedEmails.has(cleanEmail);

    // If marked verified without evidence, safely set requiresVerification and reset flags
    if ((u.isPhoneVerified && !hasPhoneEvidence) || (u.isEmailVerified && !hasEmailEvidence)) {
      await usersCollection.updateOne(
        { _id: u._id },
        {
          $set: {
            isPhoneVerified: Boolean(hasPhoneEvidence),
            isEmailVerified: Boolean(hasEmailEvidence),
            isLegacyAccount: true,
            requiresVerification: true,
          }
        }
      );
      rectCount++;
    }
  }

  console.log(`Audited ${users.length} accounts. Safely updated ${rectCount} accounts to require verified authentication without deleting any account or linked data.`);

  // Now create the Partial Unique Index on phone
  console.log('\n--- CREATING/VERIFYING DATABASE-LEVEL UNIQUE INDEX ON PHONE ---');
  try {
    // Drop non-unique phone index if it exists
    const indexes = await usersCollection.indexes();
    const existingPhoneIndex = indexes.find(i => i.name === 'phone_1' && !i.unique);
    if (existingPhoneIndex) {
      console.log('Dropping non-unique phone_1 index...');
      await usersCollection.dropIndex('phone_1');
    }

    // Create partial unique index
    console.log('Creating unique partial index on { phone: 1 } where isPhoneVerified: true ...');
    await usersCollection.createIndex(
      { phone: 1 },
      {
        unique: true,
        background: true,
        partialFilterExpression: {
          isPhoneVerified: true,
          phone: { $type: 'string', $gt: '' },
        },
      }
    );
    console.log('✅ Partial unique index on phone successfully established in MongoDB!');
  } catch (err: any) {
    console.error('Error creating unique phone index:', err.message);
  }

  // Verify email unique index
  const indexesAfter = await usersCollection.indexes();
  console.log('\n--- VERIFIED MONGO INDEXES ON "users" ---');
  for (const idx of indexesAfter) {
    console.log(`• Index ${idx.name}: ${JSON.stringify(idx.key)} ${idx.unique ? '[UNIQUE]' : ''} ${idx.partialFilterExpression ? '[PARTIAL: ' + JSON.stringify(idx.partialFilterExpression) + ']' : ''}`);
  }

  await mongoose.disconnect();
}

migrateLegacyVerificationAudit().catch(err => {
  console.error(err);
  process.exit(1);
});
