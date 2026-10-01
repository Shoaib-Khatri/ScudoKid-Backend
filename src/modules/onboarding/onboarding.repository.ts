import { OnboardingValidator } from "./validate";
import { User } from "../../models/User";
import { Child } from "../../models/Child";
import { IStep1ParentPayload, IStep2ChildPayload } from "../../interfaces/onboarding.interface";
/**
 * Finds a user by primary key ID.
 */
export const findUserById = async (userId: string): Promise<User | null> => {
  return (await User.findByPk(userId)) as User | null;
};

/**
 * Finds a user by primary key ID or throws a 404 Boom error.
 */
export const findUserOrThrow = async (userId: string): Promise<User> => {
  const user = await findUserById(userId);
  return OnboardingValidator.ensureUserExists(user);
};

/**
 * Updates parent profile details directly in the users table.
 */
export const updateParentDetails = async (
  userId: string,
  payload: IStep1ParentPayload,
  nextStep: number,
): Promise<User | null> => {
  const updateFields: Record<string, any> = {
    name: payload.parentName,
    phoneNo: payload.phoneNo,
    country: payload.country,
    city: payload.city,
    relationship: payload.relationship,
    onboardingStep: nextStep,
  };

  if (payload.image !== undefined) {
    updateFields.image = payload.image;
  }

  await User.update(updateFields, { where: { id: userId } });
  return (await User.findByPk(userId)) as User | null;
};

/**
 * Updates a user's onboarding step and completed flag.
 */
export const updateUserProgress = async (
  userId: string,
  onboardingStep: number,
  isOnboarded?: boolean,
): Promise<void> => {
  const updateData: Record<string, any> = { onboardingStep };
  if (typeof isOnboarded === "boolean") {
    updateData.isOnboarded = isOnboarded;
  }
  await User.update(updateData, { where: { id: userId } });
};

/**
 * Creates a new child profile linked to the parent.
 */
export const createChild = async (
  parentId: string,
  payload: IStep2ChildPayload,
): Promise<Child> => {
  return (await Child.create({
    parentId,
    name: payload.childName,
    dob: payload.dob,
    gender: payload.gender,
    phoneNo: payload.phoneNo ?? null,
    image: payload.image ?? null,
  })) as Child;
};

/**
 * Retrieves complete user with their registered children.
 */
export const getUserWithChildren = async (userId: string): Promise<User | null> => {
  return (await User.findByPk(userId, {
    include: [{ model: Child, as: "children" }],
  })) as User | null;
};

/**
 * Finds a specific child belonging to a specific parent.
 */
export const findChildByIdAndParent = async (
  childId: string,
  parentId: string,
): Promise<Child | null> => {
  return (await Child.findOne({
    where: { id: childId, parentId },
  })) as Child | null;
};

/**
 * Finds a child belonging to a specific parent, or throws a 404 Boom error.
 * Shared by every flow that must ensure the requesting parent owns the child
 * before acting on it (pairing-code retrieval/regeneration, unpairing).
 */
export const findChildForParentOrThrow = async (
  childId: string,
  parentId: string,
): Promise<Child> => {
  OnboardingValidator.ensureValidUuid(childId, "Child ID");
  const child = await findChildByIdAndParent(childId, parentId);
  return OnboardingValidator.ensureChildBelongsToParent(child);
};

/**
 * Finds a child by their active pairing code.
 */
export const findChildByPairingCode = async (code: string): Promise<Child | null> => {
  return (await Child.findOne({
    where: { pairingCode: code.trim().toUpperCase() },
  })) as Child | null;
};

/**
 * Updates a child's 6-character pairing code and expiration timestamp.
 */
export const updateChildPairingCode = async (
  childId: string,
  pairingCode: string,
  pairingCodeExpiresAt: Date,
): Promise<Child | null> => {
  await Child.update({ pairingCode, pairingCodeExpiresAt }, { where: { id: childId } });
  return (await Child.findByPk(childId)) as Child | null;
};

/**
 * Marks a child as successfully linked to a device.
 */
export const linkChildDevice = async (
  childId: string,
  deviceInfo: Record<string, any>,
): Promise<Child | null> => {
  await Child.update(
    {
      isLinked: true,
      linkedAt: new Date(),
      deviceInfo,
      pairingCode: null,
      pairingCodeExpiresAt: null,
    },
    { where: { id: childId } },
  );
  return (await Child.findByPk(childId)) as Child | null;
};

/**
 * Unlinks a child from its paired device, clearing device metadata.
 */
export const unlinkChildDevice = async (childId: string): Promise<Child | null> => {
  await Child.update(
    {
      isLinked: false,
      linkedAt: null,
      deviceInfo: null,
    },
    { where: { id: childId } },
  );
  return (await Child.findByPk(childId)) as Child | null;
};

// Function-based repository object export
export const OnboardingRepository = {
  findUserById,
  findUserOrThrow,
  updateParentDetails,
  updateUserProgress,
  createChild,
  getUserWithChildren,
  findChildByIdAndParent,
  findChildForParentOrThrow,
  findChildByPairingCode,
  updateChildPairingCode,
  linkChildDevice,
  unlinkChildDevice,
};
