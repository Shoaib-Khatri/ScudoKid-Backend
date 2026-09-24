import {
  IMonitoringCapability,
  IMonitoringReport,
  IPermissionSnapshot,
  MonitoringCapabilityKey,
  PermissionStatus,
} from "../interfaces/device.interface";
import { PERMISSION_REGISTRY } from "../constant/permissions";

/**
 * Order matters: the first entry is the primary permission — a "denied"/"revoked"
 * primary makes the whole capability unavailable, while a granted primary with
 * missing supplementary permissions only degrades it.
 */
export const CAPABILITY_PERMISSIONS: Record<MonitoringCapabilityKey, readonly string[]> = {
  location: ["ACCESS_FINE_LOCATION", "ACCESS_BACKGROUND_LOCATION"],
  screenTime: ["PACKAGE_USAGE_STATS"],
  appInventory: ["QUERY_ALL_PACKAGES"],
  sos: ["ACCESS_FINE_LOCATION", "FOREGROUND_SERVICE_SPECIAL_USE", "RECEIVE_BOOT_COMPLETED"],
};

const PRIMARY_PERMISSIONS: Record<MonitoringCapabilityKey, string> = {
  location: "ACCESS_FINE_LOCATION",
  screenTime: "PACKAGE_USAGE_STATS",
  appInventory: "QUERY_ALL_PACKAGES",
  sos: "ACCESS_FINE_LOCATION",
};

const permissionLabel = (name: string): string => PERMISSION_REGISTRY[name]?.label ?? name;

export const statusOf = (
  permissions: IPermissionSnapshot | null | undefined,
  name: string,
): PermissionStatus => permissions?.[name]?.status ?? "not_requested";

export const isGranted = (
  permissions: IPermissionSnapshot | null | undefined,
  name: string,
): boolean => statusOf(permissions, name) === "granted";

const latestCheckedAt = (
  permissions: IPermissionSnapshot | null | undefined,
): string | undefined =>
  Object.values(permissions ?? {}).reduce<string | undefined>((latest, entry) => {
    if (!entry?.updatedAt) return latest;
    return !latest || entry.updatedAt > latest ? entry.updatedAt : latest;
  }, undefined);

const buildCapability = (
  capability: MonitoringCapabilityKey,
  permissions: IPermissionSnapshot | null | undefined,
): IMonitoringCapability => {
  const required = CAPABILITY_PERMISSIONS[capability];
  const primary = PRIMARY_PERMISSIONS[capability];
  const lastCheckedAt = latestCheckedAt(permissions);
  const checked = lastCheckedAt ? { lastCheckedAt } : {};

  const primaryStatus = statusOf(permissions, primary);
  if (primaryStatus === "denied" || primaryStatus === "revoked") {
    return {
      available: false,
      status: "unavailable",
      requiredPermission: primary,
      reason: `${permissionLabel(primary)} permission is ${primaryStatus}`,
      ...checked,
    };
  }

  const missing = required.filter((name) => !isGranted(permissions, name));
  if (missing.length === 0) {
    return { available: true, status: "available", ...checked };
  }

  const reason = missing
    .map((name) => {
      const status = statusOf(permissions, name);
      return status === "not_requested"
        ? `${permissionLabel(name)} has not been granted yet`
        : `${permissionLabel(name)} permission is ${status}`;
    })
    .join("; ");

  return { available: true, status: "degraded", reason, ...checked };
};

export const deriveMonitoringCapability = (
  permissions?: IPermissionSnapshot | null,
): IMonitoringReport => {
  const capabilities = Object.keys(CAPABILITY_PERMISSIONS) as MonitoringCapabilityKey[];
  return capabilities.reduce((report, key) => {
    report[key] = buildCapability(key, permissions);
    return report;
  }, {} as IMonitoringReport);
};

export default deriveMonitoringCapability;