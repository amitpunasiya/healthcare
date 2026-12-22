import { PolicyAudience, PrismaClient } from '@prisma/client';

const DEFAULT_POLICIES = [
  {
    audience: PolicyAudience.CUSTOMER,
    slug: 'customer-cancellation-policy',
    title: 'Patient Cancellation Policy',
    category: 'Bookings & Cancellations',
    icon: 'calendar-x',
    summary: 'Free cancellation before provider acceptance; arrival-locked protection thereafter.',
    content:
      'Patients can cancel any booking free of charge before a healthcare professional accepts it. Once accepted, standard notice-window rules apply until the professional arrives at the location. Normal cancellation is disabled once the professional arrives or service begins, without limiting dispute rights.',
    bulletPoints: [
      'Free cancellation before provider acceptance.',
      'Cancellation permitted until provider marks arrival.',
      'Non-arrival or misconduct disputes remain protected even after arrival.',
    ],
    order: 1,
    version: '1.0',
  },
  {
    audience: PolicyAudience.CUSTOMER,
    slug: 'customer-refund-policy',
    title: 'Patient Refund Policy',
    category: 'Payments & Refunds',
    icon: 'wallet',
    summary: 'Refund eligibility depends on booking stage and verified cancellation reason.',
    content:
      'Eligible refunds for pre-acceptance or provider cancellations are credited 100% back to the original payment method within 3-5 business days. Partial refunds depend on lead time and verified service disputes.',
    bulletPoints: [
      '100% refund when cancelled before provider acceptance or cancelled by provider.',
      'Duplicate refund processing is strictly blocked.',
    ],
    order: 2,
    version: '1.0',
  },
  {
    audience: PolicyAudience.PROVIDER,
    slug: 'provider-settlement-commission-policy',
    title: 'Payment, Commission & Cash Settlement Policy',
    category: 'Payments & Settlements',
    icon: 'indian-rupee',
    summary: 'Providers must remit platform commission on cash bookings within 24 hours.',
    content:
      'For cash bookings collected directly from patients, the platform commission portion becomes due immediately upon completion and must be submitted within 24 hours. Accounts with overdue settlements are automatically restricted from accepting new bookings until dues are settled and verified.',
    bulletPoints: [
      '24-hour remittance window for collected cash bookings.',
      'Booking acceptance is paused when overdue settlements exist.',
    ],
    order: 1,
    version: '1.0',
  },
  {
    audience: PolicyAudience.PROVIDER,
    slug: 'provider-conduct-otp-policy',
    title: 'OTP Verification & Service Completion Policy',
    category: 'Service Operations',
    icon: 'shield-check',
    summary: 'Verify 4-digit customer OTP on arrival to start care; never collect unauthorized charges.',
    content:
      'Healthcare professionals must verify the patient 4-digit start OTP before commencing any home visit session. Marking completion falsely or collecting unauthorized charges violates Vitlojas Terms.',
    bulletPoints: [
      'Verify 4-digit start OTP upon arrival.',
      'Only assigned and verified staff may conduct visits.',
    ],
    order: 2,
    version: '1.0',
  },
  {
    audience: PolicyAudience.LAB,
    slug: 'lab-sample-collection-policy',
    title: 'Home Sample Collection & Staff Verification Policy',
    category: 'Diagnostics & Safety',
    icon: 'flask-conical',
    summary: 'Only verified phlebotomists (max 10 active) may be assigned to blood sample bookings.',
    content:
      'Diagnostic centres are responsible for sample integrity, digital report accuracy, and ensuring only active verified employees are dispatched for home blood sample collection. Visits follow the ₹350 free-visit threshold.',
    bulletPoints: [
      'Maximum 10 active phlebotomist staff per centre.',
      'Free home collection on orders strictly above ₹350 (> ₹350); visiting charge applies at ₹350 and below (<= ₹350).',
    ],
    order: 1,
    version: '1.0',
  },
];

export async function ensureDefaultPolicies(prisma: PrismaClient) {
  const existingTotal = await prisma.policy.count();
  if (existingTotal > 0) {
    return;
  }

  for (const p of DEFAULT_POLICIES) {
    const existing = await prisma.policy.findFirst({ where: { slug: p.slug } });
    if (!existing) {
      await prisma.policy.create({
        data: {
          ...p,
          effectiveDate: new Date(),
          lastUpdatedAt: new Date(),
          isActive: true,
        },
      });
    } else if (
      p.slug === 'lab-sample-collection-policy' &&
      Array.isArray(existing.bulletPoints) &&
      existing.bulletPoints.some((bp) => bp.includes('₹350 and above'))
    ) {
      await prisma.policy.update({
        where: { id: existing.id },
        data: { bulletPoints: p.bulletPoints, lastUpdatedAt: new Date() },
      });
    }
  }
}
