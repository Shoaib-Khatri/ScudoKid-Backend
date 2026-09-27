import Joi from "joi";
import {
  registerSchema,
  verifyOtpSchema,
  resendOtpSchema,
  loginSchema,
  forgotPasswordSchema,
  setNewPasswordSchema,
  changePasswordSchema,
} from "./auth.schema";
import { parentOnboardingSchema, childOnboardingSchema } from "./onboarding.schema";
import { initiatePairingSchema, confirmPairingSchema, unpairChildSchema } from "./pairing.schema";
import {
  upsertDeviceProfileSchema,
  getChildDeviceProfileSchema,
  getChildByIdSchema,
} from "./child.schema";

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
  "/auth/resend-otp": {
    POST: resendOtpSchema,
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

  // Device Pairing routes
  "/pairing/initiate": {
    POST: initiatePairingSchema,
  },
  "/pairing/confirm": {
    POST: confirmPairingSchema,
  },
  "/pairing/child/:childId/unpair": {
    POST: unpairChildSchema,
  },

  // Child device telemetry and info routes
  "/child/all": {
    GET: Joi.object().unknown(true),
  },
  "/child/device/profile": {
    POST: upsertDeviceProfileSchema,
  },
  "/child/:childId/profile": {
    GET: getChildDeviceProfileSchema,
  },
  "/child/:childId": {
    GET: getChildByIdSchema,
  },
};

export * from "./auth.schema";
export * from "./onboarding.schema";
export * from "./pairing.schema";
export * from "./child.schema";
