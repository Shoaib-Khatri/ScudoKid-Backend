import { RoleType } from "../interfaces/user.interface";

export enum UserRoles {
  PARENT = "parent",
  CHILD = "child",
  ADMIN = "admin",
}

export const DEFAULT_ROLE: RoleType = UserRoles.PARENT;

export const roleNameOf = (user: { role?: { name?: string } | null }): string =>
  user.role?.name || DEFAULT_ROLE;
