import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IAppDailyUsageAttributes,
  IAppDailyUsageCreationAttributes,
} from "../interfaces/app.interface";
import type { ChildInstance } from "./Child";

export type AppDailyUsageInstance = Model<
  IAppDailyUsageAttributes,
  IAppDailyUsageCreationAttributes
> &
  IAppDailyUsageAttributes & {
    child?: ChildInstance;
  };

export type AppDailyUsage = AppDailyUsageInstance;

export type AppDailyUsageModel = ModelStatic<AppDailyUsageInstance>;

export const defineAppDailyUsage = (
  sequelizeInstance: Sequelize = sequelize,
): AppDailyUsageModel => {
  return sequelizeInstance.define<AppDailyUsageInstance>(
    "app_daily_usage",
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
      date: {
        type: DataTypes.STRING(10), // YYYY-MM-DD
        allowNull: false,
      },
      usageSeconds: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      launchCount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      isCurrentlyOpen: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      lastOpenedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      lastClosedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    } as any,
    {
      tableName: "app_daily_usages",
      timestamps: true,
      indexes: [
        {
          unique: true,
          fields: ["childId", "date", "packageName"],
        },
        {
          fields: ["childId", "date"],
        },
      ],
    },
  );
};

export const AppDailyUsage = defineAppDailyUsage(sequelize);
export default AppDailyUsage;

