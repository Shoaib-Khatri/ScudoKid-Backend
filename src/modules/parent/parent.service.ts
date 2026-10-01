import Boom from "@hapi/boom";
import { ParentRepository } from "./parent.repository";
import { formatChildWithProfile } from "../child/child.service";
import { IParentDetailsResponse } from "../../interfaces/parent.interface";
import { roleNameOf } from "../../constant/role";

/**
 * Retrieves all details for the authenticated parent, including their
 * account profile, assigned role, and all linked children with live device telemetry.
 */
export const getParentDetails = async (parentId: string): Promise<IParentDetailsResponse> => {
  const user = await ParentRepository.findParentWithDetails(parentId);

  if (!user) {
    throw Boom.notFound("Parent account not found.");
  }

  const roleName = roleNameOf(user);
  if (roleName !== "parent" && roleName !== "admin") {
    throw Boom.forbidden("Only parent accounts can access parent profile details.");
  }

  const userJson = user.toJSON();
  const children = (user.children ?? []).map(formatChildWithProfile);

  return {
    id: userJson.id,
    name: userJson.name ?? null,
    email: userJson.email,
    phoneNo: userJson.phoneNo ?? null,
    country: userJson.country ?? null,
    city: userJson.city ?? null,
    relationship: userJson.relationship ?? null,
    image: userJson.image ?? null,
    role: roleName,
    roleId: userJson.roleId,
    isVerified: Boolean(userJson.isVerified),
    onboardingStep: userJson.onboardingStep,
    isOnboarded: Boolean(userJson.isOnboarded),
    children,
    totalChildren: children.length,
    createdAt: userJson.createdAt,
    updatedAt: userJson.updatedAt,
    message: "Parent details retrieved successfully.",
  };
};

export const ParentService = {
  getParentDetails,
};

export default ParentService;
