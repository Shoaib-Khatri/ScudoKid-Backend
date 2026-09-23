import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IUserSessionAttributes,
  IUserSessionCreationAttributes,
} from "../interfaces/user.interface";
import type { UserInstance } from "./User";

export type UserSessionInstance = Model<
  IUserSessionAttributes,
  IUserSessionCreationAttributes
> &
  IUserSessionAttributes & {
    user?: UserInstance;
  };

export type UserSession = UserSessionInstance;

export type UserSessionModel = ModelStatic<UserSessionInstance>;

export const defineUserSession = (
  sequelizeInstance: Sequelize = sequelize,
): UserSessionModel => {
  return sequelizeInstance.define<UserSessionInstance>(
    "userSession",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
          model: "users",
          key: "id",
        },
        onDelete: "CASCADE",
      },
      token: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      otp: {
        type: DataTypes.STRING(10),
        allowNull: true,
      },
      otpExpiresAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      otpPurpose: {
        type: DataTypes.STRING(50),
        allowNull: true,
        defaultValue: "verification",
      },
      isOtpVerified: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      deviceInfo: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      platform: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      os: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      ipAddress: {
        type: DataTypes.STRING(45),
        allowNull: true,
      },
      userAgent: {
        type: DataTypes.STRING(500),
        allowNull: true,
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      lastActiveAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
    } as any,
    {
      tableName: "user_sessions",
      timestamps: true,
    },
  );
};

export const UserSession = defineUserSession(sequelize);
export default UserSession;
