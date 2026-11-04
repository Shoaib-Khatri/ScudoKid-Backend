import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IWebsiteAccessLogAttributes,
  IWebsiteAccessLogCreationAttributes,
} from "../interfaces/website.interface";
import type { ChildInstance } from "./Child";

export type WebsiteAccessLogInstance = Model<
  IWebsiteAccessLogAttributes,
  IWebsiteAccessLogCreationAttributes
> &
  IWebsiteAccessLogAttributes & {
    child?: ChildInstance;
  };

export type WebsiteAccessLog = WebsiteAccessLogInstance;

export type WebsiteAccessLogModel = ModelStatic<WebsiteAccessLogInstance>;

export const defineWebsiteAccessLog = (
  sequelizeInstance: Sequelize = sequelize,
): WebsiteAccessLogModel => {
  return sequelizeInstance.define<WebsiteAccessLogInstance>(
    "website_access_log",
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
      url: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      domain: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      category: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      browser: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      action: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: "BLOCKED",
      },
      attemptedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    } as any,
    {
      tableName: "website_access_logs",
      timestamps: true,
      indexes: [
        {
          fields: ["childId", "attemptedAt"],
        },
      ],
    },
  );
};

export const WebsiteAccessLog = defineWebsiteAccessLog(sequelize);
export default WebsiteAccessLog;
