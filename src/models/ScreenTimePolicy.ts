import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IScreenTimePolicyAttributes,
  IScreenTimePolicyCreationAttributes,
} from "../interfaces/screenTime.interface";
import type { ChildInstance } from "./Child";

export type ScreenTimePolicyInstance = Model<
  IScreenTimePolicyAttributes,
  IScreenTimePolicyCreationAttributes
> &
  IScreenTimePolicyAttributes & {
    child?: ChildInstance;
  };

export type ScreenTimePolicy = ScreenTimePolicyInstance;

export type ScreenTimePolicyModel = ModelStatic<ScreenTimePolicyInstance>;

export const defineScreenTimePolicy = (
  sequelizeInstance: Sequelize = sequelize,
): ScreenTimePolicyModel => {
  return sequelizeInstance.define<ScreenTimePolicyInstance>(
    "screen_time_policy",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      childId: {
        type: DataTypes.UUID,
        allowNull: false,
        unique: true,
        references: {
          model: "children",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      dailyLimitMinutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 120, // Default 2 hours
      },
      weekendLimitMinutes: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      isEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      bonusMinutesToday: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      bonusGrantedDate: {
        type: DataTypes.STRING(10), // YYYY-MM-DD
        allowNull: true,
      },
      allowContinueUsageToday: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      continueUsageDate: {
        type: DataTypes.STRING(10), // YYYY-MM-DD
        allowNull: true,
      },
      isPaused: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    } as any,
    {
      tableName: "screen_time_policies",
      timestamps: true,
    },
  );
};

export const ScreenTimePolicy = defineScreenTimePolicy(sequelize);
export default ScreenTimePolicy;

