import { DeviceProfile, DeviceProfileInstance } from "../../models/DeviceProfile";
import { IDeviceProfileUploadPayload } from "../../interfaces/device.interface";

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

export const findDeviceProfileForChild = async (
  childId: string,
): Promise<DeviceProfileInstance | null> => {
  return (await DeviceProfile.findOne({ where: { childId } })) as DeviceProfileInstance | null;
};

export const DeviceProfileRepository = {
  upsertDeviceProfile,
  findDeviceProfileForChild,
};
