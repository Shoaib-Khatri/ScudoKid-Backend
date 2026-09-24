/**
 * 31 Unambiguous uppercase alphanumeric characters.
 * Excludes characters that look similar (0 vs O, 1 vs I vs L).
 */
export const PAIRING_CHARSET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export const PAIRING_CODE_LENGTH = 6;

/**
 * Default pairing code validity: 10 minutes.
 */
export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;
export const PAIRING_CODE_TTL_SECONDS = PAIRING_CODE_TTL_MS / 1000;

/**
 * Short-lived pairing-session token issued by /initiate, presented to /confirm.
 * Bound to the same validity window as the pairing code itself.
 */
export const PAIRING_SESSION_TTL_SECONDS = PAIRING_CODE_TTL_SECONDS;

/**
 * Long-lived JWT issued to a child device once pairing is confirmed.
 */
export const CHILD_DEVICE_TOKEN_TTL = "365d";

export const PAIRING_SESSION_PURPOSE = "pairing_session";
export const CHILD_DEVICE_SESSION_PURPOSE = "child_device_session";
