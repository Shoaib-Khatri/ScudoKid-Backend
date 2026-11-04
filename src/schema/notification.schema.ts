import Joi from "joi";

export const getNotificationsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1).optional(),
  limit: Joi.number().integer().min(1).max(100).default(20).optional(),
  childId: Joi.string().uuid().optional(),
  isRead: Joi.boolean().optional(),
  severity: Joi.string().valid("info", "warning", "critical").optional(),
  type: Joi.string().max(50).optional(),
}).unknown(true);

export const getUnreadCountsSchema = Joi.object({
  childId: Joi.string().uuid().optional(),
}).unknown(true);

export const markNotificationReadSchema = Joi.object({
  id: Joi.string().uuid().required().messages({
    "string.uuid": "Notification ID must be a valid UUID",
    "any.required": "Notification ID is required",
  }),
}).unknown(true);

export const markAllNotificationsReadSchema = Joi.object({
  childId: Joi.string().uuid().optional(),
}).unknown(true);

