/**
 * A reported device profile is considered stale once it is older than this.
 * Parents see `stale: true` when the child app has stopped reporting.
 */
export const DEVICE_PROFILE_STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Minimum time between persisted telemetry writes for a single child.
 * Pings arriving faster than this are acknowledged but not written to the
 * DB, protecting the device_profiles row from excessive UPDATE churn.
 */
export const DEVICE_TELEMETRY_MIN_INTERVAL_MS = 10 * 1000;

/**
 * Upper bound on how long a parent can go without a live telemetry push,
 * even with no meaningful change — a "still alive" heartbeat ceiling.
 */
export const DEVICE_TELEMETRY_EMIT_INTERVAL_MS = 60 * 1000;

/**
 * Fields whose change alone is worth an immediate real-time push to the
 * parent, independent of the heartbeat ceiling above.
 */
export const DEVICE_TELEMETRY_DELTA_FIELDS = [
  "batteryLevel",
  "isCharging",
  "screenOn",
  "networkType",
] as const;