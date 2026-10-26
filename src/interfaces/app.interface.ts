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
  category?: string | null;
  isSystemApp: boolean;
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
  | "lastSeenAt"
  | "versionName"
  | "versionCode"
  | "icon"
  | "category"
  | "installedAt"
  | "uninstalledAt"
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
