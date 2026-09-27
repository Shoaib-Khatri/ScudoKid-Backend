import { randomInt, createHash } from "node:crypto";
import { Request } from "express";
import Boom from "@hapi/boom";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { logger } from "../config/logger";
import { AuthRepository } from "../modules/auth/auth.repository";
import { AuthValidator } from "../modules/auth/validate";
import { IClientInfo, OtpPurposeType, RoleType } from "../interfaces/user.interface";
import {
  IMonitoringCapability,
  IMonitoringReport,
  IPermissionSnapshot,
  MonitoringCapabilityKey,
  PermissionStatus,
} from "../interfaces/device.interface";
import { sendOtpEmail } from "../services/email.service";
import { BCRYPT_SALT_ROUNDS, FALLBACK_OTP, OTP_EXPIRY_MINUTES } from "../config/env";
import { PAIRING_CHARSET, PAIRING_CODE_LENGTH } from "../constant/pairing";
import { PERMISSION_REGISTRY } from "../constant/permissions";

export * from "./jwt";

// ─── Role Helpers ───────────────────────────────────────────────────────────

/**
 * Resolves a role string or numeric ID into a database roleId.
 */
export const resolveRoleId = async (role: RoleType | number): Promise<number> => {
  if (typeof role === "number") {
    return role;
  }
  const foundRole = AuthValidator.ensureRoleExists(await AuthRepository.findRoleByName(role));
  return foundRole.id;
};

// ─── Password Helpers ───────────────────────────────────────────────────────

/**
 * Hashes a raw plain text password using bcrypt.
 */
export const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
};

/**
 * Compares a raw plain text password with a stored bcrypt hash.
 */
export const comparePassword = async (password: string, hash: string): Promise<boolean> => {
  if (!password || !hash) return false;
  return bcrypt.compare(password, hash);
};

// ─── Client Info Helpers ────────────────────────────────────────────────────

const PLATFORM_PATTERNS: Array<[RegExp, string]> = [
  [/android/i, "Android"],
  [/iphone|ipad|ipod/i, "iOS"],
  [/windows/i, "Windows"],
  [/macintosh|mac os x/i, "macOS"],
  [/linux/i, "Linux"],
];

const detectPlatform = (userAgent: string): string =>
  PLATFORM_PATTERNS.find(([pattern]) => pattern.test(userAgent))?.[1] || "Web";

/**
 * Extracts device, OS, platform, IP, and user-agent metadata from the Express Request.
 */
export const extractClientInfo = (req: Request): IClientInfo => {
  const userAgent = (req.headers["user-agent"] as string) || "";
  const platformHeader =
    (req.headers["x-platform"] as string) || (req.headers["sec-ch-ua-platform"] as string);
  const osHeader = (req.headers["x-os"] as string) || "";
  const ipAddress =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0].trim() ||
    req.socket.remoteAddress ||
    "";

  const platform = platformHeader ? platformHeader.replace(/"/g, "") : detectPlatform(userAgent);

  return {
    deviceInfo:
      (req.body?.deviceInfo as string) || (req.headers["x-device-info"] as string) || platform,
    platform,
    os: osHeader || platform,
    ipAddress,
    userAgent,
  };
};

// ─── OTP Helpers ────────────────────────────────────────────────────────────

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
    logger.info({ email: user.email, purpose }, "OTP email successfully dispatched");
  } catch (error) {
    logger.error({ err: error, purpose, email: user.email }, "Failed to send OTP email");
    if (!FALLBACK_OTP) {
      throw Boom.badGateway("Failed to send OTP email. Please try again later.");
    }
  }
};

// ─── Pairing Helpers ────────────────────────────────────────────────────────

/**
 * Generates a cryptographically secure uppercase random pairing code.
 */
export const generatePairingCode = (length = PAIRING_CODE_LENGTH): string => {
  let result = "";
  const charsetLength = PAIRING_CHARSET.length;
  for (let i = 0; i < length; i++) {
    result += PAIRING_CHARSET[randomInt(charsetLength)];
  }
  return result;
};

/**
 * Generates a high-quality Base64 PNG Data URL QR code for immediate rendering in <img> tags.
 */
export const generateQrCodeDataUrl = async (
  payload: string | Record<string, unknown>,
): Promise<string> => {
  const content = typeof payload === "string" ? payload : JSON.stringify(payload);

  return QRCode.toDataURL(content, {
    errorCorrectionLevel: "M",
    margin: 2,
    scale: 8,
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
  });
};

