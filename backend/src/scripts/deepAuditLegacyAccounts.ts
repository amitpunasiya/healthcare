import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function runDeepAudit() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthcare_marketplace';
  await mongoose.connect(mongoUri);

  const db = mongoose.connection.db!;
  const usersCollection = db.collection('users');
  const otpCollection = db.collection('authotps');
  const bookingsCollection = db.collection('bookings');
  const paymentsCollection = db.collection('payments');
  const settlementsCollection = db.collection('settlements');
  const documentsCollection = db.collection('documents');

  const users = await usersCollection.find({}).toArray();
  const otps = await otpCollection.find({}).toArray();

  console.log('====================================================');
  console.log(`TOTAL ACCOUNTS AUDITED: ${users.length}`);
  console.log(`TOTAL OTP RECORDS IN DB: ${otps.length}`);
  console.log('====================================================\n');

  // Check indexes
  const indexes = await usersCollection.indexes();
  console.log('--- CURRENT MONGO INDEXES ON "users" ---');
  for (const idx of indexes) {
    console.log(JSON.stringify(idx));
  }
  console.log('----------------------------------------\n');

  let markedVerifiedNoOtp = 0;
  let legacyWithDuplicatePhone = 0;
  let legacyWithBookings = 0;
  let legacyWithPayments = 0;
  let legacyWithSettlements = 0;
  let legacyWithDocuments = 0;

  const phoneCountMap = new Map<string, number>();
  for (const u of users) {
    const p = (u.phone || '').trim().replace(/\D/g, '');
    if (p) {
      phoneCountMap.set(p, (phoneCountMap.get(p) || 0) + 1);
    }
  }

  const accountsAuditDetails: any[] = [];

  for (const u of users) {
    const p = (u.phone || '').trim().replace(/\D/g, '');
    const cleanPhone = p.length > 10 ? p.slice(-10) : p;
    const cleanEmail = (u.email || '').trim().toLowerCase();

    // Check if there is actual OTP verification evidence in authotps
    const phoneOtpEvidence = otps.find(o => o.identifier === cleanPhone && o.verified === true);
    const emailOtpEvidence = otps.find(o => o.identifier === cleanEmail && o.verified === true);

    const hasPhoneEvidence = Boolean(phoneOtpEvidence);
    const hasEmailEvidence = Boolean(emailOtpEvidence);

    const hasDuplicatePhone = Boolean(cleanPhone && (phoneCountMap.get(cleanPhone) || 0) > 1);

    // Associated data
    const bookingCount = await bookingsCollection.countDocuments({
      $or: [{ customerId: u._id }, { providerId: u._id }, { 'labBookingDetails.labId': u._id }]
    });
    const paymentCount = await paymentsCollection.countDocuments({
      $or: [{ customerId: u._id }, { providerId: u._id }]
    });
    const settlementCount = await settlementsCollection.countDocuments({
      $or: [{ providerId: u._id }, { clinicId: u._id }, { labId: u._id }]
    });
    const docCount = await documentsCollection.countDocuments({ userId: u._id });

    if (bookingCount > 0) legacyWithBookings++;
    if (paymentCount > 0) legacyWithPayments++;
    if (settlementCount > 0) legacyWithSettlements++;
    if (docCount > 0) legacyWithDocuments++;

    const isMarkedVerifiedWithoutEvidence =
      (u.isPhoneVerified && !hasPhoneEvidence) ||
      (u.isEmailVerified && !hasEmailEvidence);

    if (isMarkedVerifiedWithoutEvidence) {
      markedVerifiedNoOtp++;
    }

    if (hasDuplicatePhone) {
      legacyWithDuplicatePhone++;
    }

    accountsAuditDetails.push({
      id: u._id.toString(),
      carePulseId: u.carePulseId,
      email: u.email,
      phone: u.phone,
      role: u.role,
      isPhoneVerified: u.isPhoneVerified,
      isEmailVerified: u.isEmailVerified,
      hasPhoneEvidence,
      hasEmailEvidence,
      hasDuplicatePhone,
      isMarkedVerifiedWithoutEvidence,
      associated: {
        bookings: bookingCount,
        payments: paymentCount,
        settlements: settlementCount,
        documents: docCount
      }
    });
  }

  console.log(`[AUDIT FINDING 1] Accounts marked isPhoneVerified/isEmailVerified without verification evidence: ${markedVerifiedNoOtp} / ${users.length}`);
  console.log(`[AUDIT FINDING 2] Accounts belonging to duplicate phone groups: ${legacyWithDuplicatePhone}`);
  console.log(`[AUDIT FINDING 3] Accounts with active bookings: ${legacyWithBookings}`);
  console.log(`[AUDIT FINDING 4] Accounts with payment records: ${legacyWithPayments}`);
  console.log(`[AUDIT FINDING 5] Accounts with settlements: ${legacyWithSettlements}`);
  console.log(`[AUDIT FINDING 6] Accounts with attached documents: ${legacyWithDocuments}\n`);

  await mongoose.disconnect();
}

runDeepAudit().catch(err => {
  console.error(err);
  process.exit(1);
});
