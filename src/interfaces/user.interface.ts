import { Optional } from "sequelize";

// ==================== ROLE TYPES ====================
export type RoleType = "parent" | "child" | "admin";

export interface IRoleAttributes {
  id: number;
  name: RoleType;
  description?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IRoleCreationAttributes = Optional<IRoleAttributes, "id">;

// ==================== SESSION TYPES ====================
export type OtpPurposeType = "verification" | "password_reset";

export interface IClientInfo {
  deviceInfo?: string | null;
  platform?: string | null;
  os?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface IUserSessionAttributes {
  id: string;
  userId: string;
  token?: string | null;
  otp?: string | null;
  otpExpiresAt?: Date | null;
  otpPurpose?: OtpPurposeType | string | null;
  isOtpVerified: boolean;
  deviceInfo?: string | null;
  platform?: string | null;
  os?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  isActive: boolean;
  lastActiveAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type IUserSessionCreationAttributes = Optional<
  IUserSessionAttributes,
  "id" | "isOtpVerified" | "isActive"
>;

// ==================== USER TYPES ====================
export interface IUserAttributes {
  id: string;
  name?: string | null;
  email: string;
  password: string;
  roleId: number;
  isVerified: boolean;
  onboardingStep: number;
  isOnboarded: boolean;
  phoneNo?: string | null;
  country?: string | null;
  city?: string | null;
  relationship?: string | null;
  image?: string | null;
  role?: IRoleAttributes | { id: number; name: RoleType | string };
  createdAt?: Date;
  updatedAt?: Date;
}

export type IUserCreationAttributes = Optional<
  IUserAttributes,
  | "id"
  | "password"
  | "name"
  | "roleId"
  | "isVerified"
  | "onboardingStep"
  | "isOnboarded"
  | "phoneNo"
  | "country"
  | "city"
  | "relationship"
  | "image"
>;
