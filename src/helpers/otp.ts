import { logger } from "../config/logger";
import { AuthRepository } from "../modules/auth/auth.repository";
import { IClientInfo, OtpPurposeType } from "../interfaces/user.interface";
import { sendOtpEmail } from "../services/email.service";
import { FALLBACK_OTP, OTP_EXPIRY_MINUTES } from "../config/env";

/**
 * Generates a 6-digit numeric OTP code.
 */
export const generateOtp = (length = 6): string => {
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length) - 1;
  return Math.floor(min + Math.random() * (max - min + 1)).toString();
};

/**
 * Whether an OTP is the configured fallback code — a fixed OTP that always
 * verifies, for local/QA testing without a working SMTP setup (dev-only).
 */
export const isFallbackOtp = (otp: string): boolean =>
  Boolean(FALLBACK_OTP) && otp.trim() === FALLBACK_OTP;

/**
 * Validates whether the given OTP matches the saved OTP or the configured fallback OTP.
 */
export const isOtpValid = (inputOtp: string, storedOtp?: string | null): boolean => {
  if (!inputOtp) return false;
  const cleanInput = inputOtp.trim();
  if (isFallbackOtp(cleanInput)) {
    return true;
  }
  if (storedOtp && cleanInput === storedOtp.trim()) {
    return true;
  }
  return false;
};

/**
 * Generates a new OTP, stores session metadata, and sends the email template.
 */
export const issueOtpSession = async (
  user: { id: string; email: string },
  purpose: OtpPurposeType,
  clientInfo: IClientInfo,
): Promise<void> => {
  const otp = generateOtp();
  const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await AuthRepository.createSession({
    userId: user.id,
    otp,
    otpExpiresAt,
    otpPurpose: purpose,
    isOtpVerified: false,
    ...clientInfo,
  });

  try {
    await sendOtpEmail(user.email, otp, purpose);
  } catch (error: any) {
    logger.error({ err: error, purpose, email: user.email }, "Failed to send OTP email");
  }
};
