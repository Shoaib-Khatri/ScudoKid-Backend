import { AuthRepository } from "./auth.repository";
import { AuthValidator } from "./validate";
import {
  IRegisterPayload,
  ILoginPayload,
  IVerifyOtpPayload,
  IResendOtpPayload,
  IForgotPasswordPayload,
  ISetNewPasswordPayload,
  IChangePasswordPayload,
  IAuthResponse,
} from "../../interfaces/auth.interface";
import { IClientInfo, OtpPurposeType } from "../../interfaces/user.interface";
import {
  hashPassword,
  comparePassword,
  isOtpValid,
  isFallbackOtp,
  toSafeUser,
  createAuthToken,
  issueOtpSession,
  resolveRoleId,
  isExpired,
} from "../../helpers/auth";
import { roleNameOf } from "../../constant/role";

export const register = async (
  payload: IRegisterPayload,
  clientInfo: IClientInfo,
): Promise<IAuthResponse> => {
  AuthValidator.ensureUniqueEmail(await AuthRepository.findByEmail(payload.email));
  const roleId = await resolveRoleId(payload.role);
  const password = await hashPassword(payload.password);
  const user = await AuthRepository.create({ email: payload.email, password, roleId });

  await issueOtpSession(user, "verification", clientInfo);
  return {
    userId: user.id,
    email: user.email,
    role: roleNameOf(user),
    message: "Registration successful. Please verify the OTP sent to your email.",
  };
};

export const verifyOtp = async (
  payload: IVerifyOtpPayload,
  _clientInfo?: IClientInfo,
): Promise<IAuthResponse> => {
  let targetUserId = payload.userId;
  if (!targetUserId && payload.email) {
    const cleanEmail = payload.email.trim().toLowerCase();
    const userByEmail = await AuthRepository.findByEmail(cleanEmail);
    if (userByEmail) {
      targetUserId = userByEmail.id;
    }
  }

  const validUserId = AuthValidator.ensureAuthToken(targetUserId);
  const user = AuthValidator.ensureUserExists(await AuthRepository.findById(validUserId));
  const session = AuthValidator.ensureOtpSessionExists(
    await AuthRepository.findLatestOtpSession(validUserId),
  );

  AuthValidator.ensureOtpMatches(isOtpValid(payload.otp, session.otp));
  AuthValidator.ensureOtpNotExpired(
    !isFallbackOtp(payload.otp) && isExpired(session.otpExpiresAt, false),
  );

  const token = createAuthToken(user, session.otpPurpose || "verification");
  await AuthRepository.verifySession(session.id, token);

  if (session.otpPurpose === "verification") {
    await AuthRepository.markUserVerified(user.id);
    user.isVerified = true;
  }

  return {
    userId: user.id,
    email: user.email,
    isVerified: true,
    user: toSafeUser(user),
    token,
    message: "OTP verified successfully",
  };
};

export const resendOtp = async (
  payload: IResendOtpPayload,
  clientInfo: IClientInfo,
): Promise<IAuthResponse> => {
  let rawUser = null;

  if (payload.userId) {
    rawUser = await AuthRepository.findById(payload.userId);
  } else if (payload.email) {
    const cleanEmail = payload.email.trim().toLowerCase();
    rawUser = await AuthRepository.findByEmail(cleanEmail);
  }

  const user = AuthValidator.ensureResendUserExists(rawUser);

  // Determine OTP purpose: use payload.purpose if provided, otherwise latest active session's purpose, default to "verification"
  let purpose: OtpPurposeType = payload.purpose || "verification";
  if (!payload.purpose) {
    const latestSession = await AuthRepository.findLatestOtpSession(user.id);
    if (latestSession?.otpPurpose) {
      purpose = latestSession.otpPurpose as OtpPurposeType;
    }
  }

  // If already verified and purpose is "verification", block resend
  AuthValidator.ensureAccountNotVerified(user.isVerified, purpose);

  // Issue a fresh OTP session and send the email
  await issueOtpSession(user, purpose, clientInfo);

  return {
    userId: user.id,
    email: user.email,
    message:
      purpose === "password_reset"
        ? `A fresh password reset code has been sent to ${user.email}.`
        : `A fresh verification code has been sent to ${user.email}.`,
  };
};

export const login = async (
  payload: ILoginPayload,
  clientInfo: IClientInfo,
): Promise<IAuthResponse> => {
  const cleanEmail = (payload.email || "").trim().toLowerCase();
  const user = AuthValidator.ensureValidUserCredentials(
    await AuthRepository.findByEmail(cleanEmail),
  );
  AuthValidator.ensureValidCredentials(await comparePassword(payload.password, user.password));

  if (!user.isVerified) {
    await issueOtpSession(user, "verification", clientInfo);
    return {
      userId: user.id,
      email: user.email,
      isVerified: false,
      user: toSafeUser(user),
      message: "Account not verified. A verification code has been sent to your email.",
    };
  }

  const token = createAuthToken(user);
  await AuthRepository.createSession({
    userId: user.id,
    token,
    isOtpVerified: true,
    isActive: true,
    lastActiveAt: new Date(),
    ...clientInfo,
  });

  return {
    userId: user.id,
    email: user.email,
    isVerified: true,
    user: toSafeUser(user),
    token,
    message: "Login successful",
  };
};

export const forgotPassword = async (
  payload: IForgotPasswordPayload,
  clientInfo: IClientInfo,
): Promise<IAuthResponse> => {
  const cleanEmail = (payload.email || "").trim().toLowerCase();

  // Ensure that the email exists in the database
  const user = AuthValidator.ensureUserExists(
    await AuthRepository.findByEmail(cleanEmail),
    "No account found with this email address",
  );

  // If it exists, issue password reset OTP session and send the OTP to the email
  await issueOtpSession(user, "password_reset", clientInfo);

  return {
    userId: user.id,
    email: user.email,
    message: "Password reset OTP has been sent to your email.",
  };
};

export const setNewPassword = async (
  payload: ISetNewPasswordPayload,
  userId: string,
): Promise<IAuthResponse> => {
  const validUserId = AuthValidator.ensureAuthToken(userId);
  AuthValidator.ensureUserExists(await AuthRepository.findById(validUserId));
  const session = await AuthRepository.findLatestOtpSession(validUserId, "password_reset");
  AuthValidator.ensureResetOtpVerified(Boolean(session?.isOtpVerified));

  await AuthRepository.updatePassword(validUserId, await hashPassword(payload.password));
  await AuthRepository.invalidateAllSessions(validUserId);
  return { message: "Password has been reset successfully. Please log in with your new password." };
};

export const changePassword = async (
  userId: string,
  payload: IChangePasswordPayload,
): Promise<IAuthResponse> => {
  const user = AuthValidator.ensureUserExists(await AuthRepository.findById(userId));
  AuthValidator.ensureCurrentPasswordMatches(
    await comparePassword(payload.oldPassword, user.password),
  );
  AuthValidator.ensureNewPasswordDifferent(payload.oldPassword, payload.newPassword);

  await AuthRepository.updatePassword(userId, await hashPassword(payload.newPassword));
  return { message: "Password changed successfully" };
};

export const AuthService = {
  register,
  verifyOtp,
  resendOtp,
  login,
  forgotPassword,
  setNewPassword,
  changePassword,
};
