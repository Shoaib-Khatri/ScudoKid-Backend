import Joi from "joi";
import { PERMISSION_STATUSES } from "../constant/permissions";

const permissionEntrySchema = Joi.object({
  status: Joi.string()
    .valid(...PERMISSION_STATUSES)
    .required()
    .messages({
      "string.empty": "Permission status cannot be empty",
      "any.required": "Permission status is required",
      "any.only": `Permission status must be one of: ${PERMISSION_STATUSES.join(", ")}`,
    }),
  updatedAt: Joi.date().iso().optional(),
})
  .unknown(true)
  .optional();

const permissionsSchema = Joi.object()
  .pattern(Joi.string(), permissionEntrySchema)
  .unknown(true)
  .optional();

const optionalString = (max = 255) => Joi.string().max(max).allow("", null).optional();

export const upsertDeviceProfileSchema = Joi.object({
  purpose: Joi.string().valid("android", "ios").optional(),
  os: optionalString(30),
  osVersion: optionalString(50),
  sdkVersion: optionalString(30),
  manufacturer: optionalString(100),
  model: optionalString(100),
  totalRam: Joi.number().integer().min(0).optional(),
  totalStorage: Joi.number().integer().min(0).optional(),
  freeStorage: Joi.number().integer().min(0).optional(),
  batteryLevel: Joi.number().integer().min(0).max(100).optional(),
  isCharging: Joi.boolean().optional(),
  powerSource: optionalString(20),
  screenOn: Joi.boolean().optional(),
  availableRam: Joi.number().integer().min(0).optional(),
  networkType: optionalString(20),
  networkStrength: Joi.number().integer().min(-150).max(0).optional(),
  wifiSsid: optionalString(64),
  isVpnActive: Joi.boolean().optional(),
  isGpsEnabled: Joi.boolean().optional(),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  accuracy: Joi.number().min(0).optional(),
  rawPayload: Joi.object().unknown(true).optional(),
  isRooted: Joi.boolean().optional(),
  isEmulator: Joi.boolean().optional(),
  lockScreenEnabled: Joi.boolean().optional(),
  adbEnabled: Joi.boolean().optional(),
  timezone: optionalString(50),
  language: optionalString(30),
  carrier: optionalString(100),
  simState: optionalString(50),
  airplaneModeOn: Joi.boolean().optional(),
  fcmToken: Joi.string().allow("", null).optional(),
  permissions: permissionsSchema,
  isOnline: Joi.boolean().optional(),
}).unknown(true);

export const updateDeviceOnlineStatusSchema = Joi.object({
  isOnline: Joi.boolean().required().messages({
    "any.required": "isOnline boolean flag is required",
  }),
  networkType: optionalString(20),
  wifiSsid: optionalString(64),
}).unknown(true);

export const updateDeviceBatterySchema = Joi.object({
  batteryLevel: Joi.number().integer().min(0).max(100).required().messages({
    "number.base": "batteryLevel must be a number between 0 and 100",
    "number.min": "batteryLevel cannot be less than 0",
    "number.max": "batteryLevel cannot exceed 100",
    "any.required": "batteryLevel is required",
  }),
  isCharging: Joi.boolean().optional(),
  powerSource: optionalString(20),
}).unknown(true);

export const updateFcmTokenSchema = Joi.object({
  fcmToken: Joi.string().trim().required().messages({
    "string.empty": "FCM token cannot be empty",
    "any.required": "FCM token is required",
  }),
});

export const updateDevicePermissionsSchema = Joi.object({
  permissions: Joi.object()
    .pattern(Joi.string(), permissionEntrySchema)
    .min(1)
    .required()
    .messages({
      "object.min": "At least one permission must be provided in permissions",
      "any.required": "Permissions object is required",
    }),
}).unknown(true);

export const getChildDeviceProfileSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
});

export const getChildPermissionsSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
});
