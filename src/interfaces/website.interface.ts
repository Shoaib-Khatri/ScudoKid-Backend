import { Optional } from "sequelize";

// ==================== BLOCKED WEBSITE MODEL ATTRIBUTES ====================
export interface IBlockedWebsiteAttributes {
  id: string;
  childId: string;
  domain: string;
  url?: string | null;
  title?: string | null;
  category?: string | null;
  isBlocked: boolean;
  blockedAt?: Date | string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IBlockedWebsiteCreationAttributes = Optional<
  IBlockedWebsiteAttributes,
  "id" | "url" | "title" | "category" | "isBlocked" | "blockedAt"
>;

// ==================== BLOCKED CATEGORY MODEL ATTRIBUTES ====================
export interface IBlockedCategoryAttributes {
  id: string;
  childId: string;
  name: string;
  description?: string | null;
  isBlocked: boolean;
  isCustom: boolean;
  blockedAt?: Date | string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IBlockedCategoryCreationAttributes = Optional<
  IBlockedCategoryAttributes,
  "id" | "description" | "isBlocked" | "isCustom" | "blockedAt"
>;

// ==================== WEBSITE ACCESS LOG ATTRIBUTES ====================
export interface IWebsiteAccessLogAttributes {
  id: string;
  childId: string;
  url: string;
  domain: string;
  category?: string | null;
  browser?: string | null;
  action: string;
  attemptedAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IWebsiteAccessLogCreationAttributes = Optional<
  IWebsiteAccessLogAttributes,
  "id" | "category" | "browser" | "action" | "attemptedAt"
>;

// ==================== PAYLOADS ====================
export interface IAddBlockedWebsitePayload {
  domain: string;
  url?: string;
  title?: string;
  category?: string;
  isBlocked?: boolean;
}

export interface IUpdateBlockedWebsitePayload {
  title?: string;
  category?: string;
  isBlocked?: boolean;
}

export interface IToggleWebsiteBlockPayload {
  domain: string;
  isBlocked: boolean;
}

export interface IRecordWebsiteAttemptPayload {
  url: string;
  domain?: string;
  category?: string;
  browser?: string;
  attemptedAt?: string;
}

export interface IAddCategoryPayload {
  name: string;
  description?: string;
  isBlocked?: boolean;
  domains?: string[];
}

export interface IToggleCategoryBlockPayload {
  name: string;
  isBlocked: boolean;
}

// ==================== RESPONSES ====================
export interface IBlockedWebsiteResponse {
  childId: string;
  website: IBlockedWebsiteAttributes;
  message: string;
}

export interface IBlockedWebsitesListResponse {
  childId: string;
  total: number;
  websites: IBlockedWebsiteAttributes[];
  message: string;
}

export interface ICategoryItemResponse {
  id: string;
  name: string;
  description?: string | null;
  isBlocked: boolean;
  isCustom: boolean;
  domainCount: number;
}

export interface ICategoriesListResponse {
  childId: string;
  total: number;
  blockedCount: number;
  categories: ICategoryItemResponse[];
  message: string;
}

export interface IWebsiteAttemptsListResponse {
  childId: string;
  total: number;
  page: number;
  limit: number;
  attempts: IWebsiteAccessLogAttributes[];
  message: string;
}

// ==================== ANALYTICS & DASHBOARD ====================
export interface ITopBlockedAttempt {
  domain: string;
  count: number;
  category: string;
  lastAttemptedAt: Date | string;
}

export interface IBrowsingTrendDay {
  date: string;
  dayName: string;
  count: number;
}

export interface ICategoryBreakdown {
  category: string;
  count: number;
  percentage: number;
}

export interface IWebActivityAnalytics {
  childId: string;
  timeframe: string;
  totalBlockedAttempts: number;
  topBlockedAttempts: ITopBlockedAttempt[];
  headline: string;
  browsingTrends: IBrowsingTrendDay[];
  categoryBreakdown: ICategoryBreakdown[];
  mostActiveBrowser: string;
  peakHour: string;
}

export interface IWebActivityAnalyticsResponse {
  childId: string;
  analytics: IWebActivityAnalytics;
  message: string;
}

export interface ISendDigestEmailResponse {
  childId: string;
  childName: string;
  emailSentTo: string;
  period: string;
  totalBlockedAttempts: number;
  topAttemptedDomain: string | null;
  message: string;
}
