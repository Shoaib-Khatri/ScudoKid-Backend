import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IScreenTimeUsageAttributes,
  IScreenTimeUsageCreationAttributes,
} from "../interfaces/screenTime.interface";
import type { ChildInstance } from "./Child";

export type ScreenTimeUsageInstance = Model<
  IScreenTimeUsageAttributes,
  IScreenTimeUsageCreationAttributes
> &
  IScreenTimeUsageAttributes & {
    child?: ChildInstance;
  };

export type ScreenTimeUsage = ScreenTimeUsageInstance;

export type ScreenTimeUsageModel = ModelStatic<ScreenTimeUsageInstance>;

export const defineScreenTimeUsage = (
  sequelizeInstance: Sequelize = sequelize,
): ScreenTimeUsageModel => {
  return sequelizeInstance.define<ScreenTimeUsageInstance>(
    "screen_time_usage",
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
      date: {
        type: DataTypes.STRING(10), // YYYY-MM-DD
        allowNull: false,
      },
      screenTimeSeconds: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      unlockCount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      lastReportedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    } as any,
    {
      tableName: "screen_time_daily_usages",
      timestamps: true,
      indexes: [
        {
          unique: true,
          fields: ["childId", "date"],
        },
      ],
    },
  );
};

export const ScreenTimeUsage = defineScreenTimeUsage(sequelize);
export default ScreenTimeUsage;

