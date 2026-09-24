/**
 * A reported device profile is considered stale once it is older than this.
 * Parents see `stale: true` when the child app has stopped reporting.
 */
export const DEVICE_PROFILE_STALE_AFTER_MS = 24 * 60 * 60 * 1000;