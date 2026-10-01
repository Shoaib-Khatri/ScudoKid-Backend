import { User, Role, Child, DeviceProfile } from "../../models";

/**
 * Retrieves the full parent user record including their assigned role and
 * registered children (along with device profile telemetry).
 */
export const findParentWithDetails = async (parentId: string): Promise<User | null> => {
  return (await User.findByPk(parentId, {
    attributes: { exclude: ["password"] },
    include: [
      {
        model: Role,
        as: "role",
        attributes: ["id", "name"],
      },
      {
        model: Child,
        as: "children",
        include: [
          {
            model: DeviceProfile,
            as: "deviceProfile",
          },
        ],
      },
    ],
    order: [[{ model: Child, as: "children" }, "createdAt", "ASC"]],
  })) as User | null;
};

export const ParentRepository = {
  findParentWithDetails,
};

export default ParentRepository;
