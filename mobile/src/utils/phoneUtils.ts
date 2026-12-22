/**
 * Extracts a clean 10-digit Indian mobile number from user input (handles optional +91 / 91 prefix).
 */
export const extractIndianMobileDigits = (raw: string): string => {
  const digitsOnly = raw.replace(/\D/g, '');
  if (digitsOnly.length > 10 && digitsOnly.startsWith('91')) {
    return digitsOnly.slice(-10);
  }
  return digitsOnly.slice(0, 10);
};

export const isTenDigitMobile = (digits: string): boolean => {
  return /^\d{10}$/.test(digits);
};
