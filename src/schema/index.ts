import Joi from "joi";
import {
  registerSchema,
  verifyOtpSchema,
  loginSchema,
  forgotPasswordSchema,
  setNewPasswordSchema,
  changePasswordSchema,
} from "./auth.schema";
import {
  parentOnboardingSchema,
  childOnboardingSchema,
} from "./onboarding.schema";

/**
 * Route validator definitions organized by path and HTTP method.
 */
export const routeValidators: Record<string, Record<string, Joi.Schema>> = {
  // Auth routes
  "/auth/register": {
    POST: registerSchema,
  },
  "/auth/verify-otp": {
    POST: verifyOtpSchema,
  },
  "/auth/login": {
    POST: loginSchema,
  },
  "/auth/forgot-password": {
    POST: forgotPasswordSchema,
  },
  "/auth/set-new-password": {
    POST: setNewPasswordSchema,
  },
  "/auth/change-password": {
    POST: changePasswordSchema,
  },

  // Onboarding routes
  "/onboarding/step-1": {
    POST: parentOnboardingSchema,
  },
  "/onboarding/step-2": {
    POST: childOnboardingSchema,
  },
};

export * from "./auth.schema";
export * from "./onboarding.schema";
