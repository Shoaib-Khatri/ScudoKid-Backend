import {
  MonitoringCapabilityKey,
  PERMISSION_STATUSES,
} from "../interfaces/device.interface";

export { PERMISSION_STATUSES };

export interface IPermissionDefinition {
  label: string;
  capability?: MonitoringCapabilityKey;
  required?: boolean;
}

/**
 * Known Android/iOS permission names ScudoKid relies on, with the monitoring
 * capability each one powers. Single source for the parent portal UI, the
 * backend derivation rules, and the docs.
 */
export const PERMISSION_REGISTRY: Record<string, IPermissionDefinition> = {
  // Location
  ACCESS_FINE_LOCATION: { label: "Precise location", capability: "location", required: true },
  ACCESS_COARSE_LOCATION: { label: "Approximate location", capability: "location" },
  ACCESS_BACKGROUND_LOCATION: { label: "Background location", capability: "location" },
  FOREGROUND_SERVICE_LOCATION: { label: "Foreground location service", capability: "location" },
  // Screen time
  PACKAGE_USAGE_STATS: { label: "Usage access", capability: "screenTime", required: true },
  // App inventory
  QUERY_ALL_PACKAGES: { label: "App inventory access", capability: "appInventory", required: true },
  // Alerts / events
  POST_NOTIFICATIONS: { label: "Notifications" },
  RECEIVE_BOOT_COMPLETED: { label: "Boot receiver", capability: "sos" },
  WAKE_LOCK: { label: "Wake lock", capability: "sos" },
  FOREGROUND_SERVICE: { label: "Foreground service", capability: "sos" },
  FOREGROUND_SERVICE_SPECIAL_USE: { label: "Foreground service (special use)", capability: "sos" },
  REQUEST_IGNORE_BATTERY_OPTIMIZATIONS: { label: "Ignore battery optimizations" },
};

export const CAPABILITY_LABELS: Record<MonitoringCapabilityKey, string> = {
  location: "Location tracking",
  screenTime: "Screen-time monitoring",
  appInventory: "App inventory",
  sos: "SOS & background events",
};

export const KNOWN_PERMISSION_NAMES = Object.keys(PERMISSION_REGISTRY);