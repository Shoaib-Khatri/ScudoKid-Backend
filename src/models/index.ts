import { User, UserModel } from "./User";
import { Role, RoleModel } from "./Role";
import { UserSession, UserSessionModel } from "./UserSession";
import { Child, ChildModel } from "./Child";
import { DeviceProfile, DeviceProfileModel } from "./DeviceProfile";

export interface ModelRegistry {
  User: UserModel;
  Role: RoleModel;
  UserSession: UserSessionModel;
  Child: ChildModel;
  DeviceProfile: DeviceProfileModel;
}

/**
 * Initializes model
 */
export const setupAssociations = (registry: ModelRegistry): void => {
  const { User, Role, UserSession, Child, DeviceProfile } = registry;

  // Role associations
  User.belongsTo(Role, { foreignKey: "roleId", as: "role" });
  Role.hasMany(User, { foreignKey: "roleId", as: "users" });

  // Session associations
  User.hasMany(UserSession, { foreignKey: "userId", as: "sessions" });
  UserSession.belongsTo(User, { foreignKey: "userId", as: "user" });

  // Child associations
  User.hasMany(Child, { foreignKey: "parentId", as: "children" });
  Child.belongsTo(User, { foreignKey: "parentId", as: "parent" });

  // Device profile associations
  Child.hasOne(DeviceProfile, { foreignKey: "childId", as: "deviceProfile" });
  DeviceProfile.belongsTo(Child, { foreignKey: "childId", as: "child" });
};

export const models: ModelRegistry = {
  User,
  Role,
  UserSession,
  Child,
  DeviceProfile,
};

// Set up associations
setupAssociations(models);

export { User, Role, UserSession, Child, DeviceProfile };
export type Models = typeof models;
export default models;
