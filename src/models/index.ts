import { User } from "./User";
import { Role } from "./Role";
import { UserSession } from "./UserSession";
import { Child } from "./Child";
import { DeviceProfile } from "./DeviceProfile";
import { InstalledApp } from "./InstalledApp";

// Define associations
User.belongsTo(Role, { foreignKey: "roleId", as: "role" });
Role.hasMany(User, { foreignKey: "roleId", as: "users" });

User.hasMany(UserSession, { foreignKey: "userId", as: "sessions" });
UserSession.belongsTo(User, { foreignKey: "userId", as: "user" });

// Child associations
User.hasMany(Child, { foreignKey: "parentId", as: "children" });
Child.belongsTo(User, { foreignKey: "parentId", as: "parent" });

// Device profile associations
Child.hasOne(DeviceProfile, { foreignKey: "childId", as: "deviceProfile" });
DeviceProfile.belongsTo(Child, { foreignKey: "childId", as: "child" });

// Installed app associations
Child.hasMany(InstalledApp, { foreignKey: "childId", as: "installedApps" });
InstalledApp.belongsTo(Child, { foreignKey: "childId", as: "child" });

export const models = {
  User,
  Role,
  UserSession,
  Child,
  DeviceProfile,
  InstalledApp,
};

export { User, Role, UserSession, Child, DeviceProfile, InstalledApp };

export type Models = typeof models;
