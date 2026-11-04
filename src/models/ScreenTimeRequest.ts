import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IScreenTimeRequestAttributes,
  IScreenTimeRequestCreationAttributes,
} from "../interfaces/screenTime.interface";
import type { ChildInstance } from "./Child";

export type ScreenTimeRequestInstance = Model<
  IScreenTimeRequestAttributes,
  IScreenTimeRequestCreationAttributes
> &
  IScreenTimeRequestAttributes & {
    child?: ChildInstance;
  };

export type ScreenTimeRequest = ScreenTimeRequestInstance;

export type ScreenTimeRequestModel = ModelStatic<ScreenTimeRequestInstance>;

export const defineScreenTimeRequest = (
  sequelizeInstance: Sequelize = sequelize,
): ScreenTimeRequestModel => {
  return sequelizeInstance.define<ScreenTimeRequestInstance>(
    "screen_time_request",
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
      requestedMinutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      grantedMinutes: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      reason: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM("PENDING", "ACCEPTED", "REJECTED"),
        allowNull: false,
        defaultValue: "PENDING",
      },
      responseNote: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      respondedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    } as any,
    {
      tableName: "screen_time_requests",
      timestamps: true,
      indexes: [
        {
          fields: ["childId", "status"],
        },
      ],
    },
  );
};

export const ScreenTimeRequest = defineScreenTimeRequest(sequelize);
export default ScreenTimeRequest;

