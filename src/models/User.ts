import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import { IUserAttributes, IUserCreationAttributes } from "../interfaces/user.interface";
import type { RoleInstance } from "./Role";
import type { UserSessionInstance } from "./UserSession";
import type { ChildInstance } from "./Child";
import { ONBOARDING_STEP } from "../constant/onboarding";

export type UserInstance = Model<IUserAttributes, IUserCreationAttributes> &
  IUserAttributes & {
    role?: RoleInstance;
    sessions?: UserSessionInstance[];
    children?: ChildInstance[];
  };

export type User = UserInstance;

export type UserModel = ModelStatic<UserInstance>;

export const defineUser = (sequelizeInstance: Sequelize = sequelize): UserModel => {
  return sequelizeInstance.define<UserInstance>(
    "user",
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
        defaultValue: 1, // Default role is strictly 'parent' (ID: 1)
      },
      isVerified: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      onboardingStep: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: ONBOARDING_STEP.PARENT,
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
    } as any,
    {
      tableName: "users",
      timestamps: true,
    },
  );
};

export const User = defineUser(sequelize);
export default User;
