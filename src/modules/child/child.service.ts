import { ChildRepository, DeviceProfileRepository } from "./child.repository";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { OnboardingValidator } from "../onboarding/validate";
import { ChildInstance } from "../../models/Child";
import { deriveMonitoringCapability } from "../../helpers/auth";
import { DEVICE_PROFILE_STALE_AFTER_MS } from "../../constant/device";
import {
  IDeviceProfileReadResponse,
  IDeviceProfileUploadPayload,
  IDeviceProfileUploadResponse,
} from "../../interfaces/device.interface";

/**
 * Formats a child instance with its attached device profile, battery telemetry, and monitoring capabilities.
 */
export const formatChildWithProfile = (child: ChildInstance) => {
  const childJson = child.toJSON ? child.toJSON() : (child as any);
  const profile = childJson.deviceProfile;
  const permissions = profile?.permissions ?? {};
  const monitoring = deriveMonitoringCapability(permissions);

  const batteryLevel = profile?.batteryLevel ?? childJson.deviceInfo?.batteryLevel ?? null;
  const isCharging = profile?.isCharging ?? childJson.deviceInfo?.isCharging ?? null;

  return {
    ...childJson,
    battery:
      batteryLevel !== null ? { level: batteryLevel, isCharging: Boolean(isCharging) } : null,
    monitoring,
  };
};

/**
 * Retrieves every child info associated with the authenticated parent,
 * including device profiles, battery status, and monitoring telemetry.
 */
export const getAllChildren = async (
  parentId: string,
  userRole?: string,
): Promise<{ total: number; children: any[]; message: string }> => {
  const children =
    userRole === "admin"
      ? await ChildRepository.findAllChildren()
      : await ChildRepository.findAllChildrenByParentId(parentId);

  const formattedChildren = children.map(formatChildWithProfile);

  return {
    total: formattedChildren.length,
    children: formattedChildren,
    message:
      formattedChildren.length > 0
        ? "Children retrieved successfully."
        : "No children found for this account.",
  };
};

/**
 * Retrieves complete info for a specific child belonging to the parent.
 */
export const getChildById = async (parentId: string, childId: string): Promise<any> => {
  const child = await ChildRepository.findChildByIdAndParentWithProfile(childId, parentId);
  OnboardingValidator.ensureChildBelongsToParent(child);

  return {
    ...formatChildWithProfile(child!),
    message: "Child information retrieved successfully.",
  };
};

/**
 * Child app reports its current device profile + permission snapshot.
 * Returns a light acknowledgement; the parent portal reads the full state.
 */
export const uploadDeviceProfile = async (
  childId: string,
  payload: IDeviceProfileUploadPayload,
): Promise<IDeviceProfileUploadResponse> => {
  const profile = await DeviceProfileRepository.upsertDeviceProfile(childId, payload);

  return {
    childId,
    lastCapturedAt: profile?.lastCapturedAt ?? new Date(),
    message: "Device profile stored successfully.",
  };
};

export const getChildDeviceProfile = async (
  parentId: string,
  childId: string,
): Promise<IDeviceProfileReadResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);

  const profile = await DeviceProfileRepository.findDeviceProfileForChild(childId);
  const permissions = profile?.permissions ?? {};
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
      : "No device profile has been reported yet for this child.",
  };
};

export const ChildService = {
  getAllChildren,
  getChildById,
  uploadDeviceProfile,
  getChildDeviceProfile,
};
