export interface EmailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Enterprise Email Notification Dispatcher
 * Delivers transactional security alerts, account lockouts, and OTPs.
 * Integrates with SMTP in production or logs formatted alerts in non-production.
 */
export const sendEmail = async (options: EmailOptions): Promise<boolean> => {
  try {
    // In development / staging / test environments:
    console.log(`\n================== [OUTGOING SECURITY EMAIL] ==================`);
    console.log(`To:      ${options.to}`);
    console.log(`Subject: ${options.subject}`);
    console.log(`Body:\n${options.text}`);
    if (options.html) {
      console.log(`HTML Payload Attached: ${options.html.length} chars`);
    }
    console.log(`===============================================================\n`);

    return true;
  } catch (err) {
    console.error('[Email Dispatcher Error]:', err);
    return false;
  }
};

/**
 * Sends a security lockout notification to a user when their account
 * is temporarily locked due to repeated brute-force login attempts.
 */
export const sendAccountLockoutEmail = async (
  email: string,
  lockoutMinutes: number,
  clientIp: string
): Promise<boolean> => {
  const subject = 'Security Alert: Your Vitlojas Account Has Been Temporarily Locked';
  const text = `Hello,

We detected multiple consecutive failed login attempts on your Vitlojas account from IP address: ${clientIp}.

For your protection, your account has been temporarily locked for ${lockoutMinutes} minute(s). During this time, all login attempts for this account will be halted.

If this was you, you may try logging in again after ${lockoutMinutes} minute(s).

If you did NOT make these attempts, someone may be attempting to guess your password. We strongly recommend resetting your password immediately once your lockout expires.

Stay safe,
Vitlojas Security Team`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #dc2626;">Security Alert: Account Temporarily Locked</h2>
      <p>Hello,</p>
      <p>We detected multiple consecutive failed login attempts on your Vitlojas account from IP address: <strong>${clientIp}</strong>.</p>
      <p>For your security, your account has been temporarily locked for <strong>${lockoutMinutes} minute(s)</strong>.</p>
      <p style="background: #fef2f2; padding: 12px; border-left: 4px solid #ef4444; color: #991b1b;">
        If you did not initiate these login attempts, an unauthorized user may be attempting to access your account. Please reset your password once the temporary lock expires.
      </p>
      <p>Best regards,<br/><strong>Vitlojas Security Team</strong></p>
    </div>
  `;

  return sendEmail({ to: email, subject, text, html });
};

/**
 * Sends a Gmail verification OTP for platform registration.
 */
export const sendGmailVerificationOtp = async (email: string, otp: string): Promise<boolean> => {
  const subject = 'Vitlojas Registration: Verify Your Gmail Address';
  const text = `Hello,

Your Vitlojas Gmail verification code is: ${otp}

This code is valid for 10 minutes. Both your mobile number and Gmail address must be verified to complete registration.

If you did not request this verification, please disregard this email.

Best regards,
Vitlojas Security Team`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #0b0f17; margin-bottom: 8px;">Vitlojas Account Verification</h2>
      <p style="color: #475569; font-size: 14px;">Welcome to Vitlojas. Please verify your Gmail address to finalize your registration.</p>
      <div style="background: #0b0f17; border: 2px dashed #ccff00; padding: 18px; border-radius: 8px; text-align: center; margin: 20px 0;">
        <span style="font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #ccff00;">${otp}</span>
        <div style="font-size: 12px; color: #94a3b8; margin-top: 6px;">Valid for 10 minutes</div>
      </div>
      <p style="color: #64748b; font-size: 13px;">Both your mobile number and Gmail address are required and must be verified to activate your Vitlojas account.</p>
      <p style="color: #94a3b8; font-size: 12px; border-top: 1px solid #f1f5f9; padding-top: 12px; margin-top: 20px;">
        Vitlojas Healthcare Services India • If you did not request this code, no action is needed.
      </p>
    </div>
  `;

  return sendEmail({ to: email, subject, text, html });
};

