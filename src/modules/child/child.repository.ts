import { DeviceProfile } from "../../models/DeviceProfile";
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
    ],
  })) as ChildInstance | null;
};

export const ChildRepository = {
  findAllChildrenByParentId,
  findAllChildren,
  findChildByIdAndParentWithProfile,
};

export default ChildRepository;
