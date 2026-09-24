import { DeviceProfileRepository } from "./child.repository";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { deriveMonitoringCapability } from "../../helpers/monitoring";
import { DEVICE_PROFILE_STALE_AFTER_MS } from "../../constant/device";
import {
  IDeviceProfileReadResponse,
  IDeviceProfileUploadPayload,
  IDeviceProfileUploadResponse,
} from "../../interfaces/device.interface";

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
  uploadDeviceProfile,
  getChildDeviceProfile,
};
