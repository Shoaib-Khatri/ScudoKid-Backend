import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";
import {
  IRoleAttributes,
  IRoleCreationAttributes,
  RoleType,
} from "../interfaces/user.interface";

export class Role
  extends Model<IRoleAttributes, IRoleCreationAttributes>
  implements IRoleAttributes
{
  declare id: number;
  declare name: RoleType;
  declare description?: string | null;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Role.init(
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
  },
  {
    sequelize,
    tableName: "roles",
    modelName: "role",
    timestamps: true,
  },
);

export default Role;
