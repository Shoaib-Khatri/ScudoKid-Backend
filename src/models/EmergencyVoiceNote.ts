import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IEmergencyVoiceNoteAttributes,
  IEmergencyVoiceNoteCreationAttributes,
} from "../interfaces/emergency.interface";
import type { UserInstance } from "./User";
import type { ChildInstance } from "./Child";

export type EmergencyVoiceNoteInstance = Model<
  IEmergencyVoiceNoteAttributes,
  IEmergencyVoiceNoteCreationAttributes
> &
  IEmergencyVoiceNoteAttributes & {
    parent?: UserInstance;
    child?: ChildInstance;
  };

export type EmergencyVoiceNote = EmergencyVoiceNoteInstance;

export type EmergencyVoiceNoteModel = ModelStatic<EmergencyVoiceNoteInstance>;

export const defineEmergencyVoiceNote = (
  sequelizeInstance: Sequelize = sequelize,
): EmergencyVoiceNoteModel => {
  return sequelizeInstance.define<EmergencyVoiceNoteInstance>(
    "emergency_voice_note",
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
        allowNull: false,
        references: {
          model: "children",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      audioUrl: {
        type: DataTypes.STRING(500),
        allowNull: false,
      },
      durationSeconds: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      title: {
        type: DataTypes.STRING(255),
        allowNull: false,
        defaultValue: "Emergency Voice Message",
      },
      message: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      overrideSilent: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      volume: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 100,
      },
      status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: "SENT",
      },
      deliveredAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      playedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      acknowledgedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      failureReason: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    } as any,
    {
      tableName: "emergency_voice_notes",
      timestamps: true,
      indexes: [
        {
          fields: ["parentId", "createdAt"],
        },
        {
          fields: ["childId", "createdAt"],
        },
        {
          fields: ["status"],
        },
      ],
    },
  );
};

export const EmergencyVoiceNote = defineEmergencyVoiceNote(sequelize);
export default EmergencyVoiceNote;

