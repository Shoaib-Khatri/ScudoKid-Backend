import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IScreenTimeRoutineAttributes,
  IScreenTimeRoutineCreationAttributes,
} from "../interfaces/screenTime.interface";
import type { ChildInstance } from "./Child";

export type ScreenTimeRoutineInstance = Model<
  IScreenTimeRoutineAttributes,
  IScreenTimeRoutineCreationAttributes
> &
  IScreenTimeRoutineAttributes & {
    child?: ChildInstance;
  };

export type ScreenTimeRoutine = ScreenTimeRoutineInstance;

export type ScreenTimeRoutineModel = ModelStatic<ScreenTimeRoutineInstance>;

export const defineScreenTimeRoutine = (
  sequelizeInstance: Sequelize = sequelize,
): ScreenTimeRoutineModel => {
  return sequelizeInstance.define<ScreenTimeRoutineInstance>(
    "screen_time_routine",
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
      startTime: {
        type: DataTypes.STRING(5), // "HH:mm" e.g. "21:00"
        allowNull: false,
      },
      endTime: {
        type: DataTypes.STRING(5), // "HH:mm" e.g. "07:00"
        allowNull: false,
      },
      daysOfWeek: {
        type: DataTypes.JSONB, // ["MON", "TUE", ...]
        allowNull: false,
        defaultValue: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
      },
      isEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      action: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: "LOCK_DEVICE",
      },
    } as any,
    {
      tableName: "screen_time_routines",
      timestamps: true,
      indexes: [
        {
          fields: ["childId"],
        },
      ],
    },
  );
};

export const ScreenTimeRoutine = defineScreenTimeRoutine(sequelize);
export default ScreenTimeRoutine;

