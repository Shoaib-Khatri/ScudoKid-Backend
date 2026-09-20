import { User } from "./User";
import { Role } from "./Role";
import { UserSession } from "./UserSession";
import { Child } from "./Child";

// Define associations
User.belongsTo(Role, { foreignKey: "roleId", as: "role" });
Role.hasMany(User, { foreignKey: "roleId", as: "users" });

User.hasMany(UserSession, { foreignKey: "userId", as: "sessions" });
UserSession.belongsTo(User, { foreignKey: "userId", as: "user" });

// Child associations
User.hasMany(Child, { foreignKey: "parentId", as: "children" });
Child.belongsTo(User, { foreignKey: "parentId", as: "parent" });

export const models = {
  User,
  Role,
  UserSession,
  Child,
};

export { User, Role, UserSession, Child };

export type Models = typeof models;
