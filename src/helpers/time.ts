/**
 * Checks whether a timestamp has passed.
 *
 * There's no universal convention for what a *missing* timestamp means — a
 * pairing code with no expiry recorded should read as expired (fail closed),
 * while an OTP session with no expiry recorded should read as not-yet-expired
 * (fail open, matched by the FALLBACK_OTP bypass sitting beside it). Callers
 * must say which they mean via `whenMissing`.
 */
export const isExpired = (expiresAt: Date | null | undefined, whenMissing: boolean): boolean => {
  if (!expiresAt) return whenMissing;
  return new Date() > new Date(expiresAt);
};

/**
 * Calculates remaining validity in seconds, floored at 0.
 */
export const remainingSeconds = (expiresAt?: Date | null): number => {
  if (!expiresAt) return 0;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.floor(diffMs / 1000));
};
