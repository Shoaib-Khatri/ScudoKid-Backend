import { DeviceProfile, DeviceProfileInstance } from "../../models/DeviceProfile";
import { Child } from "../../models/Child";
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
  const now = new Date();

  const permissions = {
    ...(existing?.permissions || {}),
    ...(payload.permissions || {}),
  };

  const isOnline = payload.isOnline !== undefined ? payload.isOnline : true;

  await DeviceProfile.upsert({
    childId,
    ...payload,
    isOnline,
    lastSeenAt: now,
    permissions,
    lastCapturedAt: now,
  });

  await Child.update(
    {
      isOnline,
      lastSeenAt: now,
    },
    { where: { id: childId } },
  );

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

export const updateOnlineStatus = async (
  childId: string,
  isOnline: boolean,
  extra?: { networkType?: string; wifiSsid?: string },
): Promise<{ isOnline: boolean; lastSeenAt: Date }> => {
  const lastSeenAt = new Date();
  await Promise.all([
    Child.update({ isOnline, lastSeenAt }, { where: { id: childId } }),
    DeviceProfile.upsert({
      childId,
      isOnline,
      lastSeenAt,
      ...(extra?.networkType ? { networkType: extra.networkType } : {}),
      ...(extra?.wifiSsid ? { wifiSsid: extra.wifiSsid } : {}),
      lastCapturedAt: lastSeenAt,
    }),
  ]);
  return { isOnline, lastSeenAt };
};

export const updateBatteryStatus = async (
  childId: string,
  batteryLevel: number,
  isCharging?: boolean,
  powerSource?: string,
): Promise<{ batteryLevel: number; isCharging: boolean; powerSource: string | null; lastCapturedAt: Date }> => {
  const lastCapturedAt = new Date();
  const charging = isCharging !== undefined ? Boolean(isCharging) : false;
  const source = powerSource || null;

  await DeviceProfile.upsert({
    childId,
    batteryLevel,
    isCharging: charging,
    ...(source ? { powerSource: source } : {}),
    lastCapturedAt,
  });

  return { batteryLevel, isCharging: charging, powerSource: source, lastCapturedAt };
};

export const DeviceRepository = {
  findDeviceProfileForChild,
  upsertDeviceProfile,
  updateDevicePermissions,
  updateFcmToken,
  updateOnlineStatus,
  updateBatteryStatus,
};

export const DeviceProfileRepository = DeviceRepository;
export default DeviceRepository;
