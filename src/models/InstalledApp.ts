import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IInstalledAppAttributes,
  IInstalledAppCreationAttributes,
} from "../interfaces/app.interface";
import type { ChildInstance } from "./Child";

export type InstalledAppInstance = Model<IInstalledAppAttributes, IInstalledAppCreationAttributes> &
  IInstalledAppAttributes & {
    child?: ChildInstance;
  };

export type InstalledApp = InstalledAppInstance;

export type InstalledAppModel = ModelStatic<InstalledAppInstance>;

export const defineInstalledApp = (sequelizeInstance: Sequelize = sequelize): InstalledAppModel => {
  return sequelizeInstance.define<InstalledAppInstance>(
    "installed_app",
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
      packageName: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      appName: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      versionName: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      versionCode: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      icon: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      category: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      isSystemApp: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      isBlocked: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      isCurrentlyOpen: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      lastUsedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      dailyUsageSeconds: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      blockedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      installedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      lastSeenAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
      uninstalledAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    } as any,
    {
      tableName: "installed_apps",
      timestamps: true,
      indexes: [
        {
          unique: true,
          fields: ["childId", "packageName"],
        },
      ],
    },
  );
};

export const InstalledApp = defineInstalledApp(sequelize);
export default InstalledApp;
