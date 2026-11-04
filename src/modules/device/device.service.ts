import { DeviceRepository } from "./device.repository";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { NotificationService } from "../notification/notification.service";
import { deriveMonitoringCapability } from "../../helpers/auth";
import { emitToUser } from "../../socket";
import { SOCKET_EVENTS } from "../../constant/socket";
import {
  DEVICE_PROFILE_STALE_AFTER_MS,
  DEVICE_TELEMETRY_MIN_INTERVAL_MS,
  DEVICE_TELEMETRY_EMIT_INTERVAL_MS,
  DEVICE_TELEMETRY_DELTA_FIELDS,
} from "../../constant/device";
import {
  emitDevicePermissionsUpdated,
  emitDeviceProfileUpdated,
} from "../../socket/handlers/device.socket";
import {
  IDevicePermissionsResponse,
  IDeviceProfileAttributes,
  IDeviceProfileReadResponse,
  IDeviceProfileUploadPayload,
  IDeviceProfileUploadResponse,
  IDeviceOnlineStatusUploadPayload,
  IDeviceOnlineStatusResponse,
  IDeviceBatteryUploadPayload,
  IDeviceBatteryResponse,
  IPermissionSnapshot,
} from "../../interfaces/device.interface";

type DeltaSnapshot = Record<(typeof DEVICE_TELEMETRY_DELTA_FIELDS)[number], unknown>;

interface TelemetryCacheEntry {
  lastWriteAt: number;
  lastEmitAt: number;
  lastCapturedAt: Date;
  delta: DeltaSnapshot;
}

/**
 * Process-local throttle state for telemetry writes/emits, keyed by childId.
 * Sockets (and therefore the devices reporting through them) are already
 * pinned to a single server instance in this codebase, so in-memory state
 * is sufficient — no Redis/shared-cache needed for this.
 */
const telemetryCache = new Map<string, TelemetryCacheEntry>();

const buildDeltaSnapshot = (profile: Partial<IDeviceProfileAttributes> | null): DeltaSnapshot => {
  const snapshot = {} as DeltaSnapshot;
  for (const field of DEVICE_TELEMETRY_DELTA_FIELDS) {
    snapshot[field] = profile?.[field] ?? null;
  }
  return snapshot;
};

const hasDelta = (previous: DeltaSnapshot, next: DeltaSnapshot): boolean =>
  DEVICE_TELEMETRY_DELTA_FIELDS.some((field) => previous[field] !== next[field]);

/**
 * Upserts the child's current-status device profile (battery, network, GPS,
 * etc). Shared by both the REST upload endpoint and the live `device:telemetry`
 * socket event — same business rules regardless of channel:
 *   - Writes faster than DEVICE_TELEMETRY_MIN_INTERVAL_MS per child are
 *     acknowledged but skipped, protecting the row from excessive UPDATE churn.
 *   - The parent is only pushed a real-time update on a meaningful field
 *     change or after DEVICE_TELEMETRY_EMIT_INTERVAL_MS of silence, not on
 *     every single accepted write — avoids flooding the parent UI/socket.
 */
export const uploadDeviceProfile = async (
  childId: string,
  payload: IDeviceProfileUploadPayload,
  parentId?: string,
): Promise<IDeviceProfileUploadResponse> => {
  const now = Date.now();
  const cached = telemetryCache.get(childId);

  if (cached && now - cached.lastWriteAt < DEVICE_TELEMETRY_MIN_INTERVAL_MS) {
    return {
      childId,
      lastCapturedAt: cached.lastCapturedAt,
      message: "Report received; most recent update is still fresh, no write needed.",
    };
  }

  const profile = await DeviceRepository.upsertDeviceProfile(childId, payload);
  const lastCapturedAt = profile?.lastCapturedAt ?? new Date();

  const delta = buildDeltaSnapshot(profile);
  const shouldEmit =
    !cached ||
    hasDelta(cached.delta, delta) ||
    now - cached.lastEmitAt >= DEVICE_TELEMETRY_EMIT_INTERVAL_MS;

  telemetryCache.set(childId, {
    lastWriteAt: now,
    lastEmitAt: shouldEmit ? now : (cached?.lastEmitAt ?? now),
    lastCapturedAt,
    delta,
  });

  if (parentId && shouldEmit) {
    emitDeviceProfileUpdated(parentId, {
      childId,
      lastCapturedAt,
    });
  }

  if (parentId && payload.isOnline !== undefined) {
    emitToUser(parentId, SOCKET_EVENTS.CHILD_ONLINE_STATUS_CHANGED, {
      childId,
      isOnline: Boolean(payload.isOnline),
      lastSeenAt: lastCapturedAt.toISOString(),
      networkType: payload.networkType || null,
      wifiSsid: payload.wifiSsid || null,
    });
  }

  return {
    childId,
    lastCapturedAt,
    message: "Device profile stored successfully.",
  };
};

export const updateDeviceOnlineStatus = async (
  childId: string,
  parentId: string,
  payload: IDeviceOnlineStatusUploadPayload,
): Promise<IDeviceOnlineStatusResponse> => {
  const isOnline = Boolean(payload.isOnline);
  const { lastSeenAt } = await DeviceRepository.updateOnlineStatus(childId, isOnline, {
    networkType: payload.networkType,
    wifiSsid: payload.wifiSsid,
  });

  if (parentId) {
    emitToUser(parentId, SOCKET_EVENTS.CHILD_ONLINE_STATUS_CHANGED, {
      childId,
      isOnline,
      lastSeenAt: lastSeenAt.toISOString(),
      networkType: payload.networkType || null,
      wifiSsid: payload.wifiSsid || null,
    });
  }

  return {
    childId,
    isOnline,
    lastSeenAt,
    message: `Child device is now marked as ${isOnline ? "online" : "offline"}.`,
  };
};

