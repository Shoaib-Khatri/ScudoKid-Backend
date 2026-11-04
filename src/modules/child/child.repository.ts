import { DeviceProfile } from "../../models/DeviceProfile";
import { InstalledApp } from "../../models/InstalledApp";
import { BlockedCategory } from "../../models/BlockedCategory";
import { Child, ChildInstance } from "../../models/Child";
import { WebsiteRepository } from "../website/website.repository";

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
): Promise<{
  child: ChildInstance | null;
  blockedPackages: string[];
  blockedWebsites: string[];
  blockedCategories: string[];
}> => {
  const [child, blockedApps, blockedWebsites, blockedCategories] = await Promise.all([
    Child.findByPk(childId, {
      attributes: ["id", "isDeviceLocked", "deviceLockedAt", "deviceLockReason", "isOnline", "lastSeenAt"],
    }),
    InstalledApp.findAll({
      where: {
        childId,
        isBlocked: true,
        uninstalledAt: null,
      },
      attributes: ["packageName"],
    }),
    WebsiteRepository.resolveAllBlockedDomainsForChild(childId),
    BlockedCategory.findAll({
      where: {
        childId,
        isBlocked: true,
      },
      attributes: ["name"],
    }),
  ]);

  return {
    child: child as ChildInstance | null,
    blockedPackages: blockedApps.map((app) => app.packageName),
    blockedWebsites,
    blockedCategories: blockedCategories.map((c) => c.name),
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
