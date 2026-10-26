import Joi from "joi";

const installedAppSchema = Joi.object({
  packageName: Joi.string().trim().min(1).max(255).required().messages({
    "string.empty": "Package name cannot be empty",
    "any.required": "Package name is required",
  }),
  appName: Joi.string().trim().min(1).max(255).required().messages({
    "string.empty": "App name cannot be empty",
    "any.required": "App name is required",
  }),
  versionName: Joi.string().trim().max(255).allow("", null).optional(),
  versionCode: Joi.number().integer().min(0).optional(),
  icon: Joi.string().allow("", null).optional(),
  category: Joi.string().trim().max(100).allow("", null).optional(),
  isSystemApp: Joi.boolean().optional(),
  installedAt: Joi.date().iso().optional(),
}).unknown(true);

export const syncInstalledAppsSchema = Joi.object({
  apps: Joi.array().items(installedAppSchema).min(1).max(1000).required().messages({
    "array.min": "At least one installed app must be provided",
    "array.max": "Too many apps in a single sync request",
    "any.required": "Apps array is required",
  }),
});

export const getChildInstalledAppsSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
});

export const uploadAppIconSchema = Joi.object({
  packageName: Joi.string().trim().min(1).max(255).required().messages({
    "string.empty": "Package name cannot be empty",
    "any.required": "Package name is required",
  }),
  icon: Joi.string().optional(),
  image: Joi.string().optional(),
}).unknown(true);

export const blockAppSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  packageName: Joi.string().trim().min(1).max(255).required().messages({
    "string.empty": "Package name cannot be empty",
    "any.required": "Package name is required",
  }),
  isBlocked: Joi.boolean().required().messages({
    "any.required": "isBlocked flag is required",
  }),
}).unknown(true);
