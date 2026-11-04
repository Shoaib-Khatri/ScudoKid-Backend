import { IScreenTimeSummary } from "./screenTime.interface";

export interface IChildPoliciesResponse {
  childId: string;
  isOnline: boolean;
  lastSeenAt?: Date | string | null;
  isDeviceLocked: boolean;
  deviceLockedAt?: Date | string | null;
  deviceLockReason?: string | null;
  blockedPackages: string[];
  totalBlocked: number;
  blockedWebsites: string[];
  totalBlockedWebsites: number;
  blockedCategories: string[];
  totalBlockedCategories: number;
  screenTime?: IScreenTimeSummary;
  message: string;
}
