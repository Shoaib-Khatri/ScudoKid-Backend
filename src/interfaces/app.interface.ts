import { Optional } from "sequelize";

// ==================== INSTALLED APP MODEL ====================
export interface IInstalledAppAttributes {
  id: string;
  childId: string;
  packageName: string;
  appName: string;
  versionName?: string | null;
  versionCode?: number | null;
  icon?: string | null;
  iconUrl?: string | null;
  category?: string | null;
  isSystemApp: boolean;
  isBlocked: boolean;
  isCurrentlyOpen?: boolean;
  lastUsedAt?: Date | string | null;
  dailyUsageSeconds?: number;
  blockedAt?: Date | string | null;
  installedAt?: Date | string | null;
  lastSeenAt: Date;
  uninstalledAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IInstalledAppCreationAttributes = Optional<
  IInstalledAppAttributes,
  | "id"
  | "isSystemApp"
  | "isBlocked"
  | "isCurrentlyOpen"
  | "lastUsedAt"
  | "dailyUsageSeconds"
  | "blockedAt"
  | "lastSeenAt"
  | "versionName"
  | "versionCode"
  | "icon"
  | "category"
  | "installedAt"
  | "uninstalledAt"
>;

// ==================== APP DAILY USAGE MODEL ====================
export interface IAppDailyUsageAttributes {
  id: string;
  childId: string;
  packageName: string;
  appName: string;
  date: string; // YYYY-MM-DD
  usageSeconds: number;
  launchCount: number;
  isCurrentlyOpen: boolean;
  lastOpenedAt?: Date | null;
  lastClosedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IAppDailyUsageCreationAttributes = Optional<
  IAppDailyUsageAttributes,
  "id" | "usageSeconds" | "launchCount" | "isCurrentlyOpen" | "lastOpenedAt" | "lastClosedAt"
>;

// ==================== PAYLOADS ====================
export interface IInstalledAppPayload {
  packageName: string;
  appName: string;
  versionName?: string;
  versionCode?: number;
  icon?: string;
  category?: string;
  isSystemApp?: boolean;
  installedAt?: string;
}

export interface ISyncInstalledAppsPayload {
  apps: IInstalledAppPayload[];
}

export interface IBlockAppPayload {
  packageName: string;
  isBlocked: boolean;
}

export interface IAppForegroundPayload {
  packageName: string;
  appName?: string;
  category?: string;
  openedAt?: string;
  isClosed?: boolean;
}

export interface ISingleAppUsageRecord {
  packageName: string;
  appName?: string;
  usageSeconds: number;
  launchCount?: number;
  date?: string;
}

export interface ISyncAppUsagePayload {
  date?: string;
  apps: ISingleAppUsageRecord[];
}

// ==================== RESPONSES ====================
export interface ISyncInstalledAppsResponse {
  childId: string;
  total: number;
  added: number;
  updated: number;
  removed: number;
  missingIcons: string[];
  message: string;
}

export interface IUploadAppIconResponse {
  packageName: string;
  iconUrl: string;
  message: string;
}

export interface IInstalledAppsListResponse {
  childId: string;
  total: number;
  apps: IInstalledAppAttributes[];
  message: string;
}

export interface IBlockAppResponse {
  childId: string;
  packageName: string;
  appName?: string;
  isBlocked: boolean;
  blockedAt?: Date | string | null;
  message: string;
}

export interface IAppUsageItem {
  packageName: string;
  appName: string;
  icon?: string | null;
  category?: string | null;
  isBlocked: boolean;
  usageSeconds: number;
  usageMinutes: number;
  launchCount: number;
  isCurrentlyOpen: boolean;
  lastOpenedAt?: Date | string | null;
  percentage: number;
}

export interface IChildAppUsageResponse {
  childId: string;
  date: string;
  totalUsageSeconds: number;
  totalUsageMinutes: number;
  currentlyOpenApp: IAppUsageItem | null;
  apps: IAppUsageItem[];
  message: string;
}

export interface ICurrentAppResponse {
  childId: string;
  currentlyOpenApp: IAppUsageItem | null;
  message: string;
}

export interface IAppUsageHistoryDay {
  date: string;
  usageSeconds: number;
  usageMinutes: number;
  launchCount: number;
}

export interface IAppUsageHistoryResponse {
  childId: string;
  packageName: string;
  appName: string;
  days: number;
  startDate: string;
  endDate: string;
  totalUsageSeconds: number;
  totalUsageMinutes: number;
  history: IAppUsageHistoryDay[];
  message: string;
}
