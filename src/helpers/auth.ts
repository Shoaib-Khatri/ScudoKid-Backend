import bcrypt from "bcryptjs";
import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import { Request } from "express";
import { IClientInfo } from "../interfaces/user.interface";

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
  payload: { id: string; email?: string; role?: string; purpose?: string },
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

export default {
  hashPassword,
  comparePassword,
  generateOtp,
  isOtpValid,
  extractClientInfo,
  signAccessToken,
  verifyAccessToken,
  FALLBACK_OTP,
};
