export const isDev = process.env.NODE_ENV !== "production";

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

export const CSRF_OPEN_TOKEN = requiredInProd(
  process.env.CSRF_OPEN_TOKEN,
  "CSRF_OPEN_TOKEN",
  "i3jH3zuwZhpfYqaJhRDcrOGksWEaYsr8",
);

export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

export const BCRYPT_SALT_ROUNDS = 10;

export const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES) || 10;

export const FALLBACK_OTP = isDev ? process.env.FALLBACK_OTP || "794613" : undefined;

export const BODY_PARSER_LIMIT = process.env.BODY_PARSER_LIMIT || "50mb";
