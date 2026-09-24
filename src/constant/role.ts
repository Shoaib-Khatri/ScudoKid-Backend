import { RoleType } from "../interfaces/user.interface";

export const DEFAULT_ROLE: RoleType = "parent";

/**
 * Resolves a user's role name, falling back to the default role when the
 * association wasn't loaded or is missing.
 */
export const roleNameOf = (user: { role?: { name?: string } | null }): string =>
  user.role?.name || DEFAULT_ROLE;
