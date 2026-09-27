import { DeviceProfile, DeviceProfileInstance } from "../../models/DeviceProfile";
import { Child, ChildInstance } from "../../models/Child";
import { IDeviceProfileUploadPayload } from "../../interfaces/device.interface";

/**
 * Finds all children belonging to a specific parent, including their device profile.
 */
export const findAllChildrenByParentId = async (parentId: string): Promise<ChildInstance[]> => {
  return (await Child.findAll({
    where: { parentId },
    include: [
      {
        model: DeviceProfile,
        as: "deviceProfile",
      },
    ],
    order: [["createdAt", "ASC"]],
  })) as ChildInstance[];
};

/**
 * Finds all children registered in the system (for admin access), including their device profile.
 */
export const findAllChildren = async (): Promise<ChildInstance[]> => {
  return (await Child.findAll({
    include: [
      {
        model: DeviceProfile,
        as: "deviceProfile",
      },
    ],
    order: [["createdAt", "ASC"]],
  })) as ChildInstance[];
};

/**
 * Finds a specific child belonging to a specific parent, including device profile.
 */
export const findChildByIdAndParentWithProfile = async (
  childId: string,
  parentId: string,
): Promise<ChildInstance | null> => {
  return (await Child.findOne({
    where: { id: childId, parentId },
    include: [
      {
        model: DeviceProfile,
        as: "deviceProfile",
      },
    ],
  })) as ChildInstance | null;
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

export const findDeviceProfileForChild = async (
  childId: string,
): Promise<DeviceProfileInstance | null> => {
  return (await DeviceProfile.findOne({ where: { childId } })) as DeviceProfileInstance | null;
};

export const ChildRepository = {
  findAllChildrenByParentId,
  findAllChildren,
  findChildByIdAndParentWithProfile,
  upsertDeviceProfile,
  findDeviceProfileForChild,
};

export const DeviceProfileRepository = ChildRepository;
