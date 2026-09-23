import bcrypt from "bcryptjs";
import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import { Request } from "express";
import { User } from "../models";
import { AuthRepository } from "../modules/auth/auth.repository";
import { AuthValidator } from "../modules/auth/validate";
import { IAuthResponse } from "../interfaces/auth.interface";
import {
  IClientInfo,
  OtpPurposeType,
  RoleType,
} from "../interfaces/user.interface";
import { sendOtpEmail } from "../services/email.service";

export interface ITokenPayload extends JwtPayload {
  id: string;
  email?: string;
  role?: string;
  purpose?: string;
}

const JWT_SECRET =
  process.env.JWT_SECRET ||
  "scudokid_jwt_default_secret_key_change_in_production";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";
const SALT_ROUNDS = 10;
export const FALLBACK_OTP = process.env.FALLBACK_OTP || "794613";
const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES) || 10;

/**
 * Hashes a raw plain text password using bcrypt.
 */
export const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, SALT_ROUNDS);
};

/**
 * Compares a raw plain text password with a stored bcrypt hash.
 */
export const comparePassword = async (
  password: string,
  hash: string,
): Promise<boolean> => {
  if (!password || !hash) return false;
  return bcrypt.compare(password, hash);
};

/**
 * Generates a 6-digit numeric OTP code.
 */
export const generateOtp = (length = 6): string => {
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length) - 1;
  return Math.floor(min + Math.random() * (max - min + 1)).toString();
};

/**
 * Validates whether the given OTP matches the saved OTP or the configured fallback OTP.
 */
export const isOtpValid = (
  inputOtp: string,
  storedOtp?: string | null,
): boolean => {
  if (!inputOtp) return false;
  const cleanInput = inputOtp.trim();
  if (cleanInput === FALLBACK_OTP) {
    return true;
  }
  if (storedOtp && cleanInput === storedOtp.trim()) {
    return true;
  }
  return false;
};

/**
 * Extracts device, OS, platform, IP, and user-agent metadata from the Express Request.
 */
export const extractClientInfo = (req: Request): IClientInfo => {
  const userAgent = (req.headers["user-agent"] as string) || "";
  const platformHeader =
    (req.headers["x-platform"] as string) ||
    (req.headers["sec-ch-ua-platform"] as string);
  const osHeader = (req.headers["x-os"] as string) || "";
  const ipAddress =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0].trim() ||
    req.socket.remoteAddress ||
    "";

  let platform = platformHeader ? platformHeader.replace(/"/g, "") : "";
  if (!platform) {
    if (/android/i.test(userAgent)) platform = "Android";
    else if (/iphone|ipad|ipod/i.test(userAgent)) platform = "iOS";
    else if (/windows/i.test(userAgent)) platform = "Windows";
    else if (/macintosh|mac os x/i.test(userAgent)) platform = "macOS";
    else if (/linux/i.test(userAgent)) platform = "Linux";
    else platform = "Web";
  }

  return {
    deviceInfo:
      (req.body?.deviceInfo as string) ||
      (req.headers["x-device-info"] as string) ||
      platform,
    platform,
    os: osHeader || platform,
    ipAddress,
    userAgent,
  };
};

/**
 * Sign a new access token for a user.
 */
export const signAccessToken = (
  payload: {
    id: string;
    email?: string;
    role?: string;
    purpose?: string;
    [key: string]: any;
  },
  expiresIn: string | number = JWT_EXPIRES_IN,
): string => {
  const options: SignOptions = {
    expiresIn: expiresIn as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, JWT_SECRET, options);
};

/**
 * Verify and decode an access token. Throws an error if invalid or expired.
 */
export const verifyAccessToken = (token: string): ITokenPayload => {
  return jwt.verify(token, JWT_SECRET) as ITokenPayload;
};

/**
 * Strips sensitive fields (like password) and returns the public user object.
 */
export const toSafeUser = (user: User): IAuthResponse["user"] => {
  const { password: _, ...safeUser } = user.toJSON();
  return safeUser as IAuthResponse["user"];
};

/**
 * Standardizes JWT access token generation across auth flows.
 */
export const createAuthToken = (user: User, purpose?: string): string => {
  return signAccessToken({
    id: user.id,
    email: user.email,
    role: user.role?.name || "parent",
    ...(purpose ? { purpose } : {}),
  });
};

/**
 * Validates whether an OTP session has expired.
 */
export const isSessionExpired = (
  expiresAt?: Date | null,
  otp = "",
): boolean => {
  if (otp.trim() === FALLBACK_OTP) return false;
  return Boolean(expiresAt && new Date() > expiresAt);
};

/**
 * Resolves a role string or numeric ID into a database roleId.
 */
export const resolveRoleId = async (
  role: RoleType | number,
): Promise<number> => {
  if (typeof role === "number") {
    return role;
  }
  const foundRole = AuthValidator.ensureRoleExists(
    await AuthRepository.findRoleByName(role),
  );
  return foundRole.id;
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
    console.error(
      `⚠️ Failed to send ${purpose} email to ${user.email}:`,
      error?.message || error,
    );
  }
};

export default {
  hashPassword,
  comparePassword,
  generateOtp,
  isOtpValid,
  extractClientInfo,
  signAccessToken,
  verifyAccessToken,
  toSafeUser,
  createAuthToken,
  isSessionExpired,
  resolveRoleId,
  issueOtpSession,
  FALLBACK_OTP,
};
