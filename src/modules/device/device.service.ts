import { DeviceRepository } from "./device.repository";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { deriveMonitoringCapability } from "../../helpers/auth";
import { DEVICE_PROFILE_STALE_AFTER_MS } from "../../constant/device";
import {
  emitDevicePermissionsUpdated,
  emitDeviceProfileUpdated,
} from "../../socket/handlers/device.socket";
import {
  IDevicePermissionsResponse,
  IDeviceProfileReadResponse,
  IDeviceProfileUploadPayload,
  IDeviceProfileUploadResponse,
  IPermissionSnapshot,
} from "../../interfaces/device.interface";

export const uploadDeviceProfile = async (
  childId: string,
  payload: IDeviceProfileUploadPayload,
  parentId?: string,
): Promise<IDeviceProfileUploadResponse> => {
  const profile = await DeviceRepository.upsertDeviceProfile(childId, payload);
  const lastCapturedAt = profile?.lastCapturedAt ?? new Date();

  if (parentId) {
    emitDeviceProfileUpdated(parentId, {
      childId,
      lastCapturedAt,
    });
  }

  return {
    childId,
    lastCapturedAt,
    message: "Device profile stored successfully.",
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

export const DeviceService = {
  uploadDeviceProfile,
  getDeviceProfile,
  getChildDeviceProfile,
  uploadDevicePermissions,
  getDevicePermissions,
  getChildPermissions,
};

export default DeviceService;
