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

// ==================== DEVICE PAIRING TYPES ====================
export interface IPairingCodeResponse {
  childId: string;
  childName: string;
  isLinked: boolean;
  code: string | null;
  qrCode: string | null;
  expiresAt: Date | string | null;
  expiresInSeconds: number | null;
  linkedAt?: Date | string | null;
  deviceInfo?: Record<string, any> | null;
}

export interface IPairingInitiatePayload {
  code: string;
  deviceInfo?: Record<string, any>;
}

export interface IPairingInitiateResponse {
  valid: boolean;
  childId: string;
  childName: string;
  pairingToken: string;
  expiresInSeconds: number;
  message: string;
}

export interface IPairingConfirmPayload {
  code: string;
  pairingToken: string;
  deviceInfo?: {
    deviceName?: string;
    model?: string;
    os?: string;
    deviceId?: string;
    fcmToken?: string;
    [key: string]: any;
  };
}

// ==================== ONBOARDING RESPONSES ====================
export interface IOnboardingResponse {
  step: number;
  isOnboarded: boolean;
  user?: Partial<IUserAttributes> | null;
  child?: IChildAttributes | null;
  message: string;
}

export interface IOnboardingStatusResponse {
  currentStep: number;
  isOnboarded: boolean;
  user?: Partial<IUserAttributes> | null;
  children?: IChildAttributes[];
  message?: string;
}
