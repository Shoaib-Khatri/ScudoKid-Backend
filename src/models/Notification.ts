import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  INotificationAttributes,
  INotificationCreationAttributes,
} from "../interfaces/notification.interface";
import type { UserInstance } from "./User";
import type { ChildInstance } from "./Child";

export type NotificationInstance = Model<
  INotificationAttributes,
  INotificationCreationAttributes
> &
  INotificationAttributes & {
    parent?: UserInstance;
    child?: ChildInstance;
  };

export type Notification = NotificationInstance;

export type NotificationModel = ModelStatic<NotificationInstance>;

export const defineNotification = (
  sequelizeInstance: Sequelize = sequelize,
): NotificationModel => {
  return sequelizeInstance.define<NotificationInstance>(
    "notification",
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
      childId: {
        type: DataTypes.UUID,
        allowNull: true,
        references: {
          model: "children",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      type: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      title: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      message: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      severity: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "info",
      },
      data: {
        type: DataTypes.JSONB,
        allowNull: true,
      },
      isRead: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      readAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    } as any,
    {
      tableName: "notifications",
      timestamps: true,
      indexes: [
        {
          fields: ["parentId", "isRead"],
        },
        {
          fields: ["parentId", "createdAt"],
        },
        {
          fields: ["childId"],
        },
      ],
    },
  );
};

export const Notification = defineNotification(sequelize);
export default Notification;

