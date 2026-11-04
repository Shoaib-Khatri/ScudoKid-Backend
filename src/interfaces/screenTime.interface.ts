import { Optional } from "sequelize";

// ==================== SCREEN TIME POLICY ====================
export interface IScreenTimePolicyAttributes {
  id: string;
  childId: string;
  dailyLimitMinutes: number;
  weekendLimitMinutes?: number | null;
  isEnabled: boolean;
  bonusMinutesToday: number;
  bonusGrantedDate?: string | null;
  allowContinueUsageToday: boolean;
  continueUsageDate?: string | null;
  isPaused: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IScreenTimePolicyCreationAttributes = Optional<
  IScreenTimePolicyAttributes,
  | "id"
  | "weekendLimitMinutes"
  | "isEnabled"
  | "bonusMinutesToday"
  | "bonusGrantedDate"
  | "allowContinueUsageToday"
  | "continueUsageDate"
  | "isPaused"
>;

// ==================== SCREEN TIME ROUTINE ====================
export interface IScreenTimeRoutineAttributes {
  id: string;
  childId: string;
  name: string;
  startTime: string; // HH:mm format (e.g. "21:00")
  endTime: string; // HH:mm format (e.g. "07:00")
  daysOfWeek: string[]; // ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
  isEnabled: boolean;
  action: string; // "LOCK_DEVICE"
  message?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IScreenTimeRoutineCreationAttributes = Optional<
  IScreenTimeRoutineAttributes,
  "id" | "isEnabled" | "action" | "message"
>;

// ==================== SCREEN TIME USAGE (DAILY TELEMETRY) ====================
export interface IScreenTimeUsageAttributes {
  id: string;
  childId: string;
  date: string; // YYYY-MM-DD
  screenTimeSeconds: number;
  unlockCount: number;
  lastReportedAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IScreenTimeUsageCreationAttributes = Optional<
  IScreenTimeUsageAttributes,
  "id" | "screenTimeSeconds" | "unlockCount" | "lastReportedAt"
>;

// ==================== SCREEN TIME REQUEST ====================
export interface IScreenTimeRequestAttributes {
  id: string;
  childId: string;
  requestedMinutes: number;
  grantedMinutes?: number | null;
  reason?: string | null;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  responseNote?: string | null;
  respondedAt?: Date | null;
  message?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IScreenTimeRequestCreationAttributes = Optional<
  IScreenTimeRequestAttributes,
  "id" | "grantedMinutes" | "reason" | "status" | "responseNote" | "respondedAt" | "message"
>;

// ==================== PAYLOADS ====================
export interface ISetScreenTimeLimitPayload {
  dailyLimitMinutes: number;
  weekendLimitMinutes?: number;
  isEnabled?: boolean;
}

export interface IGrantBonusTimePayload {
  minutes?: number;
  allowContinueUsage?: boolean;
}

export interface ICreateRoutinePayload {
  name: string;
  startTime: string;
  endTime: string;
  daysOfWeek: string[];
  isEnabled?: boolean;
  action?: string;
}

export interface IUpdateRoutinePayload {
  name?: string;
  startTime?: string;
  endTime?: string;
  daysOfWeek?: string[];
  isEnabled?: boolean;
  action?: string;
}

export interface ICreateTimeRequestPayload {
  requestedMinutes: number;
  reason?: string;
}

export interface IResolveTimeRequestPayload {
  status: "ACCEPTED" | "REJECTED";
  grantedMinutes?: number;
  responseNote?: string;
}

export interface ISyncScreenTimeTelemetryPayload {
  screenTimeSeconds: number;
  unlockCount?: number;
  date?: string;
}

// ==================== RESPONSES ====================
export interface IScreenTimeSummary {
  childId: string;
  date: string;
  dailyLimitMinutes: number;
  allowedMinutesToday: number;
  bonusMinutesToday: number;
  screenTimeSeconds: number;
  usedMinutesToday: number;
  remainingMinutesToday: number;
  unlockCountToday: number;
  isLimitExceeded: boolean;
  allowContinueUsageToday: boolean;
  isLockedDueToScreenTime: boolean;
  isPolicyEnabled: boolean;
  activeRoutines: IScreenTimeRoutineAttributes[];
  pendingRequestsCount: number;
  message?: string;
}

export interface IScreenTimeRoutinesListResponse {
  routines: IScreenTimeRoutineAttributes[];
  message: string;
}

export interface IScreenTimeRequestsListResponse {
  requests: IScreenTimeRequestAttributes[];
  message: string;
}

export interface IScreenTimeTelemetryResponse {
  summary: IScreenTimeSummary;
  message: string;
}
