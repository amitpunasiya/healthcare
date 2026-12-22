export const INDORE_UNAVAILABLE_MESSAGE =
  'Thank you for your interest in Vitlojas. Our services are currently available only in Indore. We are working hard to expand our services to your location. Please allow us a little more time. We look forward to serving you soon!';

export const INDORE_CENTER_COORDINATES = {
  latitude: 22.7196,
  longitude: 75.8577,
};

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

export const calculateHaversineDistance = (
  lat1?: number | null,
  lon1?: number | null,
  lat2?: number | null,
  lon2?: number | null
): number => {
  if (
    lat1 === undefined || lon1 === undefined || lat2 === undefined || lon2 === undefined ||
    lat1 === null || lon1 === null || lat2 === null || lon2 === null ||
    isNaN(Number(lat1)) || isNaN(Number(lon1)) || isNaN(Number(lat2)) || isNaN(Number(lon2))
  ) {
    return 999;
  }

  const nLat1 = Number(lat1);
  const nLon1 = Number(lon1);
  const nLat2 = Number(lat2);
  const nLon2 = Number(lon2);

  const R = 6371; // Earth radius in km
  const dLat = ((nLat2 - nLat1) * Math.PI) / 180;
  const dLon = ((nLon2 - nLon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((nLat1 * Math.PI) / 180) *
      Math.cos((nLat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  return Math.round(distance * 10) / 10;
};

export interface IndoreValidationResult {
  isIndore: boolean;
  message?: string;
  distanceFromIndoreCenterKm?: number;
}

export const validateIndoreLocation = (
  serviceAddress?: any,
  latitude?: number,
  longitude?: number
): IndoreValidationResult => {
  if (!serviceAddress && (latitude === undefined || latitude === null)) {
    return { isIndore: true };
  }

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
    if (pincode.startsWith('452') || pincode.startsWith('453')) {
      return { isIndore: true };
    }
    if (!city.includes('indore') && !fullText.includes('indore')) {
      return {
        isIndore: false,
        message: INDORE_UNAVAILABLE_MESSAGE,
      };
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

  if (fullText && !fullText.includes('indore')) {
    return {
      isIndore: false,
      message: INDORE_UNAVAILABLE_MESSAGE,
    };
  }

  return { isIndore: true };
};

