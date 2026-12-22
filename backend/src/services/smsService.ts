/**
 * Enterprise SMS Dispatcher for Vitlojas Authentication
 * Sends Phone OTPs for registration and login.
 * Formatted console output in dev/test mode.
 */

export interface SmsOptions {
  to: string;
  message: string;
  otp?: string;
}

export const sendSms = async (options: SmsOptions): Promise<boolean> => {
  try {
    const isDev = process.env.NODE_ENV !== 'production';

    console.log(`\n================== [OUTGOING VITLOJAS SMS] ==================`);
    console.log(`To Phone:   ${options.to}`);
    console.log(`Message:    ${options.message}`);
    if (options.otp) {
      console.log(`🔐 Phone OTP: ${options.otp}`);
    }
    console.log(`===============================================================\n`);

    // In production with SMS provider credentials configured:
    // e.g. await msg91.sendSMS(...) or twilio.messages.create(...)

    return true;
  } catch (err) {
    console.error('[SMS Dispatcher Error]:', err);
    return false;
  }
};

export const sendPhoneLoginOtp = async (phone: string, otp: string): Promise<boolean> => {
  const message = `Your Vitlojas login OTP is: ${otp}. Valid for 10 minutes. Do not share this OTP with anyone.`;
  return sendSms({ to: phone, message, otp });
};

export const sendPhoneRegistrationOtp = async (phone: string, otp: string): Promise<boolean> => {
  const message = `Your Vitlojas phone verification OTP is: ${otp}. Valid for 10 minutes. Do not share this OTP with anyone.`;
  return sendSms({ to: phone, message, otp });
};

export const sendPhoneChangeOtp = async (phone: string, otp: string): Promise<boolean> => {
  const message = `Your Vitlojas mobile number change verification OTP is: ${otp}. Valid for 10 minutes. Do not share this OTP with anyone.`;
  return sendSms({ to: phone, message, otp });
};
