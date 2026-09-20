import { IUserAttributes, RoleType } from "./user.interface";

export interface IRegisterPayload {
  email: string;
  password: string;
  role: RoleType | number;
}

export interface IVerifyOtpPayload {
  userId: string;
  otp: string;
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
  userId?: string;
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
  resetToken?: string;
  isVerified?: boolean;
  message: string;
}
