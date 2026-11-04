import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function auditAccounts() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  await mongoose.connect(mongoUri);

  const users = await mongoose.connection.collection('users').find({}).toArray();
  console.log(`Total accounts in database: ${users.length}`);

  const emailMap = new Map<string, any[]>();
  const phoneMap = new Map<string, any[]>();
  const missingPhone: any[] = [];
  const missingEmail: any[] = [];
  const nonGmail: any[] = [];

  for (const u of users) {
    // Normalizing phone
    const cleanPhone = (u.phone || '').trim().replace(/^\+91/, '').replace(/\D/g, '');
    const cleanEmail = (u.email || '').trim().toLowerCase();

    if (!cleanPhone) {
      missingPhone.push(u);
    } else {
      if (!phoneMap.has(cleanPhone)) phoneMap.set(cleanPhone, []);
      phoneMap.get(cleanPhone)!.push(u);
    }

    if (!cleanEmail) {
      missingEmail.push(u);
    } else {
      if (!emailMap.has(cleanEmail)) emailMap.set(cleanEmail, []);
      emailMap.get(cleanEmail)!.push(u);
      if (!cleanEmail.endsWith('@gmail.com') && !cleanEmail.endsWith('@googlemail.com')) {
        nonGmail.push(u);
      }
    }
  }

  console.log('\n--- AUDIT SUMMARY ---');
  console.log(`Accounts with missing phone: ${missingPhone.length}`);
  console.log(`Accounts with missing email: ${missingEmail.length}`);

  let duplicatePhones = 0;
  for (const [phone, list] of phoneMap.entries()) {
    if (list.length > 1) {
      duplicatePhones++;
      console.log(`Duplicate phone ${phone} found in ${list.length} accounts:`, list.map(x => `${x._id} (${x.email}, ${x.role})`));
    }
  }
  console.log(`Unique duplicate phone groups: ${duplicatePhones}`);

  let duplicateEmails = 0;
  for (const [email, list] of emailMap.entries()) {
    if (list.length > 1) {
      duplicateEmails++;
      console.log(`Duplicate email ${email} found in ${list.length} accounts:`, list.map(x => `${x._id} (${x.phone}, ${x.role})`));
    }
  }
  console.log(`Unique duplicate email groups: ${duplicateEmails}`);
  console.log(`Existing accounts with non-gmail addresses: ${nonGmail.length} (must be preserved!)`);

  await mongoose.disconnect();
}

auditAccounts();
