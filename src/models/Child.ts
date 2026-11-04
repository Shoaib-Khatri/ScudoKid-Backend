import { DataTypes, Model, ModelStatic, Sequelize } from "sequelize";
import { sequelize } from "../config/database";
import { IChildAttributes, IChildCreationAttributes } from "../interfaces/onboarding.interface";
import type { UserInstance } from "./User";
import type { DeviceProfileInstance } from "./DeviceProfile";
import type { InstalledAppInstance } from "./InstalledApp";
import type { BlockedWebsiteInstance } from "./BlockedWebsite";
import type { BlockedCategoryInstance } from "./BlockedCategory";
import type { WebsiteAccessLogInstance } from "./WebsiteAccessLog";
import type { ScreenTimePolicyInstance } from "./ScreenTimePolicy";
import type { ScreenTimeRoutineInstance } from "./ScreenTimeRoutine";
import type { ScreenTimeUsageInstance } from "./ScreenTimeUsage";
import type { ScreenTimeRequestInstance } from "./ScreenTimeRequest";
import type { AppDailyUsageInstance } from "./AppDailyUsage";

export type ChildInstance = Model<IChildAttributes, IChildCreationAttributes> &
  IChildAttributes & {
    parent?: UserInstance;
    deviceProfile?: DeviceProfileInstance | null;
    installedApps?: InstalledAppInstance[];
    appDailyUsages?: AppDailyUsageInstance[];
    blockedWebsites?: BlockedWebsiteInstance[];
    blockedCategories?: BlockedCategoryInstance[];
    websiteAccessLogs?: WebsiteAccessLogInstance[];
    screenTimePolicy?: ScreenTimePolicyInstance | null;
    screenTimeRoutines?: ScreenTimeRoutineInstance[];
    screenTimeUsages?: ScreenTimeUsageInstance[];
    screenTimeRequests?: ScreenTimeRequestInstance[];
  };

export type Child = ChildInstance;

export type ChildModel = ModelStatic<ChildInstance>;

export const defineChild = (sequelizeInstance: Sequelize = sequelize): ChildModel => {
  return sequelizeInstance.define<ChildInstance>(
    "child",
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
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      dob: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      gender: {
        type: DataTypes.STRING(20),
        allowNull: false,
      },
      phoneNo: {
        type: DataTypes.STRING(30),
        allowNull: true,
      },
      image: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      isLinked: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      pairingCode: {
        type: DataTypes.STRING(16),
        allowNull: true,
      },
      pairingCodeExpiresAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      linkedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      deviceInfo: {
        type: DataTypes.JSONB,
        allowNull: true,
      },
      isDeviceLocked: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      deviceLockedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      deviceLockReason: {
        type: DataTypes.STRING(255),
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
    } as any,
    {
      tableName: "children",
      timestamps: true,
    },
  );
};

export const Child = defineChild(sequelize);
