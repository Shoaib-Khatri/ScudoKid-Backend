import { User } from "./User";
import { Role } from "./Role";
import { UserSession } from "./UserSession";
import { Child } from "./Child";
import { DeviceProfile } from "./DeviceProfile";
import { InstalledApp } from "./InstalledApp";
import { AppDailyUsage } from "./AppDailyUsage";
import { BlockedWebsite } from "./BlockedWebsite";
import { BlockedCategory } from "./BlockedCategory";
import { WebsiteAccessLog } from "./WebsiteAccessLog";
import { ScreenTimePolicy } from "./ScreenTimePolicy";
import { ScreenTimeRoutine } from "./ScreenTimeRoutine";
import { ScreenTimeUsage } from "./ScreenTimeUsage";
import { ScreenTimeRequest } from "./ScreenTimeRequest";
import { Notification } from "./Notification";
import { EmergencyVoiceNote } from "./EmergencyVoiceNote";

// Define associations
User.belongsTo(Role, { foreignKey: "roleId", as: "role" });
Role.hasMany(User, { foreignKey: "roleId", as: "users" });

User.hasMany(UserSession, { foreignKey: "userId", as: "sessions" });
UserSession.belongsTo(User, { foreignKey: "userId", as: "user" });

// Child associations
User.hasMany(Child, { foreignKey: "parentId", as: "children" });
Child.belongsTo(User, { foreignKey: "parentId", as: "parent" });

// Device profile associations
Child.hasOne(DeviceProfile, { foreignKey: "childId", as: "deviceProfile" });
DeviceProfile.belongsTo(Child, { foreignKey: "childId", as: "child" });

// Installed app associations
Child.hasMany(InstalledApp, { foreignKey: "childId", as: "installedApps" });
InstalledApp.belongsTo(Child, { foreignKey: "childId", as: "child" });

// App daily usage associations
Child.hasMany(AppDailyUsage, { foreignKey: "childId", as: "appDailyUsages" });
AppDailyUsage.belongsTo(Child, { foreignKey: "childId", as: "child" });

// Blocked website associations
Child.hasMany(BlockedWebsite, { foreignKey: "childId", as: "blockedWebsites" });
BlockedWebsite.belongsTo(Child, { foreignKey: "childId", as: "child" });

// Blocked category associations
Child.hasMany(BlockedCategory, { foreignKey: "childId", as: "blockedCategories" });
BlockedCategory.belongsTo(Child, { foreignKey: "childId", as: "child" });

// Website access log associations
Child.hasMany(WebsiteAccessLog, { foreignKey: "childId", as: "websiteAccessLogs" });
WebsiteAccessLog.belongsTo(Child, { foreignKey: "childId", as: "child" });

// Screen time associations
Child.hasOne(ScreenTimePolicy, { foreignKey: "childId", as: "screenTimePolicy" });
ScreenTimePolicy.belongsTo(Child, { foreignKey: "childId", as: "child" });

Child.hasMany(ScreenTimeRoutine, { foreignKey: "childId", as: "screenTimeRoutines" });
ScreenTimeRoutine.belongsTo(Child, { foreignKey: "childId", as: "child" });

Child.hasMany(ScreenTimeUsage, { foreignKey: "childId", as: "screenTimeUsages" });
ScreenTimeUsage.belongsTo(Child, { foreignKey: "childId", as: "child" });

Child.hasMany(ScreenTimeRequest, { foreignKey: "childId", as: "screenTimeRequests" });
ScreenTimeRequest.belongsTo(Child, { foreignKey: "childId", as: "child" });

// Notification associations
User.hasMany(Notification, { foreignKey: "parentId", as: "notifications" });
Notification.belongsTo(User, { foreignKey: "parentId", as: "parent" });

Child.hasMany(Notification, { foreignKey: "childId", as: "notifications" });
Notification.belongsTo(Child, { foreignKey: "childId", as: "child" });

// Emergency Voice Note associations
User.hasMany(EmergencyVoiceNote, { foreignKey: "parentId", as: "emergencyVoiceNotes" });
EmergencyVoiceNote.belongsTo(User, { foreignKey: "parentId", as: "parent" });

Child.hasMany(EmergencyVoiceNote, { foreignKey: "childId", as: "emergencyVoiceNotes" });
EmergencyVoiceNote.belongsTo(Child, { foreignKey: "childId", as: "child" });

export const models = {
  User,
  Role,
  UserSession,
  Child,
  DeviceProfile,
  InstalledApp,
  AppDailyUsage,
  BlockedWebsite,
  BlockedCategory,
  WebsiteAccessLog,
  ScreenTimePolicy,
  ScreenTimeRoutine,
  ScreenTimeUsage,
  ScreenTimeRequest,
  Notification,
  EmergencyVoiceNote,
};

export {
  User,
  Role,
  UserSession,
  Child,
  DeviceProfile,
  InstalledApp,
  AppDailyUsage,
  BlockedWebsite,
  BlockedCategory,
  WebsiteAccessLog,
  ScreenTimePolicy,
  ScreenTimeRoutine,
  ScreenTimeUsage,
  ScreenTimeRequest,
  Notification,
  EmergencyVoiceNote,
};

export type { ScreenTimePolicyInstance } from "./ScreenTimePolicy";
export type { ScreenTimeRoutineInstance } from "./ScreenTimeRoutine";
export type { ScreenTimeUsageInstance } from "./ScreenTimeUsage";
export type { ScreenTimeRequestInstance } from "./ScreenTimeRequest";
export type { AppDailyUsageInstance } from "./AppDailyUsage";
export type { NotificationInstance } from "./Notification";
export type { EmergencyVoiceNoteInstance } from "./EmergencyVoiceNote";

export type Models = typeof models;
