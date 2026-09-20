import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";
import {
  IChildAttributes,
  IChildCreationAttributes,
} from "../interfaces/onboarding.interface";
import { User } from "./User";

export class Child
  extends Model<IChildAttributes, IChildCreationAttributes>
  implements IChildAttributes
{
  declare id: string;
  declare parentId: string;
  declare name: string;
  declare dob: Date | string;
  declare gender: "male" | "female" | "other" | string;
  declare phoneNo?: string | null;
  declare image?: string | null;

  declare parent?: User;

  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Child.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    parentId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "users",
        key: "id",
      },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    dob: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    gender: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    phoneNo: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    image: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: "children",
    modelName: "child",
    timestamps: true,
  },
);

export default Child;
