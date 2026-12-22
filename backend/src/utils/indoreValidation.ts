import { calculateHaversineDistance } from './distance';

export const INDORE_UNAVAILABLE_MESSAGE =
  'Thank you for your interest in Vitlojas. Our services are currently available only in Indore. We are working hard to expand our services to your location. Please allow us a little more time. We look forward to serving you soon!';

export const INDORE_CENTER_COORDINATES = {
  latitude: 22.7196,
  longitude: 75.8577,
};

// 35 KM covers urban Indore, Rau, Mhow, Depalpur border, Sanwer border, Manglia, Super Corridor, Bypass
export const INDORE_MAX_RADIUS_KM = 35.0;

export const INDORE_KNOWN_LOCALITIES = [
  'indore',
  'vijay nagar',
  'palasia',
  'old palasia',
  'new palasia',
  'rajwada',
  'bhanwarkuan',
  'bhanwarkua',
  'rau',
  'mhow',
  'annapurna',
  'chhatribagh',
  'bengali square',
  'airport road',
  'geeta bhawan',
  'gita bhawan',
  'navlakha',
  'saket',
  'sapna sangeeta',
  'khajrana',
  'sudama nagar',
  'mahalaxmi nagar',
  'nipania',
  'bicholi mardana',
  'pipliyahana',
  'kanadia',
  'khandwa road',
  'sanwer road',
  'super corridor',
  'bypass road',
  'scheme 54',
  'scheme 78',
  'scheme 114',
  'scheme 140',
  'tilak nagar',
  'manik bagh',
  'patnipura',
  'sarwate',
  'malharganj',
  'bhagirathpura',
  'marimata',
  'subhash nagar',
  'khatiwala tank',
  'dhar road',
];

export interface IndoreValidationResult {
  isIndore: boolean;
  message?: string;
  distanceFromIndoreCenterKm?: number;
}

/**
 * Validates whether the given address and/or coordinates are located within Indore service area.
 */
export const validateIndoreLocation = (
  serviceAddress?: any,
  latitude?: number,
  longitude?: number
): IndoreValidationResult => {
  if (!serviceAddress && (latitude === undefined || latitude === null)) {
    return { isIndore: true }; // Nothing provided to validate
  }

  // Extract fields if serviceAddress is an object
  const addr = typeof serviceAddress === 'object' && serviceAddress !== null ? serviceAddress : {};
  const lat = latitude !== undefined && latitude !== null ? Number(latitude) : (addr.latitude ? Number(addr.latitude) : undefined);
  const lng = longitude !== undefined && longitude !== null ? Number(longitude) : (addr.longitude ? Number(addr.longitude) : undefined);
  const city = (addr.city || (typeof serviceAddress === 'string' ? serviceAddress : '')).trim().toLowerCase();
  const district = (addr.district || '').trim().toLowerCase();
  const state = (addr.state || '').trim().toLowerCase();
  const pincode = String(addr.pincode || addr.postcode || '').trim();
  const fullText = [
    addr.addressLine1,
    addr.addressLine2,
    addr.locality,
    addr.area,
    addr.landmark,
    city,
    district,
    state,
    typeof serviceAddress === 'string' ? serviceAddress : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // 1. Check GPS Coordinates if provided and non-zero
  if (lat !== undefined && lng !== undefined && !isNaN(lat) && !isNaN(lng) && !(lat === 0 && lng === 0)) {
    const dist = calculateHaversineDistance(
      INDORE_CENTER_COORDINATES.latitude,
      INDORE_CENTER_COORDINATES.longitude,
      lat,
      lng
    );

    if (dist > INDORE_MAX_RADIUS_KM) {
      return {
        isIndore: false,
        message: INDORE_UNAVAILABLE_MESSAGE,
        distanceFromIndoreCenterKm: dist,
      };
    }
  }

  // 2. Check 6-digit PIN code
  if (pincode && /^[1-9][0-9]{5}$/.test(pincode)) {
    // Indore postal divisions start with 452 (urban) or 453 (Indore rural / Mhow / Rau)
    if (pincode.startsWith('452') || pincode.startsWith('453')) {
      return { isIndore: true };
    }
    // If pincode belongs to a known non-Indore region and text doesn't explicitly say Indore
    if (!pincode.startsWith('452') && !pincode.startsWith('453')) {
      if (!city.includes('indore') && !fullText.includes('indore')) {
        return {
          isIndore: false,
          message: INDORE_UNAVAILABLE_MESSAGE,
        };
      }
    }
  }

  // 3. Check city / district name
  if (city.includes('indore') || district.includes('indore')) {
    return { isIndore: true };
  }

  // 4. Check known Indore localities
  for (const locality of INDORE_KNOWN_LOCALITIES) {
    if (fullText.includes(locality)) {
      return { isIndore: true };
    }
  }

  // 5. If city is explicitly specified and does not match Indore
  if (city && !city.includes('indore')) {
    return {
      isIndore: false,
      message: INDORE_UNAVAILABLE_MESSAGE,
    };
  }

  // If no city or pincode is supplied, but we have text that doesn't mention Indore
  if (fullText && !fullText.includes('indore')) {
    return {
      isIndore: false,
      message: INDORE_UNAVAILABLE_MESSAGE,
    };
  }

  return { isIndore: true };
};

