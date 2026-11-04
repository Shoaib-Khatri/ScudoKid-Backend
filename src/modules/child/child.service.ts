import { ChildRepository } from "./child.repository";
import { OnboardingValidator } from "../onboarding/validate";
import { ChildInstance, Child } from "../../models/Child";
import { deriveMonitoringCapability } from "../../helpers/auth";
import { emitToDevice, emitToUser } from "../../socket";
import { SOCKET_EVENTS } from "../../constant/socket";
import { FirebaseService } from "../../services/firebase.service";
import { IChildPoliciesResponse } from "../../interfaces/child.interface";
import { ScreenTimeService } from "../screenTime/screenTime.service";

export const formatChildWithProfile = (child: ChildInstance) => {
  const childJson = child.toJSON ? child.toJSON() : (child as any);
  const profile = childJson.deviceProfile;
  const permissions = profile?.permissions ?? {};
  const monitoring = deriveMonitoringCapability(permissions);

  const batteryLevel = profile?.batteryLevel ?? childJson.deviceInfo?.batteryLevel ?? null;
  const isCharging = profile?.isCharging ?? childJson.deviceInfo?.isCharging ?? null;
  const isOnline = Boolean(childJson.isOnline || profile?.isOnline);
  const lastSeenAt = childJson.lastSeenAt || profile?.lastSeenAt || null;

  const result: Record<string, any> = {
    ...childJson,
    isOnline,
    lastSeenAt,
    battery:
      batteryLevel !== null ? { level: batteryLevel, isCharging: Boolean(isCharging) } : null,
    monitoring,
  };

  if (Array.isArray(childJson.installedApps)) {
    const totalApps = childJson.installedApps.length;
    const blockedApps = childJson.installedApps.filter((app: any) => Boolean(app.isBlocked));
    const totalBlocked = blockedApps.length;

    result.appStats = {
      totalInstalled: totalApps,
      totalBlocked,
    };
    result.blockedApps = blockedApps;
  }

  return result;
};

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

export const getChildById = async (parentId: string, childId: string): Promise<any> => {
  const child = await ChildRepository.findChildByIdAndParentWithProfile(childId, parentId);
  OnboardingValidator.ensureChildBelongsToParent(child);

  return {
    ...formatChildWithProfile(child!),
    message: "Child information retrieved successfully.",
  };
};

export const lockChildDevice = async (
  parentId: string,
  childId: string,
  isLocked: boolean,
  reason?: string,
): Promise<{
  childId: string;
  isDeviceLocked: boolean;
  deviceLockedAt: Date | string | null;
  deviceLockReason: string | null;
  message: string;
}> => {
  const child = await ChildRepository.findChildByIdAndParentWithProfile(childId, parentId);
  OnboardingValidator.ensureChildBelongsToParent(child);

  const lockReason = isLocked ? reason?.trim() || "Your device is locked by your parent." : null;
  const updatedChild = await ChildRepository.updateChildLockStatus(
    childId,
    parentId,
    isLocked,
    lockReason,
  );

  const eventName = isLocked
    ? SOCKET_EVENTS.DEVICE_REMOTE_LOCK
    : SOCKET_EVENTS.DEVICE_REMOTE_UNLOCK;
  const pushType = isLocked ? "DEVICE_LOCK" : "DEVICE_UNLOCK";
  const timestamp = new Date().toISOString();

  const commandPayload = {
    childId,
    isLocked,
    reason: lockReason,
    timestamp,
  };

  // 1. Instant Socket.IO delivery to Child device
  emitToDevice(childId, eventName, commandPayload);

  // 2. High-priority FCM silent data push (wakes Doze mode & queues if phone is off)
  await FirebaseService.sendDataPushToChild(childId, pushType, commandPayload);

  // 3. Real-time Socket.IO emission to parent user room
  emitToUser(parentId, SOCKET_EVENTS.PARENT_CHILD_LOCK_UPDATED, {
    childName: child!.name,
    ...commandPayload,
  });

  return {
    childId,
    isDeviceLocked: isLocked,
    deviceLockedAt: updatedChild?.deviceLockedAt || null,
    deviceLockReason: updatedChild?.deviceLockReason || null,
    message: `Child device was ${isLocked ? "locked" : "unlocked"} successfully.`,
  };
};

/**
 * Returns active enforcement policies for a child device:
 * - Device remote lock status (isDeviceLocked, deviceLockedAt, deviceLockReason)
 * - Blocked application package names
 * - Blocked website domains (individual rules + preset category domains)
 * - Active blocked categories
 */
export const getChildPolicies = async (childId: string): Promise<IChildPoliciesResponse> => {
  const [{ child, blockedPackages, blockedWebsites, blockedCategories }, screenTime] =
    await Promise.all([
      ChildRepository.findChildPolicies(childId),
      ScreenTimeService.calculateSummary(childId),
    ]);

  return {
    childId,
    isOnline: Boolean(child?.isOnline),
    lastSeenAt: child?.lastSeenAt || null,
    isDeviceLocked: Boolean(child?.isDeviceLocked),
    deviceLockedAt: child?.deviceLockedAt || null,
    deviceLockReason: child?.deviceLockReason || null,
    blockedPackages,
    totalBlocked: blockedPackages.length,
    blockedWebsites,
    totalBlockedWebsites: blockedWebsites.length,
    blockedCategories,
    totalBlockedCategories: blockedCategories.length,
    screenTime,
    message: "Active child policies retrieved successfully.",
  };
};

/**
 * Parent fetching active enforcement policies for a linked child
 */
export const getChildPoliciesByParent = async (
  parentId: string,
  childId: string,
): Promise<IChildPoliciesResponse> => {
  const child = await Child.findOne({ where: { id: childId, parentId } });
  OnboardingValidator.ensureChildBelongsToParent(child);

  return getChildPolicies(childId);
};

export const ChildService = {
  getAllChildren,
  getChildById,
  lockChildDevice,
  getChildPolicies,
  getChildPoliciesByParent,
};

export default ChildService;
