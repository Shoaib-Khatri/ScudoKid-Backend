import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { AuthService } from "./auth.service";
import { extractClientInfo } from "../../helpers/auth";
import {
  IRegisterPayload,
  IVerifyOtpPayload,
  IResendOtpPayload,
  ILoginPayload,
  IForgotPasswordPayload,
  ISetNewPasswordPayload,
  IChangePasswordPayload,
} from "../../interfaces/auth.interface";

export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const payload: IRegisterPayload = {
    email: req.body.email,
    password: req.body.password,
    role: req.body.role,
  };
  const clientInfo = extractClientInfo(req);
  const result = await AuthService.register(payload, clientInfo);

  respond(res, result, 201);
});

export const verifyOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const payload: IVerifyOtpPayload = {
    userId: req.body.userId,
    email: req.body.email,
    otp: req.body.otp,
  };
  const clientInfo = extractClientInfo(req);
  const result = await AuthService.verifyOtp(payload, clientInfo);

  respond(res, result);
});

export const resendOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const payload: IResendOtpPayload = {
    userId: req.body.userId,
    email: req.body.email,
    purpose: req.body.purpose,
  };
  const clientInfo = extractClientInfo(req);
  const result = await AuthService.resendOtp(payload, clientInfo);

  respond(res, result);
});

export const login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const payload: ILoginPayload = {
    email: req.body.email,
    password: req.body.password,
  };
  const clientInfo = extractClientInfo(req);
  const result = await AuthService.login(payload, clientInfo);

  respond(res, result);
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const payload: IForgotPasswordPayload = {
    email: req.body.email,
  };
  const clientInfo = extractClientInfo(req);
  const result = await AuthService.forgotPassword(payload, clientInfo);

  respond(res, result);
});

export const setNewPassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).user!.id;
  const payload: ISetNewPasswordPayload = {
    password: req.body.password,
  };
  const result = await AuthService.setNewPassword(payload, userId);

  respond(res, result);
});

export const changePassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).user!.id;
  const payload: IChangePasswordPayload = {
    oldPassword: req.body.oldPassword,
    newPassword: req.body.newPassword,
  };
  const result = await AuthService.changePassword(userId, payload);

  respond(res, result);
});
