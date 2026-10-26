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
import {
  parentOnboardingSchema,
  childOnboardingSchema,
  childDeviceParamSchema,
} from "./onboarding.schema";
import { initiatePairingSchema, confirmPairingSchema, unpairChildSchema } from "./pairing.schema";
import {
  getChildByIdSchema,
  lockChildDeviceSchema,
  getChildPoliciesSchema,
  getChildPoliciesByParentSchema,
} from "./child.schema";
import {
  upsertDeviceProfileSchema,
  getChildDeviceProfileSchema,
  updateDevicePermissionsSchema,
  getChildPermissionsSchema,
  updateFcmTokenSchema,
} from "./device.schema";
import {
  syncInstalledAppsSchema,
  getChildInstalledAppsSchema,
  uploadAppIconSchema,
  blockAppSchema,
} from "./app.schema";
import { getParentProfileSchema } from "./parent.schema";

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
  "/onboarding/child/:childId/device": {
    GET: childDeviceParamSchema,
  },
  "/onboarding/child/:childId/regenerate-code": {
    POST: childDeviceParamSchema,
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
  "/child/policies": {
    GET: getChildPoliciesSchema,
  },
  "/child/:childId/policies": {
    GET: getChildPoliciesByParentSchema,
  },
  "/child/all": {
    GET: Joi.object().unknown(true),
  },
  "/child/:childId": {
    GET: getChildByIdSchema,
  },
  "/child/:childId/lock": {
    PATCH: lockChildDeviceSchema,
  },

  // Device routes
  "/device/fcm-token": {
    POST: updateFcmTokenSchema,
  },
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
  "/apps/icon": {
    POST: uploadAppIconSchema,
  },
  "/apps/:childId/block": {
    PATCH: blockAppSchema,
  },
  "/apps": {
    GET: Joi.object().unknown(true),
  },
  "/apps/:childId": {
    GET: getChildInstalledAppsSchema,
  },

  // Parent profile routes
  "/parent/profile": {
    GET: getParentProfileSchema,
  },
};

export * from "./auth.schema";
export * from "./onboarding.schema";
export * from "./pairing.schema";
export * from "./child.schema";
export * from "./device.schema";
export * from "./app.schema";
export * from "./parent.schema";
