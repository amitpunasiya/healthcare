import { DirectoryUserRef, LabProfile, ProviderProfile } from '@prisma/client';

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toNum(val: unknown, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function cleanPhoneNumber(raw?: string | null): string {
  if (!raw) return '';
  let digits = String(raw).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

export function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function sanitizeProviderName(name?: string | null): string {
  if (!name) return 'Healthcare Specialist';
  return name.replace(/\bCarePulse\b/gi, 'Vitlojas').trim();
}

export function isValidUploadedPhotoPath(photo?: string | null): boolean {
  if (!photo || typeof photo !== 'string') return false;
  const trimmed = photo.trim();
  if (!trimmed) return false;
  if (trimmed.includes('default') || trimmed.includes('placeholder') || trimmed.includes('ui-avatars')) return false;
  return true;
}

export function resolveProviderPhotoUrl(obj: {
  photo?: string | null;
  profilePhotoDocId?: string | null;
  selfieDocId?: string | null;
  photoDocId?: string | null;
}): string | null {
  if (obj?.profilePhotoDocId) return `/api/v1/documents/profile-photo/${obj.profilePhotoDocId}`;
  if (obj?.photoDocId) return `/api/v1/documents/profile-photo/${obj.photoDocId}`;
  if (obj?.selfieDocId) return `/api/v1/documents/profile-photo/${obj.selfieDocId}`;
  if (isValidUploadedPhotoPath(obj?.photo)) return obj.photo!.trim();
  return null;
}

export function resolveLabOwnerPhotoUrl(lab: {
  ownerPhoto?: string | null;
  ownerPhotoDocId?: string | null;
} | null | undefined): string | null {
  if (!lab) return null;
  if (lab.ownerPhotoDocId) return `/api/v1/documents/profile-photo/${lab.ownerPhotoDocId}`;
  if (isValidUploadedPhotoPath(lab.ownerPhoto)) return lab.ownerPhoto!.trim();
  return null;
}

export function maskBankAccountNumber(acc?: string | null): string {
  if (!acc) return '';
  if (acc.length <= 4) return 'XXXX';
  return 'X'.repeat(acc.length - 4) + acc.slice(-4);
}

export function calculateProviderRegistrationBreakdown(profile: ProviderProfile, userRef?: DirectoryUserRef | null) {
  const missingRequirements: string[] = [];
  const completedSections: string[] = [];

  // 1. Personal Details (20%)
  const personalMissing: string[] = [];
  if (!profile.fullName || profile.fullName.trim().length < 2) personalMissing.push('Full Name');
  if (!userRef?.phone || !userRef.isPhoneVerified) personalMissing.push('Verified Mobile Number');
  if (!userRef?.email || !userRef.email.includes('@')) personalMissing.push('Gmail ID');
  if (!profile.gender || !['MALE', 'FEMALE', 'UNDISCLOSED'].includes(profile.gender)) personalMissing.push('Gender');
  if (!profile.city && !profile.address && (!profile.serviceLocations || profile.serviceLocations.length === 0)) {
    personalMissing.push('City / Service Location');
  }
  const personalScore = Math.round(((5 - personalMissing.length) / 5) * 20);
  const personalStatus = personalMissing.length === 0 ? 'COMPLETED' : personalMissing.length < 5 ? 'INCOMPLETE' : 'NOT_STARTED';
  if (personalStatus === 'COMPLETED') completedSections.push('PERSONAL');
  missingRequirements.push(...personalMissing.map((m) => `Personal Details: ${m}`));

  // 2. Professional Details (20%)
  const professionalMissing: string[] = [];
  if (!profile.categoryId) professionalMissing.push('Healthcare Category');
  if (!profile.qualification || profile.qualification.trim().length < 2) professionalMissing.push('Qualification');
  if (!profile.collegeName || profile.collegeName.trim().length < 2) professionalMissing.push('College / Institute Name');
  if (!profile.courseName && !profile.qualification) professionalMissing.push('Course Name');
  if (!profile.experienceType) professionalMissing.push('Experience Type');
  const professionalScore = Math.round(((5 - professionalMissing.length) / 5) * 20);
  const professionalStatus =
    professionalMissing.length === 0 ? 'COMPLETED' : professionalMissing.length < 5 ? 'INCOMPLETE' : 'NOT_STARTED';
  if (professionalStatus === 'COMPLETED') completedSections.push('PROFESSIONAL');
  missingRequirements.push(...professionalMissing.map((m) => `Professional Details: ${m}`));

  // 3. Documents (30%)
  const hasIdDoc = Boolean(profile.aadhaarDocId || profile.panDocId);
  const hasDegreeDoc = Boolean(profile.degreeDocId || profile.studentIdDocId);
  const docMissing: string[] = [];
  if (!hasIdDoc) docMissing.push('Identity Proof (Aadhaar or PAN Card)');
  if (!hasDegreeDoc) docMissing.push('Qualification Degree / Student ID');
  if (profile.isNurse && !profile.nursingDegreeDocId && !profile.nursingRegistrationDocId) {
    docMissing.push('Nursing Council Registration or Degree');
  }
  const docScore = docMissing.length === 0 ? 30 : (hasIdDoc ? 15 : 0) + (hasDegreeDoc ? 15 : 0);
  const docStatus =
    docMissing.length === 0
      ? userRef?.verificationStatus === 'VERIFIED'
        ? 'COMPLETED'
        : 'UNDER_REVIEW'
      : hasIdDoc || hasDegreeDoc
      ? 'INCOMPLETE'
      : 'NOT_STARTED';
  if (docMissing.length === 0) completedSections.push('DOCUMENTS');
  missingRequirements.push(...docMissing.map((m) => `Documents: ${m}`));

  // 4. Bank Details (15%)
  const bankMissing: string[] = [];
  if (!profile.bankAccountHolderName || profile.bankAccountHolderName.trim().length < 3) bankMissing.push('Account Holder Name');
  if (!profile.bankAccountNumber || profile.bankAccountNumber.trim().length < 9) bankMissing.push('Bank Account Number');
  if (!profile.bankIfscCode || profile.bankIfscCode.trim().length !== 11) bankMissing.push('IFSC Code (11 alphanumeric)');
  if (!profile.bankName || profile.bankName.trim().length < 2) bankMissing.push('Bank Name');
  const bankScore = Math.round(((4 - bankMissing.length) / 4) * 15);
  const bankStatus = bankMissing.length === 0 ? 'COMPLETED' : bankMissing.length < 4 ? 'INCOMPLETE' : 'NOT_STARTED';
  if (bankStatus === 'COMPLETED') completedSections.push('BANK');
  missingRequirements.push(...bankMissing.map((m) => `Bank Details: ${m}`));

  // 5. Final Submission (15%)
  const isAlreadySubmitted =
    Boolean(profile.registrationCompletedAt) ||
    Boolean(profile.completedSteps?.includes('SUBMISSION')) ||
    userRef?.verificationStatus === 'VERIFIED';
  const canSubmit =
    personalStatus === 'COMPLETED' &&
    professionalStatus === 'COMPLETED' &&
    (docStatus === 'COMPLETED' || docStatus === 'UNDER_REVIEW') &&
    bankStatus === 'COMPLETED';

  const submissionScore = isAlreadySubmitted ? 15 : 0;
  const submissionStatus = isAlreadySubmitted ? 'COMPLETED' : canSubmit ? 'READY_TO_SUBMIT' : 'LOCKED';
  if (isAlreadySubmitted) completedSections.push('SUBMISSION');

  const progressPercentage = isAlreadySubmitted
    ? 100
    : Math.min(90, Math.max(0, personalScore + professionalScore + docScore + bankScore));

  let firstIncompleteStep = 5;
  if (personalStatus !== 'COMPLETED') firstIncompleteStep = 1;
  else if (professionalStatus !== 'COMPLETED') firstIncompleteStep = 2;
  else if (docStatus !== 'COMPLETED' && docStatus !== 'UNDER_REVIEW') firstIncompleteStep = 3;
  else if (bankStatus !== 'COMPLETED') firstIncompleteStep = 4;

  return {
    progressPercentage,
    currentStep: profile.currentRegistrationStep || firstIncompleteStep,
    firstIncompleteStep,
    completedSections,
    missingRequirements,
    rejectedDocuments: [],
    status: isAlreadySubmitted
      ? userRef?.verificationStatus === 'VERIFIED'
        ? 'VERIFIED'
        : 'PENDING_VERIFICATION'
      : progressPercentage > 0
      ? 'INCOMPLETE'
      : 'NOT_STARTED',
    sections: {
      personal: { status: personalStatus, title: 'Personal Details', weight: 20, score: personalScore, missing: personalMissing },
      professional: {
        status: professionalStatus,
        title: 'Professional Details',
        weight: 20,
        score: professionalScore,
        missing: professionalMissing,
      },
      documents: { status: docStatus, title: 'Documents & Certificates', weight: 30, score: docScore, missing: docMissing },
      bank: {
        status: bankStatus,
        title: 'Bank Details',
        weight: 15,
        score: bankScore,
        missing: bankMissing,
        maskedAccountNumber: maskBankAccountNumber(profile.bankAccountNumber),
        ifscCode: profile.bankIfscCode || '',
        accountHolderName: profile.bankAccountHolderName || '',
        bankName: profile.bankName || '',
      },
      submission: { status: submissionStatus, title: 'Final Submission', weight: 15, score: submissionScore, canSubmit },
    },
    lastActivityAt: profile.lastRegistrationActivityAt || profile.updatedAt,
  };
}

export const LAB_DOCUMENT_SLOTS = [
  { type: 'OWNER_AADHAAR', label: 'Aadhaar Card', required: true, profileField: 'ownerAadhaarDocId' },
  { type: 'OWNER_PAN', label: 'PAN Card', required: true, profileField: 'ownerPanDocId' },
  { type: 'LAB_CERT', label: 'Laboratory Registration Certificate', required: true, profileField: 'labCertDocId' },
  { type: 'LAB_LICENSE', label: 'Lab License', required: false, profileField: 'labLicenseDocId' },
  { type: 'DMLT_CERT', label: 'DMLT / Relevant Qualification Certificate', required: true, profileField: 'dmltCertDocId' },
  { type: 'OWNERSHIP_PROOF', label: 'Business Ownership Proof', required: false, profileField: 'ownershipProofDocId' },
  { type: 'ADDRESS_PROOF', label: 'Address Proof', required: false, profileField: 'addressProofDocId' },
  { type: 'GST_CERT', label: 'GST Certificate', required: false, profileField: 'gstCertDocId' },
] as const;

export function buildLabDocumentSlots(lab: LabProfile) {
  return LAB_DOCUMENT_SLOTS.map((slot) => {
    const docId = (lab as any)[slot.profileField] || null;
    return {
      documentType: slot.type,
      label: slot.label,
      required: slot.required,
      status: docId ? 'UPLOADED' : 'NOT_UPLOADED',
      docId,
    };
  });
}

export function computeLabRegistrationProgress(lab: LabProfile, userRef?: DirectoryUserRef | null) {
  const slots = buildLabDocumentSlots(lab);
  const personalComplete = Boolean(
    (lab.ownerFullName || lab.contactPerson) && (userRef?.phone || lab.phone) && (userRef?.email || lab.email)
  );
  const businessComplete = Boolean(lab.labName && lab.addressLine1 && lab.city && lab.state && lab.pincode);
  const requiredTypes = ['OWNER_AADHAAR', 'OWNER_PAN', 'LAB_CERT', 'DMLT_CERT'];
  const documentsComplete = requiredTypes.every((t) => {
    const found = slots.find((s) => s.documentType === t);
    return Boolean(found && found.docId);
  });
  const ownerPhotoUploaded = Boolean(resolveLabOwnerPhotoUrl(lab));

  const steps = [
    { key: 'personal', stepNumber: 1, label: 'Personal Information & Owner Photo', completed: personalComplete && ownerPhotoUploaded },
    { key: 'business', stepNumber: 2, label: 'Business Information & Registered Address', completed: businessComplete },
    { key: 'documents', stepNumber: 3, label: 'Mandatory Documents & Certificates', completed: documentsComplete },
    { key: 'verification', stepNumber: 4, label: 'Admin Verification & Approval', completed: userRef?.verificationStatus === 'VERIFIED' },
  ];

  const completedCore = [personalComplete, businessComplete, documentsComplete, ownerPhotoUploaded].filter(Boolean).length;
  const progressPercentage = Math.round((completedCore / 4) * 100);
  const firstIncomplete = steps.find((s) => !s.completed);

  return {
    progressPercentage,
    isComplete: progressPercentage >= 100,
    firstIncompleteStep: firstIncomplete ? firstIncomplete.stepNumber : 4,
    completedSteps: steps.filter((s) => s.completed).map((s) => s.key),
    pendingSteps: steps.filter((s) => !s.completed).map((s) => s.key),
    steps,
    verificationStatus: userRef?.verificationStatus || 'PENDING_VERIFICATION',
  };
}

export function sanitizePublicProvider(p: any, userRef?: DirectoryUserRef | null) {
  return {
    id: p.id,
    _id: p.id,
    userId: userRef
      ? {
          id: userRef.userId,
          _id: userRef.userId,
          email: userRef.email,
          phone: userRef.phone,
          verificationStatus: userRef.verificationStatus,
          isBlocked: userRef.isBlocked,
        }
      : p.userId,
    fullName: sanitizeProviderName(p.fullName),
    photo: resolveProviderPhotoUrl(p),
    categoryId: p.categoryId,
    category: p.categoryId,
    qualification: p.qualification,
    experienceYears: p.experienceYears,
    bio: p.bio,
    servicesOffered: p.servicesOfferedIds || [],
    chargesPerSession: toNum(p.chargesPerSession),
    homeVisitAvailable: p.homeVisitAvailable,
    clinicVisitAvailable: p.clinicVisitAvailable,
    gender: p.gender,
    serviceLocations: p.serviceLocations || [],
    isAvailable: p.isAvailable,
    availabilityStatus: p.availabilityStatus,
    rating: toNum(p.rating, 5.0),
    reviewCount: p.reviewCount ?? 0,
    city: p.city,
    state: p.state,
    pincode: p.pincode,
    workingHours: p.workingHours || [],
  };
}
