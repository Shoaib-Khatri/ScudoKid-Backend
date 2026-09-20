import { User, Role, UserSession } from "../../models";
import {
  IUserSessionCreationAttributes,
  RoleType,
} from "../../interfaces/user.interface";

export class AuthRepository {
  static async findByEmail(email: string): Promise<User | null> {
    return User.findOne({
      where: { email },
      include: [{ model: Role, as: "role" }],
    });
  }

  static async findById(id: string): Promise<User | null> {
    return User.findByPk(id, {
      include: [{ model: Role, as: "role" }],
    });
  }

  static async findRoleByName(name: RoleType | string): Promise<Role | null> {
    return Role.findOne({ where: { name } });
  }

  static async create(data: {
    email: string;
    password: string;
    roleId?: number;
  }): Promise<User> {
    // If roleId is omitted, Sequelize's defaultValue: 1 in the model definition takes effect
    return User.create(data as any);
  }

  static async updatePassword(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await User.update({ password: passwordHash }, { where: { id: userId } });
  }

  static async markUserVerified(userId: string): Promise<void> {
    await User.update({ isVerified: true }, { where: { id: userId } });
  }

  // --- Session Management ---

  static async createSession(
    data: IUserSessionCreationAttributes,
  ): Promise<UserSession> {
    return UserSession.create(data);
  }

  static async findLatestOtpSession(
    userId: string,
    purpose?: string,
  ): Promise<UserSession | null> {
    const whereClause: Record<string, any> = {
      userId,
      isActive: true,
    };
    if (purpose) {
      whereClause.otpPurpose = purpose;
    }

    return UserSession.findOne({
      where: whereClause,
      order: [["createdAt", "DESC"]],
    });
  }

  static async verifySession(sessionId: string, token?: string): Promise<void> {
    const updateData: Record<string, any> = {
      isOtpVerified: true,
      lastActiveAt: new Date(),
    };
    if (token) {
      updateData.token = token;
    }
    await UserSession.update(updateData, { where: { id: sessionId } });
  }

  static async invalidateAllSessions(userId: string): Promise<void> {
    await UserSession.update(
      { isActive: false },
      { where: { userId, isActive: true } },
    );
  }
}

export default AuthRepository;
