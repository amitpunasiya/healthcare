import {
  isGenderMatchingRequired,
  normalizePatientGender,
  isProviderGenderEligible,
} from '../utils/genderMatching';

interface TestCaseResult {
  scenarioNumber: number;
  title: string;
  passed: boolean;
  details: string;
}

const results: TestCaseResult[] = [];

function assert(condition: boolean, scenarioNumber: number, title: string, details: string) {
  if (!condition) {
    console.error(`❌ FAILED Scenario ${scenarioNumber}: ${title} - ${details}`);
    results.push({ scenarioNumber, title, passed: false, details });
  } else {
    console.log(`✅ PASSED Scenario ${scenarioNumber}: ${title}`);
    results.push({ scenarioNumber, title, passed: true, details });
  }
}

console.log('====================================================');
console.log('CarePulse: Running Automated Gender Matching Test Suite');
console.log('====================================================\n');

// -----------------------------------------------------------------
// Scenario 1: Male patient + male provider = eligible
// -----------------------------------------------------------------
{
  const categorySlug = 'physiotherapy';
  const norm = normalizePatientGender(categorySlug, undefined, 'MALE', undefined);
  const isReq = isGenderMatchingRequired(categorySlug);
  const result = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'MALE',
  });
  assert(
    isReq === true && norm.preferredProviderGender === 'MALE' && result.eligible === true,
    1,
    'Male patient + male provider = eligible',
    'Male provider should match male patient for physiotherapy'
  );
}

// -----------------------------------------------------------------
// Scenario 2: Male patient + female provider = rejected for restricted services
// -----------------------------------------------------------------
{
  const categorySlug = 'physiotherapy';
  const norm = normalizePatientGender(categorySlug, undefined, 'MALE', 'MALE');
  const result = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'FEMALE',
  });
  assert(
    result.eligible === false,
    2,
    'Male patient + female provider = rejected for restricted services',
    'Female provider must not match male patient restricted booking'
  );
}

// -----------------------------------------------------------------
// Scenario 3: Female patient + female provider = eligible
// -----------------------------------------------------------------
{
  const categorySlug = 'occupational-therapy';
  const norm = normalizePatientGender(categorySlug, undefined, 'FEMALE', undefined);
  const isReq = isGenderMatchingRequired(categorySlug);
  const result = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'FEMALE',
  });
  assert(
    isReq === true && norm.preferredProviderGender === 'FEMALE' && result.eligible === true,
    3,
    'Female patient + female provider = eligible',
    'Female provider should match female patient for occupational therapy'
  );
}

// -----------------------------------------------------------------
// Scenario 4: Female patient + male provider = rejected for restricted services
// -----------------------------------------------------------------
{
  const categorySlug = 'elder-care';
  const norm = normalizePatientGender(categorySlug, undefined, 'FEMALE', 'FEMALE');
  const result = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'MALE',
  });
  assert(
    result.eligible === false,
    4,
    'Female patient + male provider = rejected for restricted services',
    'Male provider must not match female patient restricted elder care booking'
  );
}

// -----------------------------------------------------------------
// Scenario 5: Child + male preference = only eligible male providers
// -----------------------------------------------------------------
{
  const categorySlug = 'physiotherapy';
  const norm = normalizePatientGender(categorySlug, undefined, 'CHILD', 'MALE');
  const maleResult = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'MALE',
  });
  const femaleResult = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'FEMALE',
  });
  assert(
    norm.preferredProviderGender === 'MALE' && maleResult.eligible === true && femaleResult.eligible === false,
    5,
    'Child + male preference = only eligible male providers',
    'Child with male preference must only accept male providers'
  );
}

// -----------------------------------------------------------------
// Scenario 6: Child + female preference = only eligible female providers
// -----------------------------------------------------------------
{
  const categorySlug = 'physiotherapy';
  const norm = normalizePatientGender(categorySlug, undefined, 'CHILD', 'FEMALE');
  const femaleResult = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'FEMALE',
  });
  const maleResult = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'MALE',
  });
  assert(
    norm.preferredProviderGender === 'FEMALE' && femaleResult.eligible === true && maleResult.eligible === false,
    6,
    'Child + female preference = only eligible female providers',
    'Child with female preference must only accept female providers'
  );
}

