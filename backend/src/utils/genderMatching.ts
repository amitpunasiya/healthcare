export type BookingFor = 'SELF' | 'SOMEONE_ELSE';
export type PatientType = 'MALE' | 'FEMALE' | 'CHILD';
export type PreferredProviderGender = 'MALE' | 'FEMALE' | 'NO_PREFERENCE';
export type ProviderGender = 'MALE' | 'FEMALE' | 'UNDISCLOSED';

/**
 * Checks if the service category requires gender matching.
 * Physiotherapy, Occupational Therapy, and Elder Care / Adult Care require it.
 * Lab Tests are strictly exempt from same-gender matching restrictions.
 */
export const isGenderMatchingRequired = (categorySlug?: string, categoryName?: string): boolean => {
  const slug = (categorySlug || '').toLowerCase().trim();
  const name = (categoryName || '').toLowerCase().trim();

  // Lab Tests are strictly exempt
  if (slug === 'lab-tests' || slug === 'lab-test' || name.includes('lab')) {
    return false;
  }

  // Restricted services: Physiotherapy, Occupational Therapy, Elder Care / Adult Care
  return (
    slug.includes('physio') ||
    slug.includes('occupational') ||
    slug.includes('elder') ||
    slug.includes('adult') ||
    name.includes('physio') ||
    name.includes('occupational') ||
    name.includes('elder') ||
    name.includes('adult')
  );
};

/**
 * Normalizes and validates patient gender and preferred provider gender.
 */
export const normalizePatientGender = (
  categorySlug?: string,
  categoryName?: string,
  patientType?: any,
  preferredProviderGender?: any
): {
  isValid: boolean;
  message?: string;
  patientType?: PatientType;
  preferredProviderGender?: PreferredProviderGender;
} => {
  const requiresMatching = isGenderMatchingRequired(categorySlug, categoryName);

  if (!requiresMatching) {
    // For exempt categories like Lab Tests, gender matching is not required
    let pType: PatientType | undefined = undefined;
    if (patientType) {
      const pt = String(patientType).trim().toUpperCase();
      if (['MALE', 'FEMALE', 'CHILD'].includes(pt)) {
        pType = pt as PatientType;
      }
    }
    return {
      isValid: true,
      patientType: pType,
      preferredProviderGender: 'NO_PREFERENCE',
    };
  }

  // If patientType is provided, validate it strictly
  if (patientType) {
    const pt = String(patientType).trim().toUpperCase();
    if (!['MALE', 'FEMALE', 'CHILD'].includes(pt)) {
      return {
        isValid: false,
        message: 'Invalid patient type. Must be MALE, FEMALE, or CHILD.',
      };
    }

    let pref = preferredProviderGender ? String(preferredProviderGender).trim().toUpperCase() : undefined;

    if (pt === 'MALE') {
      if (!pref) pref = 'MALE';
      if (!['MALE', 'FEMALE', 'NO_PREFERENCE'].includes(pref)) {
        return { isValid: false, message: 'Invalid preferred provider gender.' };
      }
    } else if (pt === 'FEMALE') {
      if (!pref) pref = 'FEMALE';
      if (!['MALE', 'FEMALE', 'NO_PREFERENCE'].includes(pref)) {
        return { isValid: false, message: 'Invalid preferred provider gender.' };
      }
    } else if (pt === 'CHILD') {
      if (!pref) pref = 'NO_PREFERENCE';
      if (!['MALE', 'FEMALE', 'NO_PREFERENCE'].includes(pref)) {
        return {
          isValid: false,
          message: 'For child patients, preferred provider gender must be MALE, FEMALE, or NO_PREFERENCE.',
        };
      }
    }

    return {
      isValid: true,
      patientType: pt as PatientType,
      preferredProviderGender: pref as PreferredProviderGender,
    };
  }

  // If patientType is omitted (legacy booking support), do not crash
  return {
    isValid: true,
    patientType: undefined,
    preferredProviderGender: preferredProviderGender
      ? (String(preferredProviderGender).trim().toUpperCase() as PreferredProviderGender)
      : undefined,
  };
};

/**
 * Determines whether a provider satisfies the patient's gender matching requirements.
 */
export const isProviderGenderEligible = (params: {
  categorySlug?: string;
  categoryName?: string;
  preferredProviderGender?: PreferredProviderGender | string;
  providerGender?: ProviderGender | string | null;
}): { eligible: boolean; reason?: string } => {
  const { categorySlug, categoryName, preferredProviderGender, providerGender } = params;

  // Lab Test is always exempt
  if (!isGenderMatchingRequired(categorySlug, categoryName)) {
    return { eligible: true };
  }

  // If no gender restriction was selected or preference is NO_PREFERENCE
  if (!preferredProviderGender || preferredProviderGender === 'NO_PREFERENCE') {
    return { eligible: true };
  }

  const pGender = (providerGender || '').toString().trim().toUpperCase();

  // If provider gender is missing or undisclosed, they are strictly excluded
  if (!pGender || pGender === 'UNDISCLOSED' || !['MALE', 'FEMALE'].includes(pGender)) {
    return {
      eligible: false,
      reason: 'Provider has undisclosed or unverified gender and is excluded from gender-restricted bookings.',
    };
  }

  const pref = preferredProviderGender.toString().trim().toUpperCase();

  if (pref === 'MALE' && pGender === 'MALE') {
    return { eligible: true };
  }

  if (pref === 'FEMALE' && pGender === 'FEMALE') {
    return { eligible: true };
  }

  return {
    eligible: false,
    reason: `Provider gender (${pGender}) does not match requested preference (${pref}).`,
  };
};
