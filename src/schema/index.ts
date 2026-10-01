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
import { getChildByIdSchema } from "./child.schema";
import {
  upsertDeviceProfileSchema,
  getChildDeviceProfileSchema,
  updateDevicePermissionsSchema,
  getChildPermissionsSchema,
} from "./device.schema";
import { syncInstalledAppsSchema, getChildInstalledAppsSchema } from "./app.schema";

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

  // Child routes
  "/child/all": {
    GET: Joi.object().unknown(true),
  },
  "/child/:childId": {
    GET: getChildByIdSchema,
  },

  // Device routes
  "/device/profile": {
    POST: upsertDeviceProfileSchema,
    GET: Joi.object().unknown(true),
  },
  "/device/permissions": {
    POST: updateDevicePermissionsSchema,
    GET: Joi.object().unknown(true),
  },
  "/device/:childId/profile": {
    GET: getChildDeviceProfileSchema,
  },
  "/device/:childId/permissions": {
    GET: getChildPermissionsSchema,
  },

  // Installed apps routes
  "/apps/sync": {
    POST: syncInstalledAppsSchema,
  },
  "/apps": {
    GET: Joi.object().unknown(true),
  },
  "/apps/:childId": {
    GET: getChildInstalledAppsSchema,
  },
};

export * from "./auth.schema";
export * from "./onboarding.schema";
export * from "./pairing.schema";
export * from "./child.schema";
export * from "./device.schema";
export * from "./app.schema";
