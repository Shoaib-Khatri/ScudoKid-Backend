import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IBlockedCategoryAttributes,
  IBlockedCategoryCreationAttributes,
} from "../interfaces/website.interface";
import type { ChildInstance } from "./Child";

export type BlockedCategoryInstance = Model<
  IBlockedCategoryAttributes,
  IBlockedCategoryCreationAttributes
> &
  IBlockedCategoryAttributes & {
    child?: ChildInstance;
  };

export type BlockedCategory = BlockedCategoryInstance;

export type BlockedCategoryModel = ModelStatic<BlockedCategoryInstance>;

export const defineBlockedCategory = (
  sequelizeInstance: Sequelize = sequelize,
): BlockedCategoryModel => {
  return sequelizeInstance.define<BlockedCategoryInstance>(
    "blocked_category",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      childId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
          model: "children",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      description: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      isBlocked: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      isCustom: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      blockedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
    } as any,
    {
      tableName: "blocked_web_categories",
      timestamps: true,
      indexes: [
        {
          unique: true,
          fields: ["childId", "name"],
        },
      ],
    },
  );
};

export const BlockedCategory = defineBlockedCategory(sequelize);
export default BlockedCategory;

