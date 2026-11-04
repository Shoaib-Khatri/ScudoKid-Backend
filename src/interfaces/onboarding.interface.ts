import { Optional } from "sequelize";
import { IUserAttributes } from "./user.interface";

// ==================== CHILD PROFILE TYPES ====================
export interface IChildAttributes {
  id: string;
  parentId: string;
  name: string;
  dob: Date | string;
  gender: "male" | "female" | "other" | string;
  phoneNo?: string | null;
  image?: string | null;
  isLinked: boolean;
  pairingCode?: string | null;
  pairingCodeExpiresAt?: Date | null;
  linkedAt?: Date | null;
  deviceInfo?: Record<string, any> | null;
  isDeviceLocked: boolean;
  deviceLockedAt?: Date | string | null;
  deviceLockReason?: string | null;
  isOnline?: boolean;
  lastSeenAt?: Date | string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IChildCreationAttributes = Optional<
  IChildAttributes,
  | "id"
  | "phoneNo"
  | "image"
  | "isLinked"
  | "pairingCode"
  | "pairingCodeExpiresAt"
  | "linkedAt"
  | "deviceInfo"
  | "isDeviceLocked"
  | "deviceLockedAt"
  | "deviceLockReason"
  | "isOnline"
  | "lastSeenAt"
>;

// ==================== ONBOARDING PAYLOADS ====================
export interface IStep1ParentPayload {
  parentName: string;
  phoneNo: string;
  country: string;
  city: string;
  relationship: string;
  image?: string | null;
}

export interface IStep2ChildPayload {
  childName: string;
  dob: string | Date;
  gender: "male" | "female" | "other" | string;
  phoneNo?: string | null;
  image?: string | null;
}

// ==================== ONBOARDING RESPONSES ====================
export interface IOnboardingResponse {
  step: number;
  isOnboarded: boolean;
  user?: Partial<IUserAttributes> | null;
  child?: IChildAttributes | null;
  id?: string;
  childId?: string;
  message: string;
}

export interface IOnboardingStatusResponse {
  currentStep: number;
  isOnboarded: boolean;
  user?: Partial<IUserAttributes> | null;
  children?: IChildAttributes[];
  message?: string;
}
