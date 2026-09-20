import { Request, Response, NextFunction } from "express";
import Joi from "joi";
import Boom from "@hapi/boom";

/**
 * Express middleware for Joi schema validation.
 */
export const validate = (schema: Joi.ObjectSchema) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const message = error.details.map((d) => d.message).join("; ");
      throw Boom.badRequest(message);
    }

    req.body = value;
    next();
  };
};

/**
 * Domain Boom validation assertions for Authentication.
 */
export const AuthValidator = {
  /**
   * Ensures an email is not already registered.
   */
  ensureUniqueEmail(existing: unknown): void {
    if (existing) {
      throw Boom.conflict("Email already registered");
    }
  },

  /**
   * Asserts that a user exists in the database and returns the non-null user.
   */
  ensureUserExists<T>(
    user: T | null | undefined,
    message = "User not found",
  ): T {
    if (!user) {
      throw Boom.notFound(message);
    }
    return user;
  },

  /**
   * Asserts that an active OTP session exists and returns the non-null session.
   */
  ensureOtpSessionExists<T>(session: T | null | undefined): T {
    if (!session) {
      throw Boom.badRequest("No pending OTP request found for this user");
    }
    return session;
  },

  /**
   * Ensures the provided OTP matches.
   */
  ensureOtpMatches(isValid: boolean): void {
    if (!isValid) {
      throw Boom.badRequest("Invalid OTP code");
    }
  },

  /**
   * Ensures the OTP has not expired.
   */
  ensureOtpNotExpired(isExpired: boolean): void {
    if (isExpired) {
      throw Boom.badRequest("OTP code has expired. Please request a new one.");
    }
  },

  /**
   * Asserts that a user was found during login credentials check.
   */
  ensureValidUserCredentials<T>(user: T | null | undefined): T {
    if (!user) {
      throw Boom.unauthorized("Invalid email or password");
    }
    return user;
  },

  /**
   * Ensures user login credentials are valid.
   */
  ensureValidCredentials(isValid: boolean): void {
    if (!isValid) {
      throw Boom.unauthorized("Invalid email or password");
    }
  },

  /**
   * Asserts that an authentication token/userId exists and returns the non-null string.
   */
  ensureAuthToken(userId: string | undefined | null): string {
    if (!userId) {
      throw Boom.unauthorized(
        "Authentication token is required to set new password",
      );
    }
    return userId;
  },

  /**
   * Ensures that password reset OTP was verified prior to setting a new password.
   */
  ensureResetOtpVerified(isOtpVerified: boolean): void {
    if (!isOtpVerified) {
      throw Boom.forbidden(
        "OTP verification is required before setting a new password",
      );
    }
  },

  /**
   * Ensures the current password matches when changing password.
   */
  ensureCurrentPasswordMatches(isValid: boolean): void {
    if (!isValid) {
      throw Boom.badRequest("Current password is incorrect");
    }
  },

  /**
   * Ensures the new password is not identical to the current password.
   */
  ensureNewPasswordDifferent(oldPass: string, newPass: string): void {
    if (oldPass === newPass) {
      throw Boom.badRequest(
        "New password cannot be the same as the current password",
      );
    }
  },

  /**
   * Asserts that the requested role exists and returns the non-null role.
   */
  ensureRoleExists<T>(role: T | null | undefined): T {
    if (!role) {
      throw Boom.badRequest("Invalid role specified");
    }
    return role;
  },
};

export default validate;
