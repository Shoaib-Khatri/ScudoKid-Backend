import { AuthRepository } from "./auth.repository";
import { AuthValidator } from "./validate";
import {
  IRegisterPayload,
  ILoginPayload,
  IVerifyOtpPayload,
  IForgotPasswordPayload,
  ISetNewPasswordPayload,
  IChangePasswordPayload,
  IAuthResponse,
} from "../../interfaces/auth.interface";
import {
  IClientInfo,
  RoleType,
  OtpPurposeType,
} from "../../interfaces/user.interface";
import {
  hashPassword,
  comparePassword,
  generateOtp,
  isOtpValid,
  signAccessToken,
  FALLBACK_OTP,
} from "../../helpers/auth";
import { sendOtpEmail } from "../../services/email.service";

const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES) || 10;

export class AuthService {
  // =========================================================================
  // 1. REGISTER
  // =========================================================================
  static async register(
    payload: IRegisterPayload,
    clientInfo: IClientInfo,
  ): Promise<IAuthResponse> {
    const existing = await AuthRepository.findByEmail(payload.email);
    AuthValidator.ensureUniqueEmail(existing);

    const roleId = await AuthService.resolveRoleId(payload.role);
    const hashedPassword = await hashPassword(payload.password);

    const user = await AuthRepository.create({
      email: payload.email,
      password: hashedPassword,
      roleId,
    });

    await AuthService.issueOtpSession(user, "verification", clientInfo);

    return {
      userId: user.id,
      email: user.email,
      role: user.role?.name || "parent",
      message:
        "Registration successful. Please verify the OTP sent to your email.",
    };
  }

  // =========================================================================
  // 2. VERIFY OTP
  // =========================================================================
  static async verifyOtp(
    payload: IVerifyOtpPayload,
    _clientInfo: IClientInfo,
  ): Promise<IAuthResponse> {
    const user = AuthValidator.ensureUserExists(
      await AuthRepository.findById(payload.userId),
    );

    const session = AuthValidator.ensureOtpSessionExists(
      await AuthRepository.findLatestOtpSession(payload.userId),
    );
    AuthValidator.ensureOtpMatches(isOtpValid(payload.otp, session.otp));

    const isFallback = payload.otp.trim() === FALLBACK_OTP;
    const isExpired =
      !isFallback &&
      Boolean(session.otpExpiresAt && new Date() > session.otpExpiresAt);
    AuthValidator.ensureOtpNotExpired(isExpired);

    const token = signAccessToken({
      id: user.id,
      email: user.email,
      role: user.role?.name || "parent",
      purpose: session.otpPurpose || "verification",
    });

    await AuthRepository.verifySession(session.id, token);

    if (session.otpPurpose === "verification") {
      await AuthRepository.markUserVerified(user.id);
      user.isVerified = true;
    }

    const { password: _, ...safeUser } = user.toJSON();

    return {
      userId: user.id,
      email: user.email,
      isVerified: true,
      user: safeUser as IAuthResponse["user"],
      token,
      message: "OTP verified successfully",
    };
  }

  // =========================================================================
  // 3. LOGIN
  // =========================================================================
  static async login(
    payload: ILoginPayload,
    clientInfo: IClientInfo,
  ): Promise<IAuthResponse> {
    const user = AuthValidator.ensureValidUserCredentials(
      await AuthRepository.findByEmail(payload.email),
    );

    const isValid = await comparePassword(payload.password, user.password);
    AuthValidator.ensureValidCredentials(isValid);

    const { password: _, ...safeUser } = user.toJSON();

    // If unverified, issue a fresh OTP session and notify frontend
    if (!user.isVerified) {
      await AuthService.issueOtpSession(user, "verification", clientInfo);

      return {
        userId: user.id,
        email: user.email,
        isVerified: false,
        user: safeUser as IAuthResponse["user"],
        message:
          "Account not verified. A verification code has been sent to your email.",
      };
    }

    const token = signAccessToken({
      id: user.id,
      email: user.email,
      role: user.role?.name || "parent",
    });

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
      user: safeUser as IAuthResponse["user"],
      token,
      message: "Login successful",
    };
  }

  // =========================================================================
  // 4. FORGOT PASSWORD
  // =========================================================================
  static async forgotPassword(
    payload: IForgotPasswordPayload,
    clientInfo: IClientInfo,
  ): Promise<IAuthResponse> {
    const user = AuthValidator.ensureUserExists(
      await AuthRepository.findByEmail(payload.email),
      "No account found with this email address",
    );

    await AuthService.issueOtpSession(user, "password_reset", clientInfo);

    return {
      userId: user.id,
      email: user.email,
      message: "Password reset OTP has been sent to your email.",
    };
  }

  // =========================================================================
  // 5. SET NEW PASSWORD (Token-based)
  // =========================================================================
  static async setNewPassword(
    payload: ISetNewPasswordPayload,
    userId: string,
  ): Promise<IAuthResponse> {
    const validUserId = AuthValidator.ensureAuthToken(userId);

    const user = AuthValidator.ensureUserExists(
      await AuthRepository.findById(validUserId),
    );

    const resetSession = await AuthRepository.findLatestOtpSession(
      validUserId,
      "password_reset",
    );
    AuthValidator.ensureResetOtpVerified(Boolean(resetSession?.isOtpVerified));

    const hashedPassword = await hashPassword(payload.password);
    await AuthRepository.updatePassword(validUserId, hashedPassword);
    await AuthRepository.invalidateAllSessions(validUserId);

    return {
      message:
        "Password has been reset successfully. Please log in with your new password.",
    };
  }

  // =========================================================================
  // 6. CHANGE PASSWORD (Authenticated)
  // =========================================================================
  static async changePassword(
    userId: string,
    payload: IChangePasswordPayload,
  ): Promise<IAuthResponse> {
    const user = AuthValidator.ensureUserExists(
      await AuthRepository.findById(userId),
    );

    const isValid = await comparePassword(payload.oldPassword, user.password);
    AuthValidator.ensureCurrentPasswordMatches(isValid);
    AuthValidator.ensureNewPasswordDifferent(
      payload.oldPassword,
      payload.newPassword,
    );

    const hashedPassword = await hashPassword(payload.newPassword);
    await AuthRepository.updatePassword(userId, hashedPassword);

    return {
      message: "Password changed successfully",
    };
  }

  // =========================================================================
  // PRIVATE HELPER METHODS
  // =========================================================================

  /**
   * Resolves a role string or numeric ID into a database roleId.
   */
  private static async resolveRoleId(role: RoleType | number): Promise<number> {
    if (typeof role === "number") {
      return role;
    }
    const foundRole = AuthValidator.ensureRoleExists(
      await AuthRepository.findRoleByName(role),
    );
    return foundRole.id;
  }

  /**
   * Generates a new OTP, stores session metadata, and sends the email template.
   */
  private static async issueOtpSession(
    user: { id: string; email: string },
    purpose: OtpPurposeType,
    clientInfo: IClientInfo,
  ): Promise<void> {
    const otp = generateOtp();
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await AuthRepository.createSession({
      userId: user.id,
      otp,
      otpExpiresAt,
      otpPurpose: purpose,
      isOtpVerified: false,
      ...clientInfo,
    });

    try {
      await sendOtpEmail(user.email, otp, purpose);
    } catch (error: any) {
      console.error(
        `⚠️ Failed to send ${purpose} email to ${user.email}:`,
        error?.message || error,
      );
    }
  }
}

export default AuthService;
