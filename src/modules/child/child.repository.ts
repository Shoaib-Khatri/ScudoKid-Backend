import { DeviceProfile } from "../../models/DeviceProfile";
import { InstalledApp } from "../../models/InstalledApp";
import { Child, ChildInstance } from "../../models/Child";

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
      {
        model: InstalledApp,
        as: "installedApps",
        where: { uninstalledAt: null },
        required: false,
      },
    ],
    order: [
      [{ model: InstalledApp, as: "installedApps" }, "isBlocked", "DESC"],
      [{ model: InstalledApp, as: "installedApps" }, "appName", "ASC"],
    ],
  })) as ChildInstance | null;
};

export const updateChildLockStatus = async (
  childId: string,
  parentId: string,
  isLocked: boolean,
  reason?: string | null,
): Promise<ChildInstance | null> => {
  const child = await Child.findOne({ where: { id: childId, parentId } });
  if (!child) return null;

  const now = new Date();
  await child.update({
    isDeviceLocked: isLocked,
    deviceLockedAt: isLocked ? now : null,
    deviceLockReason: isLocked ? reason || "Your device is locked by your parent." : null,
  });

  return child;
};

export const findChildPolicies = async (
  childId: string,
): Promise<{ child: ChildInstance | null; blockedPackages: string[] }> => {
  const [child, blockedApps] = await Promise.all([
    Child.findByPk(childId, {
      attributes: ["id", "isDeviceLocked", "deviceLockedAt", "deviceLockReason"],
    }),
    InstalledApp.findAll({
      where: {
        childId,
        isBlocked: true,
        uninstalledAt: null,
      },
      attributes: ["packageName"],
    }),
  ]);

  return {
    child: child as ChildInstance | null,
    blockedPackages: blockedApps.map((app) => app.packageName),
  };
};

export const ChildRepository = {
  findAllChildrenByParentId,
  findAllChildren,
  findChildByIdAndParentWithProfile,
  updateChildLockStatus,
  findChildPolicies,
};

export default ChildRepository;
