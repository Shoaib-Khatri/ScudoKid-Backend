import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import {
  IDeviceProfileAttributes,
  IDeviceProfileCreationAttributes,
} from "../interfaces/device.interface";
import type { ChildInstance } from "./Child";

export type DeviceProfileInstance = Model<
  IDeviceProfileAttributes,
  IDeviceProfileCreationAttributes
> &
  IDeviceProfileAttributes & {
    child?: ChildInstance;
  };

export type DeviceProfile = DeviceProfileInstance;

export type DeviceProfileModel = ModelStatic<DeviceProfileInstance>;

export const defineDeviceProfile = (
  sequelizeInstance: Sequelize = sequelize,
): DeviceProfileModel => {
  return sequelizeInstance.define<DeviceProfileInstance>(
    "device_profile",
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
      purpose: {
        type: DataTypes.STRING(20),
        allowNull: true,
      },
      os: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      osVersion: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      sdkVersion: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      manufacturer: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      model: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      totalRam: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      totalStorage: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      freeStorage: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      batteryLevel: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      isCharging: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      powerSource: {
        type: DataTypes.STRING(20),
        allowNull: true,
      },
      screenOn: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      availableRam: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      networkType: {
        type: DataTypes.STRING(20),
        allowNull: true,
      },
      networkStrength: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      wifiSsid: {
        type: DataTypes.STRING(64),
        allowNull: true,
      },
      isVpnActive: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      isGpsEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      latitude: {
        type: DataTypes.FLOAT,
        allowNull: true,
      },
      longitude: {
        type: DataTypes.FLOAT,
        allowNull: true,
      },
      accuracy: {
        type: DataTypes.FLOAT,
        allowNull: true,
      },
      rawPayload: {
        type: DataTypes.JSONB,
        allowNull: true,
      },
      isRooted: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      isEmulator: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      lockScreenEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      adbEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      timezone: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      language: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      carrier: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      simState: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      airplaneModeOn: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      fcmToken: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      permissions: {
        type: DataTypes.JSONB,
        allowNull: true,
      },
      isOnline: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      lastSeenAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      lastCapturedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    } as any,
    {
      tableName: "device_profiles",
      timestamps: true,
    },
  );
};

export const DeviceProfile = defineDeviceProfile(sequelize);
export default DeviceProfile;
