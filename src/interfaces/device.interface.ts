import { Optional } from "sequelize";

export const PERMISSION_STATUSES = ["granted", "denied", "revoked", "not_requested"] as const;

export type PermissionStatus = (typeof PERMISSION_STATUSES)[number];

export interface IPermissionEntry {
  status: PermissionStatus;
  updatedAt?: string;
}

export interface IPermissionSnapshot {
  [permission: string]: IPermissionEntry;
}

export type DevicePurpose = "android" | "ios";

// ==================== DEVICE PROFILE MODEL ====================
export interface IDeviceProfileAttributes {
  id: string;
  childId: string;
  purpose?: DevicePurpose | null;
  os?: string | null;
  osVersion?: string | null;
  sdkVersion?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  totalRam?: number | null;
  totalStorage?: number | null;
  freeStorage?: number | null;
  batteryLevel?: number | null;
  isCharging?: boolean | null;
  powerSource?: string | null;
  screenOn?: boolean | null;
  availableRam?: number | null;
  networkType?: string | null;
  networkStrength?: number | null;
  wifiSsid?: string | null;
  isVpnActive?: boolean | null;
  isGpsEnabled?: boolean | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  rawPayload?: Record<string, unknown> | null;
  isRooted?: boolean | null;
  isEmulator?: boolean | null;
  lockScreenEnabled?: boolean | null;
  adbEnabled?: boolean | null;
  timezone?: string | null;
  language?: string | null;
  carrier?: string | null;
  simState?: string | null;
  airplaneModeOn?: boolean | null;
  fcmToken?: string | null;
  permissions?: IPermissionSnapshot | null;
  isOnline?: boolean;
  lastSeenAt?: Date | null;
  lastCapturedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IDeviceProfileCreationAttributes = Optional<IDeviceProfileAttributes, "id">;

// ==================== DEVICE PROFILE UPLOAD ====================
export interface IDeviceProfileUploadPayload {
  purpose?: DevicePurpose;
  os?: string;
  osVersion?: string;
  sdkVersion?: string;
  manufacturer?: string;
  model?: string;
  totalRam?: number;
  totalStorage?: number;
  freeStorage?: number;
  batteryLevel?: number;
  isCharging?: boolean;
  powerSource?: string;
  screenOn?: boolean;
  availableRam?: number;
  networkType?: string;
  networkStrength?: number;
  wifiSsid?: string;
  isVpnActive?: boolean;
  isGpsEnabled?: boolean;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  rawPayload?: Record<string, unknown>;
  isRooted?: boolean;
  isEmulator?: boolean;
  lockScreenEnabled?: boolean;
  adbEnabled?: boolean;
  timezone?: string;
  language?: string;
  carrier?: string;
  simState?: string;
  airplaneModeOn?: boolean;
  fcmToken?: string;
  permissions?: IPermissionSnapshot;
  isOnline?: boolean;
}

export interface IDeviceOnlineStatusUploadPayload {
  isOnline: boolean;
  networkType?: string;
  wifiSsid?: string;
}

export interface IDeviceOnlineStatusResponse {
  childId: string;
  isOnline: boolean;
  lastSeenAt: Date | string;
  message: string;
}

export interface IDeviceBatteryUploadPayload {
  batteryLevel: number;
  isCharging?: boolean;
  powerSource?: string;
}

export interface IDeviceBatteryResponse {
  childId: string;
  batteryLevel: number;
  isCharging: boolean;
  powerSource: string | null;
  isLowBattery: boolean;
  message: string;
}

// ==================== MONITORING DERIVATION ====================
export type MonitoringCapabilityKey = "location" | "screenTime" | "appInventory" | "sos";

export interface IMonitoringCapability {
  available: boolean;
  status: "available" | "degraded" | "unavailable";
  requiredPermission?: string;
  reason?: string;
  lastCheckedAt?: string;
}

export type IMonitoringReport = Record<MonitoringCapabilityKey, IMonitoringCapability>;

// ==================== RESPONSES ====================
export interface IDeviceProfileUploadResponse {
  childId: string;
  lastCapturedAt?: Date | null;
  message: string;
}

export interface IDeviceProfileReadResponse {
  childId: string;
  profile: IDeviceProfileAttributes | null;
  permissions: IPermissionSnapshot;
  monitoring: IMonitoringReport;
  stale: boolean;
  lastCapturedAt?: Date | null;
  message?: string;
}

export interface IDevicePermissionsUploadPayload {
  permissions: IPermissionSnapshot;
}

export interface IDevicePermissionsResponse {
  childId: string;
  permissions: IPermissionSnapshot;
  monitoring: IMonitoringReport;
  lastCapturedAt?: Date | null;
  message: string;
}
