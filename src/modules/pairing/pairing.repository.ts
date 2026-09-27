import { Child } from "../../models/Child";
import { PairingValidator } from "./validate";

/**
 * Finds a child by their active pairing code.
 */
export const findChildByPairingCode = async (code: string): Promise<Child | null> => {
  return (await Child.findOne({
    where: { pairingCode: code.trim().toUpperCase() },
  })) as Child | null;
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
 */
export const findChildForParentOrThrow = async (
  childId: string,
  parentId: string,
): Promise<Child> => {
  const child = await findChildByIdAndParent(childId, parentId);
  return PairingValidator.ensureChildBelongsToParent(child);
};

/**
 * Marks a child as successfully linked to a device.
 */
export const linkChildDevice = async (
  childId: string,
  deviceInfo: Record<string, unknown>,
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

export const PairingRepository = {
  findChildByPairingCode,
  findChildByIdAndParent,
  findChildForParentOrThrow,
  linkChildDevice,
  unlinkChildDevice,
};

export default PairingRepository;
