/**
 * Geolocation Utility for CarePulse
 * Haversine formula calculation, coordinate validation, and distance formatting.
 */

export interface ICoordinates {
  latitude: number;
  longitude: number;
}

/**
 * Calculates distance in meters between two geographical coordinates using the Haversine formula.
 */
export const calculateDistanceMeters = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number => {
  if (
    typeof lat1 !== 'number' ||
    typeof lon1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lon2 !== 'number'
  ) {
    return 0;
  }

  const R = 6371e3; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δφ = toRad(lat2 - lat1);
  const Δλ = toRad(lon2 - lon1);

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
};

/**
 * Formats distance in meters to a human-readable string:
 * e.g., "850 m away", "1.2 km away", "350 m away".
 */
export const formatDistance = (meters: number): string => {
  if (!meters || meters < 0 || isNaN(meters)) return 'Location pending';
  if (meters < 1000) {
    return `${Math.round(meters)} m away`;
  }
  const km = (meters / 1000).toFixed(1);
  return `~${km} km away`;
};

/**
 * Validates that latitude and longitude are within standard geographical boundaries.
 */
export const isValidCoordinate = (lat: number, lng: number): boolean => {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (isNaN(lat) || isNaN(lng)) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
};

/**
 * Basic spoofing / jump detector: checks if distance traveled between timestamps implies impossible speeds (> 180 km/h).
 */
export const isImpossibleJump = (
  prevLat: number,
  prevLng: number,
  prevTime: Date | number,
  newLat: number,
  newLng: number,
  newTime: Date | number
): boolean => {
  const t1 = prevTime instanceof Date ? prevTime.getTime() : prevTime;
  const t2 = newTime instanceof Date ? newTime.getTime() : newTime;
  const timeDeltaSeconds = Math.abs(t2 - t1) / 1000;

  if (timeDeltaSeconds < 1) return false; // Ignore instant sub-second duplicate bursts

  const distanceMeters = calculateDistanceMeters(prevLat, prevLng, newLat, newLng);
  const speedKmh = (distanceMeters / timeDeltaSeconds) * 3.6;

  // Speeds over 200 km/h for urban transit are flagged as GPS jump/teleport
  return speedKmh > 200;
};

/**
 * Checks whether a location timestamp is older than threshold (default 120 seconds = 2 minutes).
 */
export const isLocationStale = (timestamp: Date | string | number, maxAgeSeconds = 120): boolean => {
  const time = timestamp instanceof Date ? timestamp.getTime() : new Date(timestamp).getTime();
  const now = Date.now();
  return (now - time) > maxAgeSeconds * 1000;
};
