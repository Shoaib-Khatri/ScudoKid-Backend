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
  getAllChildrenSchema,
  getChildByIdSchema,
  lockChildDeviceSchema,
  getChildPoliciesSchema,
  getChildPoliciesByParentSchema,
} from "./child.schema";
import {
  upsertDeviceProfileSchema,
  updateDeviceOnlineStatusSchema,
  updateDeviceBatterySchema,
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
  recordForegroundAppSchema,
  syncAppUsageSchema,
  getChildAppUsageSchema,
  getCurrentOpenAppSchema,
} from "./app.schema";
import { getParentProfileSchema } from "./parent.schema";
import {
  addBlockedWebsiteSchema,
  updateBlockedWebsiteSchema,
  toggleWebsiteBlockSchema,
  removeBlockedWebsiteSchema,
  getChildWebsitesSchema,
  recordWebsiteAttemptSchema,
  getChildWebsiteAttemptsSchema,
  getChildCategoriesSchema,
  addCustomCategorySchema,
  toggleCategoryBlockSchema,
  deleteCustomCategorySchema,
  getWebActivityAnalyticsSchema,
  sendWeeklyDigestEmailSchema,
} from "./website.schema";
import {
  childIdParamSchema,
  setScreenTimeLimitSchema,
  grantBonusTimeSchema,
  createRoutineSchema,
  updateRoutineSchema,
  deleteRoutineSchema,
  createTimeRequestSchema,
  resolveTimeRequestSchema,
  syncScreenTimeTelemetrySchema,
} from "./screenTime.schema";
import {
  getNotificationsSchema,
  getUnreadCountsSchema,
  markNotificationReadSchema,
  markAllNotificationsReadSchema,
} from "./notification.schema";
import {
  sendEmergencyVoiceNoteSchema,
  getChildVoiceNotesSchema,
  getVoiceNoteByIdSchema,
  updateVoiceNoteStatusSchema,
} from "./emergency.schema";