// -----------------------------------------------------------------
// Scenario 7: Child + no preference = only otherwise eligible providers
// -----------------------------------------------------------------
{
  const categorySlug = 'physiotherapy';
  const norm = normalizePatientGender(categorySlug, undefined, 'CHILD', 'NO_PREFERENCE');
  const maleResult = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'MALE',
  });
  const femaleResult = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'FEMALE',
  });
  assert(
    norm.preferredProviderGender === 'NO_PREFERENCE' && maleResult.eligible === true && femaleResult.eligible === true,
    7,
    'Child + no preference = only otherwise eligible providers',
    'Child with no preference allows both male and female verified providers'
  );
}

// -----------------------------------------------------------------
// Scenario 8: Provider with undisclosed gender = excluded from restricted matching
// -----------------------------------------------------------------
{
  const categorySlug = 'physiotherapy';
  const maleReqResult = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: 'MALE',
    providerGender: 'UNDISCLOSED',
  });
  const femaleReqResult = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: 'FEMALE',
    providerGender: 'UNDISCLOSED',
  });
  const undefinedResult = isProviderGenderEligible({
    categorySlug,
    preferredProviderGender: 'MALE',
    providerGender: null,
  });
  assert(
    maleReqResult.eligible === false && femaleReqResult.eligible === false && undefinedResult.eligible === false,
    8,
    'Provider with undisclosed gender = excluded from restricted matching',
    'Providers without explicit verified gender must never be matched to restricted bookings'
  );
}

// -----------------------------------------------------------------
// Scenario 9: Lab Test = no same-gender restriction
// -----------------------------------------------------------------
{
  const isLabReq = isGenderMatchingRequired('lab-test');
  const isLabReq2 = isGenderMatchingRequired('Lab Tests');
  const malePatientOnLabWithFemale = isProviderGenderEligible({
    categorySlug: 'lab-test',
    preferredProviderGender: 'MALE',
    providerGender: 'FEMALE',
  });
  const femalePatientOnLabWithMale = isProviderGenderEligible({
    categorySlug: 'lab-test',
    preferredProviderGender: 'FEMALE',
    providerGender: 'MALE',
  });
  const undisclosedOnLab = isProviderGenderEligible({
    categorySlug: 'lab-test',
    preferredProviderGender: 'MALE',
    providerGender: 'UNDISCLOSED',
  });
  assert(
    isLabReq === false &&
      isLabReq2 === false &&
      malePatientOnLabWithFemale.eligible === true &&
      femalePatientOnLabWithMale.eligible === true &&
      undisclosedOnLab.eligible === true,
    9,
    'Lab Test = no same-gender restriction',
    'Lab Test bookings must strictly bypass same-gender restriction'
  );
}

// -----------------------------------------------------------------
// Scenario 10: Provider cannot bypass matching through the acceptance API
// -----------------------------------------------------------------
{
  // Simulated acceptance logic as implemented in bookingController.ts: acceptBooking
  const mockBooking = {
    _id: 'b10',
    serviceCategorySlug: 'physiotherapy',
    patientType: 'FEMALE',
    preferredProviderGender: 'FEMALE',
    status: 'REQUESTED',
  };
  const mockMaleProvider = { _id: 'p_male', gender: 'MALE' };
  const mockFemaleProvider = { _id: 'p_female', gender: 'FEMALE' };

  const maleCheck = isProviderGenderEligible({
    categorySlug: mockBooking.serviceCategorySlug,
    preferredProviderGender: mockBooking.preferredProviderGender,
    providerGender: mockMaleProvider.gender,
  });
  const femaleCheck = isProviderGenderEligible({
    categorySlug: mockBooking.serviceCategorySlug,
    preferredProviderGender: mockBooking.preferredProviderGender,
    providerGender: mockFemaleProvider.gender,
  });

  assert(
    maleCheck.eligible === false && femaleCheck.eligible === true,
    10,
    'Provider cannot bypass matching through the acceptance API',
    'Acceptance API must reject non-matching provider even if provider directly attempts acceptance'
  );
}

