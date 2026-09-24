export const isDev = process.env.NODE_ENV !== "production";

/**
 * Throws at startup if a required secret is missing in production, instead of
 * silently falling back to an insecure default. In development, returns the
 * fallback so local setup keeps working without extra configuration.
 */
const requiredInProd = (value: string | undefined, name: string, devFallback: string): string => {
  if (value) return value;
  if (!isDev) {
    throw new Error(`${name} environment variable is required in production`);
  }
  return devFallback;
};

export const JWT_SECRET = requiredInProd(
  process.env.JWT_SECRET,
  "JWT_SECRET",
  "scudokid_jwt_default_secret_key_change_in_production",
);

export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

export const BCRYPT_SALT_ROUNDS = 10;

export const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES) || 10;

/**
 * A fixed OTP that always verifies, for local/QA testing without a working
 * SMTP setup. Only ever active in development — never available in production,
 * regardless of what the env var is set to.
 */
export const FALLBACK_OTP = isDev ? process.env.FALLBACK_OTP || "794613" : undefined;
