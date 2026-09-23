import { randomInt, createHash } from "node:crypto";
import QRCode from "qrcode";

/**
 * 31 Unambiguous uppercase alphanumeric characters.
 * Excludes characters that look similar (0 vs O, 1 vs I vs L).
 */
const PAIRING_CHARSET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Default pairing code validity: 10 minutes in milliseconds
 */
export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;

/**
 * Default pairing code validity in seconds
 */
export const PAIRING_CODE_TTL_SECONDS = 600;

/**
 * Generates a 6-character cryptographically secure uppercase random pairing code.
 */
export const generatePairingCode = (length = 6): string => {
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
  const content =
    typeof payload === "string" ? payload : JSON.stringify(payload);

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

/**
 * Checks if a pairing code timestamp has expired.
 */
export const isPairingCodeExpired = (expiresAt?: Date | null): boolean => {
  if (!expiresAt) return true;
  return new Date(expiresAt).getTime() <= Date.now();
};

/**
 * Calculates remaining validity in seconds.
 */
export const getRemainingSeconds = (expiresAt?: Date | null): number => {
  if (!expiresAt) return 0;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.floor(diffMs / 1000));
};