export const updateDeviceBattery = async (
  childId: string,
  parentId: string,
  payload: IDeviceBatteryUploadPayload,
): Promise<IDeviceBatteryResponse> => {
  const batteryLevel = Math.max(0, Math.min(100, Math.floor(payload.batteryLevel)));
  const isCharging = Boolean(payload.isCharging);
  const powerSource = payload.powerSource || null;
  const isLowBattery = batteryLevel <= 15 && !isCharging;

  const { lastCapturedAt } = await DeviceRepository.updateBatteryStatus(
    childId,
    batteryLevel,
    isCharging,
    payload.powerSource,
  );

  if (parentId) {
    emitToUser(parentId, SOCKET_EVENTS.CHILD_BATTERY_UPDATED, {
      childId,
      batteryLevel,
      isCharging,
      powerSource,
      isLowBattery,
      timestamp: lastCapturedAt.toISOString(),
    });

    if (isLowBattery) {
      emitToUser(parentId, SOCKET_EVENTS.CHILD_LOW_BATTERY_ALERT, {
        childId,
        batteryLevel,
        isCharging,
        message: `Child phone battery is critically low (${batteryLevel}%).`,
        timestamp: lastCapturedAt.toISOString(),
      });

      NotificationService.dispatchNotification({
        parentId,
        childId,
        type: "LOW_BATTERY",
        title: "Critical Low Battery Alert",
        message: `Child phone battery is critically low (${batteryLevel}%).`,
        severity: "critical",
        data: { batteryLevel, isCharging, powerSource },
      }).catch(() => {});
    }
  }

  return {
    childId,
    batteryLevel,
    isCharging,
    powerSource,
    isLowBattery,
    message: "Battery status updated successfully.",
  };
};

export const getDeviceProfile = async (childId: string): Promise<IDeviceProfileReadResponse> => {
  const profile = await DeviceRepository.findDeviceProfileForChild(childId);
  const permissions = (profile?.permissions as IPermissionSnapshot) ?? {};
  const lastCapturedAt = profile?.lastCapturedAt ?? null;

  const stale =
    !lastCapturedAt ||
    Date.now() - new Date(lastCapturedAt).getTime() > DEVICE_PROFILE_STALE_AFTER_MS;

  return {
    childId,
    profile: profile ? (profile.toJSON() as IDeviceProfileReadResponse["profile"]) : null,
    permissions,
    monitoring: deriveMonitoringCapability(permissions),
    stale,
    lastCapturedAt,
    message: profile
      ? "Device profile retrieved successfully."
      : "No device profile has been reported yet.",
  };
};

export const getChildDeviceProfile = async (
  parentId: string,
  childId: string,
): Promise<IDeviceProfileReadResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  return getDeviceProfile(childId);
};

export const uploadDevicePermissions = async (
  childId: string,
  parentId: string,
  permissions: IPermissionSnapshot,
): Promise<IDevicePermissionsResponse> => {
  const profile = await DeviceRepository.updateDevicePermissions(childId, permissions);

  const savedPermissions = (profile?.permissions as IPermissionSnapshot) ?? permissions;
  const monitoring = deriveMonitoringCapability(savedPermissions);
  const lastCapturedAt = profile?.lastCapturedAt ?? new Date();

  if (parentId) {
    emitDevicePermissionsUpdated(parentId, {
      childId,
      permissions: savedPermissions,
      monitoring,
      lastCapturedAt,
    });
  }

  return {
    childId,
    permissions: savedPermissions,
    monitoring,
    lastCapturedAt,
    message: "Device permissions updated successfully.",
  };
};

export const getDevicePermissions = async (
  childId: string,
): Promise<IDevicePermissionsResponse> => {
  const profile = await DeviceRepository.findDeviceProfileForChild(childId);
  const permissions = (profile?.permissions as IPermissionSnapshot) ?? {};
  const monitoring = deriveMonitoringCapability(permissions);

  return {
    childId,
    permissions,
    monitoring,
    lastCapturedAt: profile?.lastCapturedAt ?? null,
    message: profile
      ? "Device permissions retrieved successfully."
      : "No device permissions have been reported yet.",
  };
};

export const getChildPermissions = async (
  parentId: string,
  childId: string,
): Promise<IDevicePermissionsResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  return getDevicePermissions(childId);
};

export const updateFcmToken = async (
  childId: string,
  fcmToken: string,
): Promise<{ childId: string; message: string }> => {
  await DeviceRepository.updateFcmToken(childId, fcmToken);
  return {
    childId,
    message: "FCM device registration token updated successfully.",
  };
};

export const DeviceService = {
  uploadDeviceProfile,
  updateDeviceOnlineStatus,
  updateDeviceBattery,
  getDeviceProfile,
  getChildDeviceProfile,
  uploadDevicePermissions,
  getDevicePermissions,
  getChildPermissions,
  updateFcmToken,
};

export default DeviceService;
