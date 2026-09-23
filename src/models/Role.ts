import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IRoleAttributes,
  IRoleCreationAttributes,
  RoleType,
} from "../interfaces/user.interface";

export type RoleInstance = Model<IRoleAttributes, IRoleCreationAttributes> &
  IRoleAttributes;

export type Role = RoleInstance;

export type RoleModel = ModelStatic<RoleInstance>;

export const defineRole = (
  sequelizeInstance: Sequelize = sequelize,
): RoleModel => {
  return sequelizeInstance.define<RoleInstance>(
    "role",
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING(50),
        allowNull: false,
        unique: true,
      },
      description: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    } as any,
    {
      tableName: "roles",
      timestamps: true,
    },
  );
};

export const Role = defineRole(sequelize);
export default Role;
