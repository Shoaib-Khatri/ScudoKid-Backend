import { randomInt, createHash } from "node:crypto";
import QRCode from "qrcode";
import { PAIRING_CHARSET, PAIRING_CODE_LENGTH } from "../constant/pairing";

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
