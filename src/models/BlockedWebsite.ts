import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IBlockedWebsiteAttributes,
  IBlockedWebsiteCreationAttributes,
} from "../interfaces/website.interface";
import type { ChildInstance } from "./Child";

export type BlockedWebsiteInstance = Model<
  IBlockedWebsiteAttributes,
  IBlockedWebsiteCreationAttributes
> &
  IBlockedWebsiteAttributes & {
    child?: ChildInstance;
  };

export type BlockedWebsite = BlockedWebsiteInstance;

export type BlockedWebsiteModel = ModelStatic<BlockedWebsiteInstance>;

export const defineBlockedWebsite = (
  sequelizeInstance: Sequelize = sequelize,
): BlockedWebsiteModel => {
  return sequelizeInstance.define<BlockedWebsiteInstance>(
    "blocked_website",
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
      domain: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      url: {
        type: DataTypes.STRING(1000),
        allowNull: true,
      },
      title: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      category: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      isBlocked: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      blockedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: DataTypes.NOW,
      },
    } as any,
    {
      tableName: "blocked_websites",
      timestamps: true,
      indexes: [
        {
          unique: true,
          fields: ["childId", "domain"],
        },
      ],
    },
  );
};

export const BlockedWebsite = defineBlockedWebsite(sequelize);
export default BlockedWebsite;

