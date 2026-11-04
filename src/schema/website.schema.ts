import Joi from "joi";

// ==================== WEBSITES ====================

export const addBlockedWebsiteSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  domain: Joi.string().trim().min(1).max(255).required().messages({
    "string.empty": "Domain cannot be empty",
    "any.required": "Domain is required",
  }),
  url: Joi.string().trim().max(1000).allow("", null).optional(),
  title: Joi.string().trim().max(255).allow("", null).optional(),
  category: Joi.string().trim().max(100).allow("", null).optional(),
  isBlocked: Joi.boolean().optional(),
}).unknown(true);

export const updateBlockedWebsiteSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  websiteId: Joi.string().uuid().required().messages({
    "string.uuid": "Website ID must be a valid UUID",
    "any.required": "Website ID is required",
  }),
  title: Joi.string().trim().max(255).allow("", null).optional(),
  category: Joi.string().trim().max(100).allow("", null).optional(),
  isBlocked: Joi.boolean().optional(),
}).unknown(true);

export const toggleWebsiteBlockSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  domain: Joi.string().trim().min(1).max(255).required().messages({
    "string.empty": "Domain cannot be empty",
    "any.required": "Domain is required",
  }),
  isBlocked: Joi.boolean().required().messages({
    "any.required": "isBlocked flag is required",
  }),
}).unknown(true);

export const removeBlockedWebsiteSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  websiteId: Joi.string().uuid().required().messages({
    "string.uuid": "Website ID must be a valid UUID",
    "any.required": "Website ID is required",
  }),
}).unknown(true);

export const getChildWebsitesSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
}).unknown(true);

export const recordWebsiteAttemptSchema = Joi.object({
  url: Joi.string().trim().min(1).max(2000).required().messages({
    "string.empty": "Attempted URL cannot be empty",
    "any.required": "Attempted URL is required",
  }),
  domain: Joi.string().trim().max(255).optional(),
  category: Joi.string().trim().max(100).optional(),
  browser: Joi.string().trim().max(100).optional(),
  attemptedAt: Joi.date().iso().optional(),
}).unknown(true);

export const getChildWebsiteAttemptsSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  page: Joi.number().integer().min(1).optional(),
  limit: Joi.number().integer().min(1).max(100).optional(),
}).unknown(true);

// ==================== CATEGORIES ====================

export const getChildCategoriesSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
}).unknown(true);

export const addCustomCategorySchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  name: Joi.string().trim().min(1).max(100).required().messages({
    "string.empty": "Category name cannot be empty",
    "any.required": "Category name is required",
  }),
  description: Joi.string().trim().max(255).allow("", null).optional(),
  isBlocked: Joi.boolean().optional(),
  domains: Joi.array().items(Joi.string().trim().min(1)).optional(),
}).unknown(true);

export const toggleCategoryBlockSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  name: Joi.string().trim().min(1).max(100).required().messages({
    "string.empty": "Category name cannot be empty",
    "any.required": "Category name is required",
  }),
  isBlocked: Joi.boolean().required().messages({
    "any.required": "isBlocked flag is required",
  }),
}).unknown(true);

export const deleteCustomCategorySchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  categoryId: Joi.string().uuid().required().messages({
    "string.uuid": "Category ID must be a valid UUID",
    "any.required": "Category ID is required",
  }),
}).unknown(true);

// ==================== ANALYTICS & DIGEST ====================

export const getWebActivityAnalyticsSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  timeframe: Joi.string().valid("today", "week", "month", "all").optional(),
}).unknown(true);

export const sendWeeklyDigestEmailSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
}).unknown(true);