/**
 * Hashes a pairing code so it can be bound to a pairing-session token without
 * storing the raw code anywhere.
 */
export const hashPairingCode = (code: string): string => {
  return createHash("sha256").update(code).digest("hex");
};

// ─── Monitoring Capability Helpers ──────────────────────────────────────────

/**
 * Order matters: the first entry is the primary permission — a "denied"/"revoked"
 * primary makes the whole capability unavailable, while a granted primary with
 * missing supplementary permissions only degrades it.
 */
export const CAPABILITY_PERMISSIONS: Record<MonitoringCapabilityKey, readonly string[]> = {
  location: ["ACCESS_FINE_LOCATION", "ACCESS_BACKGROUND_LOCATION"],
  screenTime: ["PACKAGE_USAGE_STATS"],
  appInventory: ["QUERY_ALL_PACKAGES"],
  sos: ["ACCESS_FINE_LOCATION", "FOREGROUND_SERVICE_SPECIAL_USE", "RECEIVE_BOOT_COMPLETED"],
};

const PRIMARY_PERMISSIONS: Record<MonitoringCapabilityKey, string> = {
  location: "ACCESS_FINE_LOCATION",
  screenTime: "PACKAGE_USAGE_STATS",
  appInventory: "QUERY_ALL_PACKAGES",
  sos: "ACCESS_FINE_LOCATION",
};

const permissionLabel = (name: string): string => PERMISSION_REGISTRY[name]?.label ?? name;

export const statusOf = (
  permissions: IPermissionSnapshot | null | undefined,
  name: string,
): PermissionStatus => permissions?.[name]?.status ?? "not_requested";

export const isGranted = (
  permissions: IPermissionSnapshot | null | undefined,
  name: string,
): boolean => statusOf(permissions, name) === "granted";

const latestCheckedAt = (permissions: IPermissionSnapshot | null | undefined): string | undefined =>
  Object.values(permissions ?? {}).reduce<string | undefined>((latest, entry) => {
    if (!entry?.updatedAt) return latest;
    return !latest || entry.updatedAt > latest ? entry.updatedAt : latest;
  }, undefined);

const buildCapability = (
  capability: MonitoringCapabilityKey,
  permissions: IPermissionSnapshot | null | undefined,
): IMonitoringCapability => {
  const required = CAPABILITY_PERMISSIONS[capability];
  const primary = PRIMARY_PERMISSIONS[capability];
  const lastCheckedAt = latestCheckedAt(permissions);
  const checked = lastCheckedAt ? { lastCheckedAt } : {};

  const primaryStatus = statusOf(permissions, primary);
  if (primaryStatus === "denied" || primaryStatus === "revoked") {
    return {
      available: false,
      status: "unavailable",
      requiredPermission: primary,
      reason: `${permissionLabel(primary)} permission is ${primaryStatus}`,
      ...checked,
    };
  }

  const missing = required.filter((name) => !isGranted(permissions, name));
  if (missing.length === 0) {
    return { available: true, status: "available", ...checked };
  }

  const reason = missing
    .map((name) => {
      const status = statusOf(permissions, name);
      return status === "not_requested"
        ? `${permissionLabel(name)} has not been granted yet`
        : `${permissionLabel(name)} permission is ${status}`;
    })
    .join("; ");

  return { available: true, status: "degraded", reason, ...checked };
};

export const deriveMonitoringCapability = (
  permissions?: IPermissionSnapshot | null,
): IMonitoringReport => {
  const capabilities = Object.keys(CAPABILITY_PERMISSIONS) as MonitoringCapabilityKey[];
  return capabilities.reduce((report, key) => {
    report[key] = buildCapability(key, permissions);
    return report;
  }, {} as IMonitoringReport);
};

// ─── Time Helpers ───────────────────────────────────────────────────────────

// Checks whether a timestamp has passed.
export const isExpired = (expiresAt: Date | null | undefined, whenMissing: boolean): boolean => {
  if (!expiresAt) return whenMissing;
  return new Date() > new Date(expiresAt);
};

// Calculates remaining validity in seconds, floored at 0.
export const remainingSeconds = (expiresAt?: Date | null): number => {
  if (!expiresAt) return 0;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.floor(diffMs / 1000));
};
