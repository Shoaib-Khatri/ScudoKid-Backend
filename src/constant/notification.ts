/**
 * Push notification expiration times (Time-To-Live in seconds)
 */
export const expirationTimeFORANDROID = 24 * 60 * 60; // 24 hours (86400 seconds)
export const expirationTimeFORAPNS = 24 * 60 * 60; // 24 hours (86400 seconds)

export const COMMAND_EXPIRATION_ANDROID = 60 * 60; // 1 hour for remote commands

export const NOTIFICATION_CHANNELS = {
  ALERTS: "scudokid_alerts",
  REMOTE_COMMANDS: "scudokid_commands",
  GEOFENCE: "scudokid_geofence",
} as const;

export const DEFAULT_CLICK_ACTION = "FLUTTER_NOTIFICATION_CLICK";
