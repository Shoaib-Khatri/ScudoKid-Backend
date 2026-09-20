import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";
import {
  IUserSessionAttributes,
  IUserSessionCreationAttributes,
  OtpPurposeType,
} from "../interfaces/user.interface";

export class UserSession
  extends Model<IUserSessionAttributes, IUserSessionCreationAttributes>
  implements IUserSessionAttributes
{
  declare id: string;
  declare userId: string;
  declare token?: string | null;
  declare otp?: string | null;
  declare otpExpiresAt?: Date | null;
  declare otpPurpose?: OtpPurposeType | string | null;
  declare isOtpVerified: boolean;
  declare deviceInfo?: string | null;
  declare platform?: string | null;
  declare os?: string | null;
  declare ipAddress?: string | null;
  declare userAgent?: string | null;
  declare isActive: boolean;
  declare lastActiveAt?: Date | null;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

UserSession.init(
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
  },
  {
    sequelize,
    tableName: "user_sessions",
    modelName: "userSession",
    timestamps: true,
  },
);

export default UserSession;
