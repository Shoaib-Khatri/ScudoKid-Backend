import { IUserAttributes, RoleType } from "./user.interface";

export interface IRegisterPayload {
  email: string;
  password: string;
  role: RoleType | number;
}

export interface IVerifyOtpPayload {
  userId?: string;
  email?: string;
  otp: string;
}

export interface IResendOtpPayload {
  userId?: string;
  email?: string;
  purpose?: "verification" | "password_reset";
}

export interface ILoginPayload {
  email: string;
  password: string;
}

export interface IForgotPasswordPayload {
  email: string;
}

export interface ISetNewPasswordPayload {
  password: string;
}

export interface IChangePasswordPayload {
  oldPassword: string;
  newPassword: string;
}

export interface IAuthResponse {
  user?: Omit<IUserAttributes, "password">;
  userId?: string;
  email?: string;
  role?: string;
  token?: string;
  isVerified?: boolean;
  message: string;
}
