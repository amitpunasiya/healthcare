import { z } from 'zod';

export const indianPhoneRegex = /^[6-9]\d{9}$/;
export const gmailRegex = /^[a-zA-Z0-9._%+-]+@(gmail|googlemail)\.com$/i;
export const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export const cleanPhoneNumber = (raw: string): string => {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/^\+91/, '').replace(/^0+/, '').replace(/\D/g, '').slice(-10);
};

export const isGmailAddress = (email: string): boolean => {
  if (!email || typeof email !== 'string') return false;
  return gmailRegex.test(email.trim());
};

export const phoneSchema = z
  .string({ required_error: 'Phone number is required' })
  .trim()
  .transform(cleanPhoneNumber)
  .refine((v) => indianPhoneRegex.test(v), 'Please enter a valid 10-digit Indian mobile number starting with 6-9');

export const gmailSchema = z
  .string({ required_error: 'Gmail ID is required' })
  .trim()
  .toLowerCase()
  .min(5)
  .max(120)
  .refine((v) => gmailRegex.test(v), 'Only valid Gmail IDs (@gmail.com) are accepted for registration');

export const emailSchema = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .min(5)
  .max(120)
  .refine((v) => emailRegex.test(v), 'Invalid email format');

export const otpDigitsSchema = z
  .string({ required_error: 'OTP is required' })
  .trim()
  .regex(/^\d{6}$/, 'OTP must be 6 numeric digits');

export const sendOtpSchema = z.object({
  phone: phoneSchema,
  expectedRole: z.string().optional(),
});

export const verifyLoginOtpSchema = z.object({
  phone: phoneSchema,
  otp: otpDigitsSchema.optional(),
  accountId: z.string().uuid().optional(),
  accountSelectionToken: z.string().min(10).optional(),
  expectedRole: z.string().optional(),
}).refine((d) => Boolean(d.otp || d.accountSelectionToken), {
  message: 'Either OTP or accountSelectionToken is required',
});

export const verifyRegisterOtpSchema = z.object({
  phone: phoneSchema,
  otp: otpDigitsSchema,
});

export const registerUserSchema = z.object({
  email: gmailSchema,
  phone: phoneSchema,
  fullName: z.string().trim().min(2).max(120).optional(),
  phoneVerificationToken: z.string().optional(),
  phoneOtp: otpDigitsSchema.optional(),
  referralCode: z.string().trim().max(32).optional(),
  password: z.string().min(6).max(128).optional(),
}).passthrough();

export const adminLoginSchema = z.object({
  email: emailSchema.optional(),
  phone: z.string().optional(),
  password: z.string().optional(),
  otp: z.string().optional(),
  expectedRole: z.string().optional(),
}).passthrough();

export const refreshTokenSchema = z.object({
  refreshToken: z.string({ required_error: 'refreshToken is required' }).trim().min(20),
});

export const changePhoneSendSchema = z.object({
  newPhone: phoneSchema,
});

export const changePhoneVerifySchema = z.object({
  newPhone: phoneSchema,
  otp: otpDigitsSchema,
});

export const adminBlockSchema = z.object({
  reason: z.string().trim().min(3, 'Reason is required (min 3 characters)').max(500),
});
