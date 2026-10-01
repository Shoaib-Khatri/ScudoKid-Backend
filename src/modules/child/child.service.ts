import { ChildRepository } from "./child.repository";
import { OnboardingValidator } from "../onboarding/validate";
import { ChildInstance } from "../../models/Child";
import { deriveMonitoringCapability } from "../../helpers/auth";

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

export const ChildService = {
  getAllChildren,
  getChildById,
};
