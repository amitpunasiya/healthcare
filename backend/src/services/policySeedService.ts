import Policy, { PolicyAudience } from '../models/Policy';

interface SeedPolicyInput {
  audience: PolicyAudience;
  slug: string;
  title: string;
  category: string;
  icon: string;
  summary: string;
  content: string;
  bulletPoints: string[];
  order: number;
  version: string;
  effectiveDate: Date;
  requiresReacceptance: boolean;
}

const DEFAULT_EFFECTIVE_DATE = new Date('2026-01-01T00:00:00.000Z');

// ==========================================
// 1. CUSTOMER POLICIES (13 POLICIES)
// ==========================================
export const DEFAULT_PATIENT_POLICIES: SeedPolicyInput[] = [
  {
    audience: 'PATIENT',
    slug: 'terms-and-conditions',
    title: 'Patient Terms & Conditions',
    category: 'LEGAL',
    icon: 'file-text',
    summary: 'Platform terms governing Vitlojas bookings, verified healthcare professionals, and acceptable patient conduct.',
    content:
      'By creating an account or booking a healthcare service on Vitlojas, you agree to use the platform lawfully and adhere to these clear service terms.',
    bulletPoints: [
      'Vitlojas connects patients with independently verified healthcare providers, clinics, and diagnostic laboratories.',
      'Vitlojas is designed for planned and home healthcare visits — in medical emergencies, contact emergency hospital services immediately.',
      'Accounts must belong to real individuals with valid Indian mobile numbers; abusive or fraudulent usage leads to immediate restriction.',
      'Policy updates display their Effective Date and may prompt confirmation before proceeding with bookings.',
    ],
    order: 1,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'booking-policy',
    title: 'Booking Policy',
    category: 'BOOKING',
    icon: 'calendar',
    summary: 'Clear guidelines on appointment scheduling, time slot confirmation, and verified provider matching.',
    content:
      'Vitlojas enables seamless booking for Physiotherapy, Occupational Therapy, Elder Care, Nursing, and Diagnostic Blood Tests.',
    bulletPoints: [
      'Choose your preferred healthcare service, service mode (Home Visit or Clinic Visit), date, and time slot.',
      'Immediate booking confirmation is displayed once a matching verified professional accepts your appointment.',
      'For home visits, provide an accurate address with flat/house number and nearby landmark for timely arrival.',
      'Special instructions (mobility needs, fasting status, medical history) can be provided during checkout.',
    ],
    order: 2,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'home-visit-policy',
    title: 'Home Visit Policy',
    category: 'HOME_VISIT',
    icon: 'home',
    summary: 'Guidelines for smooth, safe, and punctual in-home healthcare visits and sample collection.',
    content:
      'Vitlojas brings verified healthcare professionals safely to your doorstep. Following simple home visit guidelines ensures timely, comfortable care.',
    bulletPoints: [
      'Provide an accurate complete address, flat number, landmark, and active phone number when booking.',
      'Before the visit begins, verify the provider’s name and verified profile photo displayed on your Booking Details screen.',
      'Share the Start Service OTP only when the healthcare professional has physically arrived and you are ready to begin.',
      'Ensure a clean, safe, well-lit space for the medical service or blood sample collection.',
    ],
    order: 3,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'cancellation-policy',
    title: 'Cancellation Policy',
    category: 'CANCELLATION',
    icon: 'x-circle',
    summary: 'Free cancellation before provider acceptance, clear charges after acceptance, and full protection if a provider does not arrive.',
    content:
      'Vitlojas believes cancellation rules should be fair, transparent, and easy to understand for every patient. You always know your exact cancellation charges and refund eligibility before confirming a cancellation.',
    bulletPoints: [
      'Before Provider Acceptance: You can cancel your booking anytime before a healthcare provider accepts it with ₹0 cancellation charges.',
      'After Provider Acceptance: Once a provider accepts your booking, cancellation charges may apply based on how close the request is to your scheduled appointment time. Exact charges are displayed before you confirm cancellation.',
      'Until Provider Arrival: You retain the ability to request cancellation right up until the healthcare provider actually arrives at your registered service location.',
      'After Provider Arrives: Once the provider has arrived at your location, normal self-cancellation is disabled to protect committed visit time.',
      'After Service Starts: Once the healthcare service session has started (OTP verified / In Progress), normal cancellation is not permitted.',
      'Provider Non-Arrival Protection: If a provider fails to arrive at your location, you always retain the full right to raise a complaint, report non-arrival, and request a 100% refund.',
    ],
    order: 4,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'refund-policy',
    title: 'Refund Policy',
    category: 'REFUND',
    icon: 'refresh-cw',
    summary: 'Clear refund eligibility based on booking status, cancellation timing, and verified service disputes.',
    content:
      'All eligible refunds for prepaid online bookings are processed securely back to your original payment method. Refund eligibility depends on your actual booking status and cancellation reason at the time of request.',
    bulletPoints: [
      '100% Full Refund: Applies automatically if you cancel before provider acceptance, if the provider cancels, or if a provider fails to arrive.',
      'Scheduled Window Refunds: After provider acceptance, cancellations made more than 24 hours before the slot qualify for 100% refund; 12–24 hours prior qualify for 80% refund; under 12 hours prior qualify for 50% refund.',
      'Dispute & Non-Arrival Refunds: Even if a booking cannot be normally cancelled after arrival or start, you can raise a complaint for non-arrival or incomplete service to receive a reviewed refund.',
      'Processing Time: Approved refunds are initiated promptly and typically credit to your original UPI, card, or bank account within 3–5 business days.',
      'Locked Policy Terms: The cancellation and refund policy version active at the time of your booking confirmation remains locked for that booking.',
    ],
    order: 5,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'payment-policy',
    title: 'Payment Policy',
    category: 'PAYMENT',
    icon: 'credit-card',
    summary: 'Transparent upfront pricing, digital payments, cash payment receipts, and zero hidden charges.',
    content:
      'Every Vitlojas service displays a clear price breakdown before you confirm your booking, including consultation or service fees, home visit charges (if any), and applicable discounts.',
    bulletPoints: [
      'Supported payment methods include UPI, debit/credit cards, net banking, and cash/pay-after-service where enabled.',
      'Pay only the official total shown inside your Vitlojas app or website booking summary — never pay unverified extra charges.',
      'Digital invoices and payment receipts are automatically saved under your Booking History.',
      'Promotional coupon discounts apply strictly according to coupon eligibility and are reflected before checkout.',
    ],
    order: 6,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'rescheduling-policy',
    title: 'Rescheduling Policy',
    category: 'BOOKING',
    icon: 'calendar',
    summary: 'How and when you can change your appointment date or time slot without losing your booking.',
    content:
      'Plans can change, especially when managing health care for yourself or family members. Vitlojas allows convenient appointment rescheduling prior to service arrival.',
    bulletPoints: [
      'You can request a new date or time slot from your Booking Details page before the provider arrives or starts the session.',
      'Rescheduling requested well in advance (at least 4 hours before the slot) is completely free of charge.',
      'Rescheduling is subject to provider availability for the newly chosen date and time slot.',
      'If your assigned provider is unavailable for the new slot, Vitlojas will help match another verified healthcare professional or let you cancel with applicable refund rules.',
    ],
    order: 7,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'no-show-policy',
    title: 'No-Show Policy',
    category: 'CANCELLATION',
    icon: 'clock',
    summary: 'What happens if the patient is unavailable or unreachable after the provider arrives at the scheduled address.',
    content:
      'When a healthcare provider travels to your registered address for an accepted booking, they dedicate travel and clinical time exclusively to your appointment.',
    bulletPoints: [
      'Providers will attempt to contact you by phone and wait for a reasonable grace period (15 minutes) upon reaching your registered location.',
      'If the patient is unavailable, unreachable, or denies entry after arrival without prior cancellation, the booking may be marked as a Patient No-Show.',
      'A No-Show fee or reduced refund may apply for confirmed visits where the provider legitimately arrived on time.',
      'If you believe a No-Show was marked inaccurately, you can contest it immediately through Complaints & Disputes.',
    ],
    order: 8,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'patient-responsibilities',
    title: 'Patient Responsibilities',
    category: 'RESPONSIBILITIES',
    icon: 'user-check',
    summary: 'Patient commitments for accurate health information, respectful conduct, and timely communication.',
    content:
      'Great healthcare is a partnership built on mutual trust and respect between patients, families, and healthcare professionals.',
    bulletPoints: [
      'Share accurate patient details, allergies, medical history, and fasting status (for lab tests) so care is safe and effective.',
      'Treat all visiting doctors, nurses, physiotherapists, and phlebotomists with dignity and courtesy.',
      'Keep your phone reachable around the appointment window so the provider can confirm arrival directions.',
      'Never ask a provider to perform services outside their verified clinical scope or outside the booked service.',
    ],
    order: 9,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'safety-policy',
    title: 'Safety Policy',
    category: 'SAFETY',
    icon: 'shield',
    summary: 'Verification checks, hygiene protocols, OTP-protected visits, and emergency escalation for patient safety.',
    content:
      'Patient safety is our highest priority at Vitlojas. Every service workflow is engineered with identity verification, hygiene standards, and live booking traceability.',
    bulletPoints: [
      'All providers and phlebotomists undergo government ID and professional qualification verification before activation.',
      'Gender preference matching is available for home visits where supported, ensuring comfort for female, male, and child patients.',
      'Verified professional photos and Start Service OTPs ensure you always know who is entering your home.',
      'If you ever feel unsafe or notice hygiene/conduct violations, report it immediately via Help & Support for priority intervention.',
    ],
    order: 10,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'complaints-and-disputes-policy',
    title: 'Complaints & Dispute Resolution',
    category: 'DISPUTES',
    icon: 'message-square',
    summary: 'Fast, fair resolution for provider non-arrival, billing concerns, service quality issues, and refund disputes.',
    content:
      'If anything goes wrong with your booking — including provider non-arrival, unexpected delays, payment discrepancies, or service concerns — Vitlojas Support is committed to resolving it fairly.',
    bulletPoints: [
      'You can raise a complaint directly from your Booking Details screen or through Profile → Help & Support.',
      'Complaints regarding provider non-arrival or incomplete service are never blocked, even after an arrival status is recorded.',
      'Our resolution team reviews booking timestamps, OTP records, payment logs, and both parties’ statements transparently.',
      'Most complaints receive an initial response within 24 hours and complete refund/dispute resolution within 3–5 business days.',
    ],
    order: 11,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    category: 'LEGAL',
    icon: 'lock',
    summary: 'How Vitlojas collects, protects, and strictly limits access to your personal and medical information.',
    content:
      'Your health records, phone number, home address, and diagnostic reports are strictly confidential. Vitlojas safeguards your data with role-based access controls and encrypted transport.',
    bulletPoints: [
      'Your contact details and service address are shared only with the verified provider or diagnostic lab assigned to your active booking.',
      'Digital diagnostic reports and prescriptions are accessible only to you and authorized care personnel linked to your booking.',
      'Vitlojas never sells your personal health data to unauthorized third-party marketers.',
      'You may request profile updates or raise privacy inquiries anytime through Vitlojas Support.',
    ],
    order: 12,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PATIENT',
    slug: 'account-suspension-termination-policy',
    title: 'Account Suspension & Termination Policy',
    category: 'COMPLIANCE',
    icon: 'alert-triangle',
    summary: 'Conditions under which a customer account may be restricted, suspended, or terminated.',
    content:
      'Vitlojas maintains a secure, trusted community. In rare cases where platform terms are violated, account actions may be taken to protect clinicians and users.',
    bulletPoints: [
      'Severe abuse, threatening behaviour, or verbal harassment towards visiting healthcare professionals results in immediate account suspension.',
      'Repeated fraudulent bookings, fake emergency calls, or payment chargeback manipulation will trigger permanent deactivation.',
      'Suspended patients receive a written notice with specific reasons and can file an appeal via Help & Support within 14 days.',
      'Patients may request voluntary account closure and data deletion anytime via Profile → Delete Account.',
    ],
    order: 13,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
];

// ==========================================
// 2. PROVIDER POLICIES (17 POLICIES)
// ==========================================
export const DEFAULT_PROVIDER_POLICIES: SeedPolicyInput[] = [
  {
    audience: 'PROVIDER',
    slug: 'provider-terms-and-conditions',
    title: 'Provider Terms & Conditions',
    category: 'LEGAL',
    icon: 'file-text',
    summary: 'Contractual agreement governing healthcare professionals partnering with the Vitlojas platform.',
    content:
      'As a verified Vitlojas Healthcare Partner, you operate as an independent professional committed to delivering ethical, high-quality patient care.',
    bulletPoints: [
      'Healthcare professionals must maintain valid state/central clinical registrations and qualifications.',
      'Providers are independent service partners and not permanent payroll employees of Vitlojas.',
      'Partners must strictly adhere to Indian clinical guidelines, patient consent protocols, and professional ethics.',
      'Violations of statutory medical codes or platform terms may result in account termination and regulatory reporting.',
    ],
    order: 1,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'provider-responsibilities',
    title: 'Provider Responsibilities',
    category: 'RESPONSIBILITIES',
    icon: 'user-check',
    summary: 'Core duties including punctuality, clinical hygiene, patient assessment, and accurate recordkeeping.',
    content:
      'Patients entrust their health and home environment to you. Maintaining the highest clinical standards is foundational to your Vitlojas partnership.',
    bulletPoints: [
      'Arrive on time for every scheduled appointment and communicate proactive updates if unexpected travel delays occur.',
      'Carry sterilized diagnostic tools, sanitized therapy equipment, and clean clinical attire on every visit.',
      'Complete comprehensive physical or clinical assessments and explain therapeutic plans clearly to patients and caregivers.',
      'Record treatment notes, progress tracking, and session observations accurately in the Vitlojas app.',
    ],
    order: 2,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'booking-acceptance-policy',
    title: 'Booking Acceptance & Rejection',
    category: 'OPERATIONS',
    icon: 'check-circle',
    summary: 'Accept or reject bookings honestly — never accept appointments you cannot fulfill on time.',
    content:
      'Honest and timely booking responses build patient trust and keep the Vitlojas network dependable for everyone.',
    bulletPoints: [
      'Accept or reject incoming booking requests promptly based on your genuine real-time availability.',
      'Do NOT accept bookings that you cannot fulfill on time or for locations outside your serviceable travel range.',
      'Keep your Online/Offline status and weekly availability schedule accurately updated at all times.',
      'Never ask patients to cancel a Vitlojas booking to move it offline or bypass platform security.',
    ],
    order: 3,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'provider-cancellation-policy',
    title: 'Cancellation Policy',
    category: 'CANCELLATION',
    icon: 'x-circle',
    summary: 'Strict standards against last-minute cancellations after accepting a patient booking.',
    content:
      'Patients rely on your commitment once you accept a healthcare booking. Avoid cancelling confirmed appointments unless there is a genuine unavoidable emergency.',
    bulletPoints: [
      'Review patient location, service type, and appointment time carefully before accepting any booking.',
      'If an unavoidable emergency forces cancellation after acceptance, cancel promptly with an honest reason so Vitlojas can arrange alternative care.',
      'Provider-initiated cancellations trigger a 100% refund to the patient.',
      'Repeated or last-minute provider cancellations lower reliability metrics and may lead to temporary visibility reduction or account review.',
    ],
    order: 4,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'patient-no-show-policy',
    title: 'Patient No-Show Policy',
    category: 'OPERATIONS',
    icon: 'clock',
    summary: 'Proper procedure when a patient is unreachable after you arrive at their registered service address.',
    content:
      'Vitlojas respects your travel time and schedule. Follow the standard arrival verification steps if a patient is not available at the scheduled address.',
    bulletPoints: [
      'Arrive at the exact registered patient location shown in the booking details before marking arrival.',
      'Attempt at least two polite phone calls and wait a minimum 15-minute grace period at the address.',
      'Record arrival accurately in the app and report a genuine Patient No-Show through Vitlojas Support if the visit cannot proceed.',
      'Never falsely mark arrival or patient no-show when you have not physically reached the registered address.',
    ],
    order: 5,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'service-completion-policy',
    title: 'Home Visit & Service Completion',
    category: 'OPERATIONS',
    icon: 'clipboard',
    summary: 'Mandatory arrival verification, full duration fulfillment, and closing bookings with patient consent.',
    content:
      'Accurate session tracking protects both the patient and your verified earnings record.',
    bulletPoints: [
      'Always collect and verify the patient’s Start Service OTP upon arrival before beginning the session.',
      'Do NOT mark a service as completed before the clinical visit or sample collection is genuinely finished.',
      'Complete all promised care steps, post-visit guidance, or sample labeling accurately before closing the booking.',
      'Premature or false completion marking is treated as a serious compliance violation and triggers automatic review.',
    ],
    order: 6,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'otp-verification-policy',
    title: 'OTP Verification Policy',
    category: 'SECURITY',
    icon: 'shield',
    summary: 'Strict verification protocols using one-time passwords for visit start and completion authorization.',
    content:
      'OTPs are Vitlojas’s primary cryptographic proof of presence and service authorization. Circumventing OTP steps is strictly prohibited.',
    bulletPoints: [
      'Request the 4-digit or 6-digit Start Service OTP from the patient only when physically present at their location.',
      'Never ask a patient for their OTP over a phone call, WhatsApp, or prior to physical doorstep arrival.',
      'Entering an incorrect OTP repeatedly will lock session start and require Support assistance.',
      'OTP timestamps are recorded in the central audit log to verify on-time arrival and dispute claims.',
    ],
    order: 7,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'payment-and-settlement-policy',
    title: 'Payment & Settlement Policy',
    category: 'PAYMENT',
    icon: 'wallet',
    summary: 'Payout cycles, automated bank settlements, ledger transparency, and verified earnings breakdowns.',
    content:
      'Vitlojas displays your exact provider earning and applicable platform commission transparently for every service and completed booking.',
    bulletPoints: [
      'Net payouts equal the booking total minus the applicable Vitlojas platform fee shown in your dashboard.',
      'Online prepaid earnings are credited to your verified bank account / payout ledger on a weekly or bi-weekly settlement cycle.',
      'Maintain accurate bank account and IFSC details in your Provider Profile to prevent payout interruptions.',
      'Ledger breakdowns can be downloaded anytime from Provider Profile → Payments & Settlements.',
    ],
    order: 8,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'platform-commission-charges',
    title: 'Platform Commission & Charges',
    category: 'PAYMENT',
    icon: 'banknote',
    summary: 'Transparent breakdown of platform facilitation fees, service tiers, and tax compliance deductions.',
    content:
      'Vitlojas charges a competitive platform fee to maintain cloud infrastructure, marketing, customer support, and insurance coverage.',
    bulletPoints: [
      'Commission rates vary by service specialty and plan type (Home Visit, Clinic Session, or Recurring Packages).',
      'The exact commission rate is locked and visible in the booking card before you choose to accept the request.',
      'Applicable GST or statutory taxes on platform fees are detailed in your monthly GST invoices.',
      'Zero arbitrary deductions: every ledger adjustment corresponds to an identified booking or dispute.',
    ],
    order: 9,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'cash-collection-policy',
    title: 'Cash Collection Policy',
    category: 'PAYMENT',
    icon: 'credit-card',
    summary: 'Rules for collecting cash payments from patients and settling Vitlojas platform commission on time.',
    content:
      'For cash / pay-after-service bookings, providers collect the exact booking total from the patient and remit the Vitlojas platform commission within the settlement deadline.',
    bulletPoints: [
      'Collect only the exact booking total shown on the completed booking summary and mark cash collection truthfully.',
      'Follow Vitlojas payment and cash settlement rules — remit pending platform commission before the displayed settlement due date.',
      'Track pending cash settlements and payment history anytime inside Provider Profile → Payments & Settlements.',
      'Failure to settle overdue cash commission beyond the deadline may temporarily restrict new booking acceptance until cleared.',
    ],
    order: 10,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'refund-and-deduction-policy',
    title: 'Refund & Dispute Policy',
    category: 'REFUND',
    icon: 'refresh-cw',
    summary: 'How patient refunds, non-arrival adjustments, and verified dispute deductions are handled.',
    content:
      'When a booking is cancelled or disputed, payout adjustments follow clear, auditable rules so providers are treated fairly while patients remain protected.',
    bulletPoints: [
      'If a booking is cancelled by the provider or due to verified provider non-arrival, no payout is earned and the patient receives a full refund.',
      'If a verified service quality or overcharging dispute results in a patient refund, the corresponding adjustment is reflected transparently in your earnings ledger.',
      'If a patient cancels late after you accepted within policy deduction windows, applicable provider compensation is credited as per booking terms.',
      'Every deduction includes a booking reference and clear explanation in your Earnings & Settlement view.',
    ],
    order: 11,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'professional-conduct-policy',
    title: 'Professional Conduct Policy',
    category: 'CONDUCT',
    icon: 'award',
    summary: 'Clinical ethics, respectful communication, hygiene standards, and punctual patient care.',
    content:
      'Every Vitlojas partner represents trusted healthcare. Maintaining respectful, ethical, and hygienic professional conduct is mandatory during every patient interaction.',
    bulletPoints: [
      'Maintain polite, empathetic, and respectful behaviour with patients and family members at all times.',
      'Carry clean equipment, follow medical hygiene protocols, and present your verified identity clearly.',
      'Respect patient privacy and confidentiality — never share patient details or medical records outside authorized care.',
      'Deliver only services within your verified qualifications and clinical scope.',
    ],
    order: 12,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'home-visit-safety-policy',
    title: 'Safety Policy',
    category: 'SAFETY',
    icon: 'shield',
    summary: 'Safe arrival at the patient’s registered location, identity verification, and safety issue reporting.',
    content:
      'Provider safety during home visits is just as important as patient safety. Follow Vitlojas home-visit protocols on every appointment.',
    bulletPoints: [
      'Arrive only at the patient’s registered service location displayed inside the Vitlojas booking.',
      'Verify the Start Service OTP with the patient upon arrival before starting care.',
      'Never send an unverified or unregistered substitute to a patient’s home.',
      'If you ever encounter an unsafe environment or threatening behaviour, prioritize your safety, leave safely, and report the safety issue immediately to Vitlojas Support.',
    ],
    order: 13,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'document-verification-policy',
    title: 'Document Verification Policy',
    category: 'VERIFICATION',
    icon: 'file-check',
    summary: 'Mandatory identity, license, and qualification verification plus keeping all credentials up to date.',
    content:
      'Only verified healthcare professionals may accept patient bookings on Vitlojas. Keeping accurate, current credentials protects patients and maintains platform trust.',
    bulletPoints: [
      'Upload genuine, legible copies of government ID (Aadhaar/PAN), professional registration/license, degree/qualification certificates, and a clear verified profile photo.',
      'Keep your licenses, registrations, and contact details updated whenever they renew or change.',
      'Submitting forged, expired, or mismatched documents results in immediate rejection or permanent suspension.',
      'Profile photo updates require Admin verification so patients always see an authentic photo of their visiting clinician.',
    ],
    order: 14,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'online-offline-availability-policy',
    title: 'Online/Offline Availability Policy',
    category: 'OPERATIONS',
    icon: 'clock',
    summary: 'Guidelines for toggling live status, setting working hours, and preventing missed emergency requests.',
    content:
      'The Vitlojas matching algorithm routes patients only to active, responsive providers based on their live status.',
    bulletPoints: [
      'Toggle your status to ONLINE only when you are equipped, awake, and ready to accept bookings within your serviceable radius.',
      'Switch to OFFLINE whenever you are resting, traveling, attending another clinic, or unable to respond within 5 minutes.',
      'Repeatedly ignoring incoming booking requests while in ONLINE status damages your acceptance rating and visibility.',
      'Scheduled recurring appointments take priority even when your live instant status is temporarily OFFLINE.',
    ],
    order: 15,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'account-suspension-policy',
    title: 'Account Suspension & Termination',
    category: 'COMPLIANCE',
    icon: 'alert-triangle',
    summary: 'Violations that can lead to temporary suspension or permanent deactivation, and how appeals work.',
    content:
      'Vitlojas enforces fair compliance standards to safeguard patients and honest providers across the marketplace.',
    bulletPoints: [
      'Accounts may be paused or suspended for overdue cash commission settlements, expired credentials, repeated no-shows/cancellations, or verified misconduct.',
      'Severe violations — including fake service completion, safety breaches, document fraud, or harassment — may result in immediate permanent deactivation.',
      'Suspended providers are notified of the specific reason and required corrective steps where eligible.',
      'You may submit an appeal with supporting evidence through Vitlojas Support for fair Admin review.',
    ],
    order: 16,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'PROVIDER',
    slug: 'provider-privacy-data-protection',
    title: 'Privacy & Patient Data Protection',
    category: 'LEGAL',
    icon: 'lock',
    summary: 'Strict confidentiality of medical histories, contact details, home addresses, and health records.',
    content:
      'As a healthcare provider, safeguarding patient confidentiality is both a statutory requirement and a core Vitlojas commitment.',
    bulletPoints: [
      'Patient phone numbers and addresses are provided solely for the purpose of fulfilling the confirmed booking visit.',
      'Never save, duplicate, or share patient medical histories, contact numbers, or photos on personal social media or unapproved devices.',
      'Do not solicit patients for private offline visits bypassing Vitlojas safety and insurance tracking.',
      'Report any accidental data compromise or unauthorized data access request immediately to the Vitlojas Privacy Officer.',
    ],
    order: 17,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
];

// ==========================================
// 3. LAB OWNER POLICIES (17 POLICIES)
// ==========================================
export const DEFAULT_LAB_POLICIES: SeedPolicyInput[] = [
  {
    audience: 'LAB',
    slug: 'lab-owner-terms',
    title: 'Lab Owner Terms & Conditions',
    category: 'LEGAL',
    icon: 'file-text',
    summary: 'Commercial agreement governing pathology centres, diagnostic laboratories, and phlebotomist fleet operations on Vitlojas.',
    content:
      'Diagnostic laboratories partnering with Vitlojas agree to maintain certified laboratory standards, calibrated analyzers, and prompt sample processing.',
    bulletPoints: [
      'Laboratories must hold valid NABL, State Health Department, or Clinical Establishments Act certifications where applicable.',
      'The Lab Owner is legally responsible for sample processing accuracy, phlebotomist hygiene, and report validation.',
      'Only verified diagnostic tests approved in your Vitlojas lab profile may be offered to patients.',
      'Subcontracting sample testing to unauthorized third-party unaccredited centers without disclosure is strictly prohibited.',
    ],
    order: 1,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'diagnostic-centre-responsibilities',
    title: 'Diagnostic Centre Responsibilities',
    category: 'RESPONSIBILITIES',
    icon: 'user-check',
    summary: 'Core laboratory duties covering quality control, sterile collection vacutainers, and certified pathologist report signoffs.',
    content:
      'Accurate diagnosis saves lives. Diagnostic centres must uphold rigorous pre-analytical, analytical, and post-analytical standards.',
    bulletPoints: [
      'Maintain daily internal quality control (IQC) and equipment calibration logs for all automated biochemistry and hematology analyzers.',
      'Supply phlebotomists with unexpired, vacuum-sealed vacutainers, sterile single-use butterfly needles, alcohol swabs, and biohazard transport bags.',
      'Every diagnostic report must be signed off by a qualified MD Pathologist, Biochemist, or authorized medical officer.',
      'Retain reference sample aliquots for the standard regulatory duration in case repeat testing or clinical verification is required.',
    ],
    order: 2,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'home-sample-collection-policy',
    title: 'Home Sample Collection Policy',
    category: 'HOME_COLLECTION',
    icon: 'home',
    summary: 'Operating standards for scheduling, phlebotomist dispatch, cold chain temperature maintenance, and timely patient arrival.',
    content:
      'Home collection brings hospital-grade pathology to patients’ homes. Dispatching punctual, equipped phlebotomists is essential.',
    bulletPoints: [
      'Phlebotomists must arrive within the confirmed 30-minute booking time slot at the patient’s registered residence.',
      'Verify the patient’s identity and fasting status before drawing blood or collecting urine/swab samples.',
      'Use insulated cold boxes with frozen gel packs to preserve sample integrity at required temperatures (2°C–8°C) during transit.',
      'Deliver collected samples to the processing laboratory within the maximum 2-hour pre-analytical transport window.',
    ],
    order: 3,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'blood-sample-collection-guidelines',
    title: 'Blood Sample Collection Guidelines',
    category: 'CLINICAL',
    icon: 'clipboard',
    summary: 'Aseptic techniques, order of draw, barcode labeling at patient bedside, and biomedical waste disposal.',
    content:
      'Phlebotomists must follow standard clinical blood drawing guidelines to eliminate hematoma risk, hemolysis, and sample misidentification.',
    bulletPoints: [
      'Practice strict aseptic hand hygiene, wear fresh sterile nitrile gloves for every patient, and disinfect venipuncture sites thoroughly.',
      'Follow the standard Order of Draw (Blood Culture → Citrate → Serum/Gel → Heparin → EDTA → Fluoride) to avoid additive cross-contamination.',
      'Affix printed booking barcode labels to vacutainer tubes immediately at the patient’s bedside before leaving the room.',
      'Dispose of sharps immediately into puncture-proof red/yellow biohazard sharps containers — never resheath or reuse needles.',
    ],
    order: 4,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'patient-cancellation-policy',
    title: 'Patient Cancellation Policy',
    category: 'CANCELLATION',
    icon: 'x-circle',
    summary: 'How patient cancellations impact diagnostic orders, phlebotomist transit fees, and lab order adjustments.',
    content:
      'Clear cancellation rules ensure laboratories and field phlebotomists are protected while maintaining fair terms for patients.',
    bulletPoints: [
      'Patients can cancel free of charge before the laboratory assigns a phlebotomist or accepts the order.',
      'If a patient cancels after the phlebotomist has departed for the home visit, visiting compensation is credited to the lab ledger.',
      'Once the phlebotomist arrives at the patient residence or samples are collected, cancellation is no longer permitted.',
      'If the phlebotomist fails to arrive or cancels, a 100% full refund is issued to the patient and reliability metrics are updated.',
    ],
    order: 5,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'refund-policy',
    title: 'Refund Policy',
    category: 'REFUND',
    icon: 'refresh-cw',
    summary: 'Refund processing for hemolyzed samples, test re-collections, cancelled bookings, and billing discrepancies.',
    content:
      'When testing cannot be completed accurately due to pre-analytical or lab issues, patient refund and re-test protocols apply automatically.',
    bulletPoints: [
      'If a blood sample is hemolyzed, clotted, or insufficient (QNS), the lab must provide a free repeat home collection within 24 hours.',
      'If the patient declines a repeat draw due to lab error, a 100% refund for that test is issued to the patient.',
      'Disputed billing or incorrect test delivery adjustments are reflected transparently in your Centre Financials ledger.',
      'Refund debits are documented with the Vitlojas booking ID and reason for complete audit traceability.',
    ],
    order: 6,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'payment-and-settlement-policy',
    title: 'Payment & Settlement Policy',
    category: 'PAYMENT',
    icon: 'wallet',
    summary: 'Weekly diagnostic payouts, automated direct bank deposits, invoice generation, and financial ledger oversight.',
    content:
      'Vitlojas settles net testing revenues to your registered diagnostic centre bank account with complete transparency.',
    bulletPoints: [
      'All completed orders with verified report uploads are consolidated into the weekly diagnostic settlement cycle.',
      'Settlement remittances are transferred directly via NEFT/RTGS to the verified diagnostic centre bank account.',
      'View comprehensive earnings, commission breakdowns, and tax deduction certificates in Profile → Centre Financials.',
      'Ensure bank IFSC and account details are kept updated to prevent automated payment holds.',
    ],
    order: 7,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'platform-commission-charges',
    title: 'Platform Commission & Charges',
    category: 'PAYMENT',
    icon: 'banknote',
    summary: 'Diagnostic marketplace commission tiers, home collection facilitation fees, and payment gateway deductions.',
    content:
      'Vitlojas applies a clear fee structure for marketplace demand generation, phlebotomist GPS dispatch, and cloud report hosting.',
    bulletPoints: [
      'Diagnostic commission rates are agreed upon during lab onboarding and clearly displayed per test category.',
      'Commission applies strictly to the net test price; visiting charges are passed through to compensate field operations.',
      'Detailed monthly GST invoices for all platform service fees are downloadable from the Centre Financials portal.',
      'No hidden technology or maintenance charges: fees are deducted strictly from successfully completed bookings.',
    ],
    order: 8,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'phlebotomist-staff-management',
    title: 'Phlebotomist Staff Management Policy',
    category: 'OPERATIONS',
    icon: 'user-check',
    summary: 'Rules for managing up to 10 fleet phlebotomists, assigning orders, tracking live locations, and fleet accountability.',
    content:
      'Lab Owners can onboard and manage up to 10 field phlebotomists under their verified diagnostic centre account.',
    bulletPoints: [
      'Lab Owners are responsible for the clinical competence, background verification, and conduct of all assigned phlebotomists.',
      'Ensure each phlebotomist is trained on blood draw aseptic techniques, customer empathy, and the Vitlojas Employee Mobile App.',
      'Assign booking requests only to active, on-duty phlebotomists who have adequate equipment and transport.',
      'Deactivate phlebotomists immediately in your Phlebotomist Fleet portal if they resign or fail compliance checks.',
    ],
    order: 9,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'staff-verification-policy',
    title: 'Staff Verification Policy',
    category: 'VERIFICATION',
    icon: 'file-check',
    summary: 'Mandatory DMLT/MLT qualifications, government ID proofs, police verification, and verified phlebotomist photos.',
    content:
      'Only qualified phlebotomists and DMLT/BMLT professionals may enter patient homes for blood and sample collection.',
    bulletPoints: [
      'Upload valid Government ID (Aadhaar/PAN) and DMLT/BMLT/Nursing qualification certificates for every fleet employee.',
      'Provide a clear, authentic passport-size photo for each phlebotomist so patients can visually identify their visiting professional.',
      'Phlebotomists with pending or rejected verification documents are blocked from receiving home collection assignments.',
      'Periodically re-verify employee credentials and immediately report any credential discrepancies.',
    ],
    order: 10,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'laboratory-document-verification',
    title: 'Laboratory Document Verification Policy',
    category: 'VERIFICATION',
    icon: 'file-text',
    summary: 'Required lab licenses, clinical establishment registrations, biohazard disposal agreements, and GST certificates.',
    content:
      'Diagnostic laboratories must maintain legal licenses to operate and provide pathology services on Vitlojas.',
    bulletPoints: [
      'Submit valid Clinical Establishments Act registration, State Health Authority license, and Bio-Medical Waste disposal agreement.',
      'Upload verified PAN, GST certificate, and Owner Aadhaar card during onboarding.',
      'Notify Vitlojas Admin at least 30 days prior to license renewals or whenever operational addresses change.',
      'Failure to renew expired diagnostic licenses results in automatic visibility restriction until updated certificates are approved.',
    ],
    order: 11,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'test-pricing-visiting-charges',
    title: 'Test Pricing & Visiting Charges Policy',
    category: 'PRICING',
    icon: 'credit-card',
    summary: 'Guidelines on transparent test menu pricing, package discounts, visiting fees, and avoiding overcharging.',
    content:
      'Transparent pricing builds lasting consumer trust. Patients must always see the true, final price of tests before booking.',
    bulletPoints: [
      'Maintain competitive, accurate MRP and discounted test prices in your Vitlojas Diagnostic Menu.',
      'Home collection visiting charges (if any) must be declared upfront and never demanded in cash beyond the booking summary.',
      'Test package inclusions (e.g., Complete Hemogram 24 parameters) must be tested fully as advertised.',
      'Arbitrary price inflation or demanding unofficial sample collection surcharges results in listing penalties.',
    ],
    order: 12,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'sample-handling-safety',
    title: 'Sample Handling & Safety Policy',
    category: 'SAFETY',
    icon: 'shield',
    summary: 'Cold chain compliance, biohazard triple packaging, needle stick injury protocols, and infection control.',
    content:
      'Safe sample handling protects healthcare workers, patients, and diagnostic sample validity from contamination.',
    bulletPoints: [
      'Transport all biological specimens in certified leak-proof triple packaging with biohazard warning labels.',
      'Maintain continuous digital temperature monitoring in transit cool boxes between 2°C and 8°C for sensitive chemistry assays.',
      'Equip phlebotomists with post-exposure prophylaxis (PEP) protocols and immediate medical support in case of needle stick accidents.',
      'Dispose of used cotton swabs, gloves, and collection packaging in strict accordance with State Pollution Control Board guidelines.',
    ],
    order: 13,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'digital-report-upload',
    title: 'Digital Report Upload Policy',
    category: 'OPERATIONS',
    icon: 'clipboard',
    summary: 'Turnaround time (TAT) commitments, PDF format standards, critical value alerts, and digital signatures.',
    content:
      'Patients and physicians depend on fast, accurate diagnostic reports for timely medical intervention.',
    bulletPoints: [
      'Deliver final diagnostic test reports within the promised Turnaround Time (TAT) displayed on the booking (e.g., within 12–24 hours).',
      'Upload clean, legible PDF reports containing official diagnostic centre letterhead, patient name, age, gender, barcode, and normal reference ranges.',
      'All reports must bear the digital signature or scanned authorization of the verifying MD Pathologist / Lab Director.',
      'Immediately telephone the patient and attending physician when critical alert values (e.g. severe thrombocytopenia, critical potassium) are detected.',
    ],
    order: 14,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'patient-privacy-data-protection',
    title: 'Patient Privacy & Data Protection',
    category: 'LEGAL',
    icon: 'lock',
    summary: 'Strict confidentiality of diagnostic reports, blood test results, health conditions, and personal phone numbers.',
    content:
      'Diagnostic pathology data is highly sensitive health information protected under Indian digital privacy laws.',
    bulletPoints: [
      'Diagnostic reports and test results must be accessible solely to the verified patient and authorized treating clinician.',
      'Never disclose patient diagnostic findings, HIV/Hepatitis/STD test results, or health statuses to unauthorized parties.',
      'Patient phone numbers and residential addresses must never be shared, copied, or sold for third-party commercial marketing.',
      'Store patient test histories on encrypted, password-protected laboratory information systems (LIS).',
    ],
    order: 15,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'complaints-dispute-resolution',
    title: 'Complaints & Dispute Resolution',
    category: 'DISPUTES',
    icon: 'message-square',
    summary: 'Transparent handling of patient complaints regarding delayed reports, missed visits, pain/bruising, or inaccurate results.',
    content:
      'Vitlojas provides a structured, equitable dispute resolution framework for diagnostic laboratory partners and patients.',
    bulletPoints: [
      'Respond to patient service complaints and Admin quality queries within 24 hours of notification.',
      'Provide calibration logs, re-test records, or phlebotomist statements promptly when a sample collection is disputed.',
      'If test report errors are identified, issue a corrected amendment report with clear clinical revision notes.',
      'All dispute settlements and financial adjustments are recorded in your Centre Financials dispute ledger.',
    ],
    order: 16,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
  {
    audience: 'LAB',
    slug: 'account-suspension-termination',
    title: 'Account Suspension & Termination Policy',
    category: 'COMPLIANCE',
    icon: 'alert-triangle',
    summary: 'Compliance violations leading to temporary laboratory suspension, marketplace removal, or legal reporting.',
    content:
      'Vitlojas enforces stringent compliance rules to maintain the safety and integrity of diagnostic healthcare services.',
    bulletPoints: [
      'Laboratories may be suspended for expired licenses, repeated report delays exceeding TAT commitments, or unresolved patient disputes.',
      'Falsifying diagnostic test results, issuing reports without actual sample analysis, or employing unverified staff results in permanent debarment.',
      'Suspended diagnostic centres receive formal notification detailing identified infractions and remedial criteria.',
      'Lab Owners may submit appeals with supporting calibration data or compliance certificates within 14 days.',
    ],
    order: 17,
    version: '1.0',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    requiresReacceptance: false,
  },
];

export const seedDefaultPolicies = async (): Promise<void> => {
  try {
    const allDefaults = [
      ...DEFAULT_PATIENT_POLICIES,
      ...DEFAULT_PROVIDER_POLICIES,
      ...DEFAULT_LAB_POLICIES,
    ];
    let insertedCount = 0;
    let updatedCount = 0;

    for (const item of allDefaults) {
      const existing = await Policy.findOne({ audience: item.audience, slug: item.slug });
      if (!existing) {
        await Policy.create({
          ...item,
          lastUpdatedAt: item.effectiveDate,
          isActive: true,
        });
        insertedCount += 1;
      } else {
        // Update content/bullets/title/order to ensure full synchronization with latest specification
        existing.title = item.title;
        existing.category = item.category;
        existing.icon = item.icon;
        existing.summary = item.summary;
        existing.content = item.content;
        existing.bulletPoints = item.bulletPoints;
        existing.order = item.order;
        existing.version = item.version;
        existing.effectiveDate = item.effectiveDate;
        await existing.save();
        updatedCount += 1;
      }
    }

    console.log(
      `[Policy Seed] Synchronized default Vitlojas policies: ${insertedCount} inserted, ${updatedCount} updated. Total active: ${allDefaults.length} across Customer (13), Provider (17), Lab Owner (17).`
    );
  } catch (error) {
    console.error('[Policy Seed] Error seeding default policies:', error);
  }
};