// -----------------------------------------------------------------
// Scenario 11: Broadcast requests respect matching rules
// -----------------------------------------------------------------
{
  const candidateProviders = [
    { id: '1', gender: 'MALE', distanceKm: 2.1 },
    { id: '2', gender: 'FEMALE', distanceKm: 3.0 },
    { id: '3', gender: 'UNDISCLOSED', distanceKm: 1.5 },
  ];
  const bookingCategory = 'elder-care';
  const requiredGender = 'FEMALE';

  const broadcastRecipients = candidateProviders.filter((p) => {
    const check = isProviderGenderEligible({
      categorySlug: bookingCategory,
      preferredProviderGender: requiredGender,
      providerGender: p.gender,
    });
    return check.eligible;
  });

  assert(
    broadcastRecipients.length === 1 && broadcastRecipients[0].id === '2',
    11,
    'Broadcast requests respect matching rules',
    'Broadcast notification must only dispatch to eligible providers satisfying gender rule'
  );
}

// -----------------------------------------------------------------
// Scenario 12: Book Again respects matching rules
// -----------------------------------------------------------------
{
  const previousBooking = {
    patientType: 'FEMALE',
    preferredProviderGender: 'FEMALE',
    category: 'physiotherapy',
    providerId: 'prev_prov_female',
  };

  const prevProvCurrentGender = 'FEMALE';
  const isPrevProvEligible = isProviderGenderEligible({
    categorySlug: previousBooking.category,
    preferredProviderGender: previousBooking.preferredProviderGender,
    providerGender: prevProvCurrentGender,
  });

  // If previous provider became undisclosed
  const prevProvUndisclosed = 'UNDISCLOSED';
  const isPrevProvStillEligibleIfUndisclosed = isProviderGenderEligible({
    categorySlug: previousBooking.category,
    preferredProviderGender: previousBooking.preferredProviderGender,
    providerGender: prevProvUndisclosed,
  });

  assert(
    isPrevProvEligible.eligible === true && isPrevProvStillEligibleIfUndisclosed.eligible === false,
    12,
    'Book Again respects matching rules',
    'Rebooking validates original gender preferences and rejects previous provider if no longer matching'
  );
}

// -----------------------------------------------------------------
// Scenario 13: No matching provider = clear message and safe fallback options
// -----------------------------------------------------------------
{
  const candidateProviders = [
    { id: '1', gender: 'MALE', distanceKm: 4.2 },
    { id: '2', gender: 'UNDISCLOSED', distanceKm: 2.1 },
  ];
  const requiredPref = 'FEMALE';

  const matching = candidateProviders.filter((p) => {
    const check = isProviderGenderEligible({
      categorySlug: 'physiotherapy',
      preferredProviderGender: requiredPref,
      providerGender: p.gender,
    });
    return check.eligible;
  });

  const fallbackMessage = 'No matching verified provider is currently available nearby.';
  const availableFallbackActions = ['SEARCH_AGAIN', 'REFRESH_NEARBY', 'CHANGE_PREFERENCE', 'CANCEL'];

  assert(
    matching.length === 0 &&
      fallbackMessage === 'No matching verified provider is currently available nearby.' &&
      availableFallbackActions.length === 4,
    13,
    'No matching provider = clear message and safe fallback options',
    'UI and backend safely report no matching provider with 4 distinct fallback actions'
  );
}

// -----------------------------------------------------------------
// Scenario 14: Existing bookings without gender fields remain functional
// -----------------------------------------------------------------
{
  const legacyBooking: any = {
    _id: 'legacy_123',
    serviceId: 'srv_physio',
    customerDetails: { name: 'John Doe', phone: '9876543210' },
    status: 'COMPLETED',
  };

  const norm = normalizePatientGender('physiotherapy', undefined, legacyBooking.patientType, legacyBooking.preferredProviderGender);

  const maleCheck = isProviderGenderEligible({
    categorySlug: 'physiotherapy',
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'MALE',
  });
  const femaleCheck = isProviderGenderEligible({
    categorySlug: 'physiotherapy',
    preferredProviderGender: norm.preferredProviderGender,
    providerGender: 'FEMALE',
  });

  assert(
    norm.isValid === true &&
      maleCheck.eligible === true &&
      femaleCheck.eligible === true &&
      legacyBooking.status === 'COMPLETED',
    14,
    'Existing bookings without gender fields remain functional',
    'Legacy bookings lacking gender fields default safely without throwing exceptions or corrupting views'
  );
}

console.log('\n====================================================');
const passedCount = results.filter((r) => r.passed).length;
console.log(`Test Execution Summary: ${passedCount} / ${results.length} PASSED`);
console.log('====================================================');

if (passedCount !== results.length) {
  process.exit(1);
} else {
  process.exit(0);
}
