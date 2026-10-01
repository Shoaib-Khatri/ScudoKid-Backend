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
  buildId: optionalString(100),
  manufacturer: optionalString(100),
  model: optionalString(100),
  hashedDeviceId: optionalString(128),
  totalRam: Joi.number().integer().min(0).optional(),
  totalStorage: Joi.number().integer().min(0).optional(),
  freeStorage: Joi.number().integer().min(0).optional(),
  screenResolution: optionalString(30),
  batteryLevel: Joi.number().integer().min(0).max(100).optional(),
  isCharging: Joi.boolean().optional(),
  isRooted: Joi.boolean().optional(),
  isEmulator: Joi.boolean().optional(),
  lockScreenEnabled: Joi.boolean().optional(),
  adbEnabled: Joi.boolean().optional(),
  timezone: optionalString(50),
  language: optionalString(30),
  carrier: optionalString(100),
  simState: optionalString(50),
  airplaneModeOn: Joi.boolean().optional(),
  uptimeSeconds: Joi.number().integer().min(0).optional(),
  lastBootTime: Joi.date().iso().optional(),
  permissions: permissionsSchema,
}).unknown(true);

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
