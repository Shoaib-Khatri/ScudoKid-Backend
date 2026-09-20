import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";
import {
  IUserAttributes,
  IUserCreationAttributes,
} from "../interfaces/user.interface";
import { Role } from "./Role";
import { UserSession } from "./UserSession";

export class User
  extends Model<IUserAttributes, IUserCreationAttributes>
  implements IUserAttributes
{
  declare id: string;
  declare name?: string | null;
  declare email: string;
  declare password: string;
  declare roleId: number;
  declare isVerified: boolean;
  declare onboardingStep: number;
  declare isOnboarded: boolean;
  declare phoneNo?: string | null;
  declare country?: string | null;
  declare city?: string | null;
  declare relationship?: string | null;
  declare image?: string | null;

  declare role?: Role;
  declare sessions?: UserSession[];
  declare children?: any[];

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

User.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    roleId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1, // Default role is strictly 'parent' (ID: 1) set in model
    },
    isVerified: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    onboardingStep: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1, // Step 1: Parent Details
    },
    isOnboarded: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    phoneNo: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    country: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    city: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    relationship: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    image: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: "users",
    modelName: "user",
    timestamps: true,
  },
);

export default User;
