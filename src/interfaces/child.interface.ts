export interface IChildPoliciesResponse {
  childId: string;
  isDeviceLocked: boolean;
  deviceLockedAt?: Date | string | null;
  deviceLockReason?: string | null;
  blockedPackages: string[];
  totalBlocked: number;
  message: string;
}
