import { DeviceProfile, DeviceProfileInstance } from "../../models/DeviceProfile";
import {
  IDeviceProfileUploadPayload,
  IPermissionSnapshot,
} from "../../interfaces/device.interface";

export const findDeviceProfileForChild = async (
  childId: string,
): Promise<DeviceProfileInstance | null> => {
  return (await DeviceProfile.findOne({ where: { childId } })) as DeviceProfileInstance | null;
};

export const upsertDeviceProfile = async (
  childId: string,
  payload: IDeviceProfileUploadPayload,
): Promise<DeviceProfileInstance | null> => {
  const existing = await DeviceProfile.findOne({ where: { childId } });

  const permissions = {
    ...(existing?.permissions || {}),
    ...(payload.permissions || {}),
  };

  await DeviceProfile.upsert({
    childId,
    ...payload,
    permissions,
    lastCapturedAt: new Date(),
  });

  return (await DeviceProfile.findOne({ where: { childId } })) as DeviceProfileInstance | null;
};

export const updateDevicePermissions = async (
  childId: string,
  newPermissions: IPermissionSnapshot,
): Promise<DeviceProfileInstance | null> => {
  const existing = await DeviceProfile.findOne({ where: { childId } });

  const permissions = {
    ...(existing?.permissions || {}),
    ...newPermissions,
  };

  await DeviceProfile.upsert({
    childId,
    permissions,
    lastCapturedAt: new Date(),
  });

  return (await DeviceProfile.findOne({ where: { childId } })) as DeviceProfileInstance | null;
};

export const updateFcmToken = async (
  childId: string,
  fcmToken: string | null,
): Promise<DeviceProfileInstance | null> => {
  await DeviceProfile.upsert({
    childId,
    fcmToken,
    lastCapturedAt: new Date(),
  });
  return findDeviceProfileForChild(childId);
};

export const DeviceRepository = {
  findDeviceProfileForChild,
  upsertDeviceProfile,
  updateDevicePermissions,
  updateFcmToken,
};

export const DeviceProfileRepository = DeviceRepository;
export default DeviceRepository;
