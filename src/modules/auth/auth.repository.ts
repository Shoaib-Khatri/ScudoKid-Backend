import { Op } from "sequelize";
import { User, Role, UserSession } from "../../models";
import { IUserSessionCreationAttributes, RoleType } from "../../interfaces/user.interface";

/**
 * Finds a user by their email address, including role (case-insensitive and trimmed).
 */
export const findUserByEmail = async (email: string): Promise<User | null> => {
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail) return null;

  return (await User.findOne({
    where: {
      email: {
        [Op.iLike]: cleanEmail,
      },
    },
    include: [{ model: Role, as: "role" }],
  })) as User | null;
};

/**
 * Finds a user by their ID, including their role association.
 */
export const findUserById = async (userId: string): Promise<User | null> => {
  return (await User.findByPk(userId, {
    include: [{ model: Role, as: "role" }],
  })) as User | null;
};

export const findUserWithRoleById = findUserById;

/**
 * Finds a role by its name.
 */
export const findRoleByName = async (name: RoleType | string): Promise<Role | null> => {
  return (await Role.findOne({ where: { name } })) as Role | null;
};

/**
 * Creates a new user record with normalized email.
 */
export const createRegisteredUser = async (data: {
  email: string;
  password: string;
  roleId?: number;
}): Promise<User> => {
  const cleanEmail = (data.email || "").trim().toLowerCase();
  return (await User.create({
    ...data,
    email: cleanEmail,
  } as any)) as User;
};

/**
 * Updates a user's password hash.
 */
export const updateUserPassword = async (userId: string, passwordHash: string): Promise<void> => {
  await User.update({ password: passwordHash }, { where: { id: userId } });
};

/**
 * Marks a user's email as verified.
 */
export const markUserVerified = async (userId: string): Promise<void> => {
  await User.update({ isVerified: true }, { where: { id: userId } });
};

// --- Session Management ---

/**
 * Creates a new user session record.
 */
export const createUserSession = async (
  data: IUserSessionCreationAttributes,
): Promise<UserSession> => {
  return (await UserSession.create(data)) as UserSession;
};

/**
 * Finds the latest active OTP session for a user.
 */
export const findLatestOtpSession = async (
  userId: string,
  purpose?: string,
): Promise<UserSession | null> => {
  const whereClause: Record<string, any> = {
    userId,
    isActive: true,
  };
  if (purpose) {
    whereClause.otpPurpose = purpose;
  }

  return (await UserSession.findOne({
    where: whereClause,
    order: [["createdAt", "DESC"]],
  })) as UserSession | null;
};

/**
 * Verifies a session and optionally stores an access token.
 */
export const verifySession = async (sessionId: string, token?: string): Promise<void> => {
  const updateData: Record<string, any> = {
    isOtpVerified: true,
    lastActiveAt: new Date(),
  };
  if (token) {
    updateData.token = token;
  }
  await UserSession.update(updateData, { where: { id: sessionId } });
};

/**
 * Invalidates all active sessions for a user.
 */
export const invalidateAllSessions = async (userId: string): Promise<void> => {
  await UserSession.update({ isActive: false }, { where: { userId, isActive: true } });
};

// Function-based repository object export
export const AuthRepository = {
  findByEmail: findUserByEmail,
  findById: findUserById,
  findRoleByName,
  create: createRegisteredUser,
  updatePassword: updateUserPassword,
  markUserVerified,
  createSession: createUserSession,
  findLatestOtpSession,
  verifySession,
  invalidateAllSessions,
};
