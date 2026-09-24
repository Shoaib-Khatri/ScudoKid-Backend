import { AuthRepository } from "../modules/auth/auth.repository";
import { AuthValidator } from "../modules/auth/validate";
import { RoleType } from "../interfaces/user.interface";

export * from "./password";
export * from "./jwt";
export * from "./otp";
export * from "./clientInfo";

/**
 * Resolves a role string or numeric ID into a database roleId.
 */
export const resolveRoleId = async (role: RoleType | number): Promise<number> => {
  if (typeof role === "number") {
    return role;
  }
  const foundRole = AuthValidator.ensureRoleExists(await AuthRepository.findRoleByName(role));
  return foundRole.id;
};
