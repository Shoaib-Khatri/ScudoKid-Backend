import Joi from "joi";
import {
  registerSchema,
  verifyOtpSchema,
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

  // Child device telemetry routes
  "/child/device/profile": {
    POST: upsertDeviceProfileSchema,
  },
  "/child/:childId/profile": {
    GET: getChildDeviceProfileSchema,
  },
};

export * from "./auth.schema";
export * from "./onboarding.schema";
export * from "./pairing.schema";
export * from "./child.schema";
