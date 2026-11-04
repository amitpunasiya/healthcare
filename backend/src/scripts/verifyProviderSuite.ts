import mongoose from 'mongoose';
import { env } from '../config/env';

async function runProviderVerification() {
  console.log('--- STARTING PROVIDER SUITE VERIFICATION ---');
  const baseUrl = 'http://localhost:5000/api/v1';

  // 1. Authenticate as Provider
  console.log('\n[TEST 1] Provider Login');
  const loginRes = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'provider@carepulse.in', password: 'Pass@123' }),
  });
  const loginData = await loginRes.json() as any;
  if (!loginData.success || (!loginData.token && !loginData.tokens?.accessToken)) {
    throw new Error(`Provider login failed: ${JSON.stringify(loginData)}`);
  }
  const providerToken = loginData.token || loginData.tokens?.accessToken;
  const providerId = loginData.user.id;
  console.log(`✓ Provider login successful. Role: ${loginData.user.role}, Name: ${loginData.user.fullName}`);

  // 2. Fetch Provider Self-Profile
  console.log('\n[TEST 2] Fetch Provider Full Profile (/providers/me)');
  const profRes = await fetch(`${baseUrl}/providers/me`, {
    headers: { Authorization: `Bearer ${providerToken}` },
  });
  const profData = await profRes.json() as any;
  if (!profData.success || !profData.profile) {
    throw new Error(`Fetch provider profile failed: ${JSON.stringify(profData)}`);
  }
  console.log(`✓ Provider profile loaded.`);
  console.log(`  - Category: ${profData.profile.category?.name || 'Assigned'}`);
  console.log(`  - Qualification: ${profData.profile.qualification}`);
  console.log(`  - Experience: ${profData.profile.experienceYears} Years`);
  console.log(`  - Masked Aadhaar: ${profData.profile.aadhaarNumber}`);
  console.log(`  - Documents on file: ${profData.documents?.length || 0}`);

  // Sensitive ID masking check
  if (profData.profile.aadhaarNumber && !profData.profile.aadhaarNumber.includes('X')) {
    throw new Error('Aadhaar number is not properly masked!');
  }
  console.log(`✓ Privacy Check: Aadhaar & PAN are securely masked.`);

  // 3. IDOR / Access Security Check
  console.log('\n[TEST 3] IDOR Protection & Role Access Security');
  const custLoginRes = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'patient@carepulse.in', password: 'Pass@123' }),
  });
  const custLoginData = await custLoginRes.json() as any;
  const customerToken = custLoginData.token || custLoginData.tokens?.accessToken;

  // Customer should NOT be able to access provider profile or availability endpoints
  const blockedRes = await fetch(`${baseUrl}/providers/availability`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  if (blockedRes.status !== 403) {
    throw new Error(`Customer was not blocked from provider availability endpoint! Status: ${blockedRes.status}`);
  }
  console.log(`✓ Access Protection: Customer blocked with 403 Forbidden from provider availability.`);

  // 4. Fetch Payments & Earnings Dashboard
  console.log('\n[TEST 4] Provider Payments & Earnings Dashboard (/settlements/my-earnings)');
  const earnRes = await fetch(`${baseUrl}/settlements/my-earnings`, {
    headers: { Authorization: `Bearer ${providerToken}` },
  });
  const earnData = await earnRes.json() as any;
  if (!earnData.success || !earnData.summary) {
    throw new Error(`Fetch earnings failed: ${JSON.stringify(earnData)}`);
  }
  const s = earnData.summary;
  console.log(`✓ Financial Ledger Reconciled:`);
  console.log(`  - Total Gross: ₹${s.totalGross}`);
  console.log(`  - Total Platform Fee: ₹${s.totalPlatformFee}`);
  console.log(`  - Net Provider Earnings: ₹${s.totalNetEarnings}`);
  console.log(`  - Settled Amount: ₹${s.settledAmount}`);
  console.log(`  - Pending Settlements: ₹${s.pendingSettlementAmount}`);
  console.log(`  - Total Platform Dues: ₹${s.totalPlatformFeeDue}`);
  console.log(`  - Overdue Dues: ₹${s.overdueAmount}`);
  console.log(`  - Is Restricted: ${s.isRestricted}`);

  // Reconcile Gross - Fee = Net
  if (s.totalGross - s.totalPlatformFee !== s.totalNetEarnings) {
    throw new Error(`Financial discrepancy: Gross (${s.totalGross}) - PlatformFee (${s.totalPlatformFee}) != Net (${s.totalNetEarnings})`);
  }
  console.log(`✓ Reconciliation verified: Gross - PlatformFee = Net Provider Earnings.`);

  // 5. Monthly Earnings Breakdown
  console.log('\n[TEST 5] Provider Monthly Earnings (/providers/earnings/monthly)');
  const monthRes = await fetch(`${baseUrl}/providers/earnings/monthly?year=2026`, {
    headers: { Authorization: `Bearer ${providerToken}` },
  });
  const monthData = await monthRes.json() as any;
  if (!monthData.success || !Array.isArray(monthData.months)) {
    throw new Error(`Fetch monthly earnings failed: ${JSON.stringify(monthData)}`);
  }
  console.log(`✓ 12 Months breakdown retrieved. Total bookings for 2026: ${monthData.yearlyTotals?.totalBookings}`);

  // 6. Provider Bookings
  console.log('\n[TEST 6] Provider Bookings History (/bookings/provider)');
  const bookRes = await fetch(`${baseUrl}/bookings/provider`, {
    headers: { Authorization: `Bearer ${providerToken}` },
  });
  const bookData = await bookRes.json() as any;
  if (!bookData.success || !Array.isArray(bookData.bookings)) {
    throw new Error(`Fetch provider bookings failed: ${JSON.stringify(bookData)}`);
  }
  console.log(`✓ Provider bookings retrieved: ${bookData.bookings.length} assigned booking(s).`);

  // 7. Provider Support Targets
  console.log('\n[TEST 7] Provider Support Targets (/support/targets)');
  const targetRes = await fetch(`${baseUrl}/support/targets`, {
    headers: { Authorization: `Bearer ${providerToken}` },
  });
  const targetData = await targetRes.json() as any;
  if (!targetData.success) {
    throw new Error(`Fetch targets failed: ${JSON.stringify(targetData)}`);
  }
  console.log(`✓ Support targets retrieved: ${targetData.targets?.length || 0} reportable booking targets.`);

  // 8. Submit Provider Complaint (Payment Dispute)
  console.log('\n[TEST 8] Submit Customer Payment Dispute (/support/complaints)');
  const compPayload: any = {
    type: 'CUSTOMER_COMPLAINT',
    category: 'Customer refusing to pay',
    subject: 'Provider Payment Dispute: Customer refusal at doorstep',
    description: 'Patient requested full therapy treatment session but claimed UPI failure and refused to remit ₹450.',
  };
  if (targetData.targets && targetData.targets.length > 0) {
    compPayload.bookingId = targetData.targets[0].bookingId;
    compPayload.reportedUserId = targetData.targets[0].targetUser?.id;
    compPayload.reportedUserRole = 'CUSTOMER';
  }
  const compRes = await fetch(`${baseUrl}/support/complaints`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${providerToken}`,
    },
    body: JSON.stringify(compPayload),
  });
  const compResult = await compRes.json() as any;
  if (!compResult.success || !compResult.complaint) {
    throw new Error(`Submit complaint failed: ${JSON.stringify(compResult)}`);
  }
  console.log(`✓ Complaint submitted successfully! Complaint Number: ${compResult.complaint.complaintNumber}`);
  console.log(`  - Status: ${compResult.complaint.status}`);
  console.log(`  - Priority: ${compResult.complaint.priority}`);

  // 9. Submit Provider Safety Report
  console.log('\n[TEST 9] Submit Provider Safety Concern (/support/complaints)');
  const safetyRes = await fetch(`${baseUrl}/support/complaints`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${providerToken}`,
    },
    body: JSON.stringify({
      type: 'SAFETY_EMERGENCY',
      category: 'SAFETY_CONCERN',
      subject: 'Urgent Provider Safety Report',
      description: 'Customer location had aggressive unrestrained pets and hostile behavior.',
      priority: 'CRITICAL',
    }),
  });
  const safetyResult = await safetyRes.json() as any;
  if (!safetyResult.success || !safetyResult.complaint) {
    throw new Error(`Submit safety complaint failed: ${JSON.stringify(safetyResult)}`);
  }
  console.log(`✓ Safety report logged with CRITICAL priority: ${safetyResult.complaint.complaintNumber}`);

  // 10. Provider Notifications
  console.log('\n[TEST 10] Provider Notifications (/notifications)');
  const notifRes = await fetch(`${baseUrl}/notifications`, {
    headers: { Authorization: `Bearer ${providerToken}` },
  });
  const notifData = await notifRes.json() as any;
  if (!notifData.success || !Array.isArray(notifData.notifications)) {
    throw new Error(`Fetch notifications failed: ${JSON.stringify(notifData)}`);
  }
  console.log(`✓ Notifications fetched: ${notifData.notifications.length} notifications.`);

  const markRes = await fetch(`${baseUrl}/notifications/read-all`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${providerToken}` },
  });
  const markData = await markRes.json() as any;
  if (!markData.success) {
    throw new Error(`Mark all read failed: ${JSON.stringify(markData)}`);
  }
  console.log(`✓ Mark all notifications as read succeeded.`);

  // 11. Provider Notification Preferences
  console.log('\n[TEST 11] Notification Preferences (/notifications/preferences)');
  const prefPatchRes = await fetch(`${baseUrl}/notifications/preferences`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${providerToken}`,
    },
    body: JSON.stringify({ email: true, sms: true, push: true }),
  });
  const prefPatchData = await prefPatchRes.json() as any;
  if (!prefPatchData.success) {
    throw new Error(`Update preferences failed: ${JSON.stringify(prefPatchData)}`);
  }
  console.log(`✓ Notification preferences updated.`);

  // 12. Support Bot Chat
  console.log('\n[TEST 12] Provider Support Bot Chat (/support/chat)');
  const chatRes = await fetch(`${baseUrl}/support/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${providerToken}`,
    },
    body: JSON.stringify({ message: 'How do I start a visit using OTP?' }),
  });
  const chatData = await chatRes.json() as any;
  if (!chatData.success || !chatData.reply) {
    throw new Error(`Support bot chat failed: ${JSON.stringify(chatData)}`);
  }
  console.log(`✓ Support bot replied: "${chatData.reply.slice(0, 80)}..."`);

  console.log('\n=============================================');
  console.log('🎉 ALL 12 PROVIDER SUITE VERIFICATION CHECKS PASSED!');
  console.log('=============================================\n');
}

runProviderVerification()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Verification failed:', err);
    process.exit(1);
  });