export const schemas: { [key: string]: { [method: string]: Joi.ObjectSchema } } = {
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
  "/onboarding/parent": {
    POST: parentOnboardingSchema,
  },
  "/onboarding/child": {
    POST: childOnboardingSchema,
  },
  "/onboarding/children": {
    GET: Joi.object().unknown(true),
  },
  "/onboarding/child/:childId": {
    GET: childDeviceParamSchema,
  },

  // Pairing routes
  "/pairing/initiate": {
    POST: initiatePairingSchema,
  },
  "/pairing/confirm": {
    POST: confirmPairingSchema,
  },
  "/pairing/unpair": {
    POST: unpairChildSchema,
  },

  // Child routes
  "/child/all": {
    GET: getAllChildrenSchema,
  },
  "/child/policies": {
    GET: getChildPoliciesSchema,
  },
  "/child/:childId": {
    GET: getChildByIdSchema,
  },
  "/child/:childId/policies": {
    GET: getChildPoliciesByParentSchema,
  },
  "/child/:childId/lock": {
    PATCH: lockChildDeviceSchema,
  },

  // Device telemetry and permission routes
  "/device/profile": {
    POST: upsertDeviceProfileSchema,
    GET: Joi.object().unknown(true),
  },
  "/device/online": {
    PATCH: updateDeviceOnlineStatusSchema,
    PUT: updateDeviceOnlineStatusSchema,
  },
  "/device/online-status": {
    PATCH: updateDeviceOnlineStatusSchema,
    PUT: updateDeviceOnlineStatusSchema,
  },
  "/device/battery": {
    PATCH: updateDeviceBatterySchema,
    PUT: updateDeviceBatterySchema,
  },
  "/device/permissions": {
    POST: updateDevicePermissionsSchema,
    PATCH: updateDevicePermissionsSchema,
    GET: Joi.object().unknown(true),
  },
  "/device/fcm-token": {
    POST: updateFcmTokenSchema,
    PATCH: updateFcmTokenSchema,
  },
  "/device/:childId": {
    GET: getChildDeviceProfileSchema,
  },
  "/device/:childId/permissions": {
    GET: getChildPermissionsSchema,
  },

  // App routes
  "/apps/sync": {
    POST: syncInstalledAppsSchema,
  },
  "/apps/foreground": {
    POST: recordForegroundAppSchema,
  },
  "/apps/usage": {
    POST: syncAppUsageSchema,
  },
  "/apps/child/:childId": {
    GET: getChildInstalledAppsSchema,
  },
  "/apps/:childId/usage": {
    GET: getChildAppUsageSchema,
  },
  "/apps/:childId/current": {
    GET: getCurrentOpenAppSchema,
  },
  "/apps/:childId/block": {
    PATCH: blockAppSchema,
  },
  "/apps/:childId": {
    GET: getChildInstalledAppsSchema,
  },
  "/apps/icon": {
    POST: uploadAppIconSchema,
  },
  "/apps/:appId/icon": {
    POST: uploadAppIconSchema,
  },
  "/apps/block": {
    PATCH: blockAppSchema,
  },
  "/apps": {
    GET: Joi.object().unknown(true),
  },

  // Website blocking routes
  "/websites/attempt": {
    POST: recordWebsiteAttemptSchema,
  },
  "/websites": {
    GET: Joi.object().unknown(true),
  },
  "/websites/:childId/analytics": {
    GET: getWebActivityAnalyticsSchema,
  },
  "/websites/:childId/digest": {
    POST: sendWeeklyDigestEmailSchema,
  },
  "/websites/:childId/attempts": {
    GET: getChildWebsiteAttemptsSchema,
  },
  "/websites/:childId/categories/block": {
    PATCH: toggleCategoryBlockSchema,
  },
  "/websites/:childId/categories/:categoryId": {
    DELETE: deleteCustomCategorySchema,
  },
  "/websites/:childId/categories": {
    GET: getChildCategoriesSchema,
    POST: addCustomCategorySchema,
  },
  "/websites/:childId/block": {
    PATCH: toggleWebsiteBlockSchema,
  },
  "/websites/:childId": {
    POST: addBlockedWebsiteSchema,
    GET: getChildWebsitesSchema,
  },
  "/websites/:childId/:websiteId": {
    PATCH: updateBlockedWebsiteSchema,
    DELETE: removeBlockedWebsiteSchema,
  },

  // Screen time routes
  "/screen-time/status": {
    GET: Joi.object().unknown(true),
  },
  "/screen-time/request": {
    POST: createTimeRequestSchema,
  },
  "/screen-time/telemetry": {
    POST: syncScreenTimeTelemetrySchema,
  },
  "/screen-time/:childId/summary": {
    GET: childIdParamSchema,
  },
  "/screen-time/:childId/limit": {
    POST: setScreenTimeLimitSchema,
  },
  "/screen-time/:childId/bonus": {
    POST: grantBonusTimeSchema,
  },
  "/screen-time/:childId/routines": {
    GET: childIdParamSchema,
    POST: createRoutineSchema,
  },
  "/screen-time/:childId/routines/:routineId": {
    PATCH: updateRoutineSchema,
    DELETE: deleteRoutineSchema,
  },
  "/screen-time/:childId/requests": {
    GET: childIdParamSchema,
  },
  "/screen-time/:childId/requests/:requestId": {
    PATCH: resolveTimeRequestSchema,
  },

  // Parent profile routes
  "/parent/profile": {
    GET: getParentProfileSchema,
  },

  // Notification / Alert routes
  "/notifications": {
    GET: getNotificationsSchema,
  },
  "/notifications/unread-count": {
    GET: getUnreadCountsSchema,
  },
  "/notifications/read-all": {
    PATCH: markAllNotificationsReadSchema,
    PUT: markAllNotificationsReadSchema,
  },
  "/notifications/:id/read": {
    PATCH: markNotificationReadSchema,
    PUT: markNotificationReadSchema,
  },
  "/notifications/:id": {
    DELETE: markNotificationReadSchema,
  },

  // Alerts aliases
  "/alerts": {
    GET: getNotificationsSchema,
  },
  "/alerts/unread-count": {
    GET: getUnreadCountsSchema,
  },
  "/alerts/read-all": {
    PATCH: markAllNotificationsReadSchema,
    PUT: markAllNotificationsReadSchema,
  },
  "/alerts/:id/read": {
    PATCH: markNotificationReadSchema,
    PUT: markNotificationReadSchema,
  },
  "/alerts/:id": {
    DELETE: markNotificationReadSchema,
  },

  // Emergency Voice Note routes
  "/emergency/voice-note": {
    POST: sendEmergencyVoiceNoteSchema,
  },
  "/emergency/voice-notes/:childId": {
    GET: getChildVoiceNotesSchema,
  },
  "/emergency/voice-note/:id": {
    GET: getVoiceNoteByIdSchema,
  },
  "/emergency/voice-note/:id/status": {
    PATCH: updateVoiceNoteStatusSchema,
    PUT: updateVoiceNoteStatusSchema,
  },
};

export const routeValidators = schemas;

export * from "./auth.schema";
export * from "./onboarding.schema";
export * from "./pairing.schema";
export * from "./child.schema";
export * from "./device.schema";
export * from "./app.schema";
export * from "./website.schema";
export * from "./screenTime.schema";
export * from "./parent.schema";
export * from "./notification.schema";
export * from "./emergency.schema";
