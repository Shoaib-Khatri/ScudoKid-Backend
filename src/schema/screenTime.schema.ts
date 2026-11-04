import Joi from "joi";

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DAYS_OF_WEEK = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

export const childIdParamSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
}).unknown(true);

export const setScreenTimeLimitSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  dailyLimitMinutes: Joi.number().integer().min(0).max(1440).required().messages({
    "number.base": "Daily limit must be a number of minutes",
    "number.min": "Daily limit cannot be negative",
    "number.max": "Daily limit cannot exceed 1440 minutes (24 hours)",
    "any.required": "Daily limit in minutes is required",
  }),
  weekendLimitMinutes: Joi.number().integer().min(0).max(1440).allow(null).optional(),
  isEnabled: Joi.boolean().optional(),
}).unknown(true);

export const grantBonusTimeSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  minutes: Joi.number().integer().min(1).max(720).optional().messages({
    "number.min": "Bonus minutes must be at least 1",
    "number.max": "Bonus minutes cannot exceed 720 (12 hours)",
  }),
  allowContinueUsage: Joi.boolean().optional(),
})
  .or("minutes", "allowContinueUsage")
  .unknown(true);

export const createRoutineSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  name: Joi.string().trim().min(1).max(100).required().messages({
    "string.empty": "Routine name cannot be empty",
    "any.required": "Routine name is required",
  }),
  startTime: Joi.string().regex(TIME_REGEX).required().messages({
    "string.pattern.base": "Start time must be in HH:mm format (e.g. 21:00)",
    "any.required": "Start time is required",
  }),
  endTime: Joi.string().regex(TIME_REGEX).required().messages({
    "string.pattern.base": "End time must be in HH:mm format (e.g. 07:00)",
    "any.required": "End time is required",
  }),
  daysOfWeek: Joi.array()
    .items(Joi.string().valid(...DAYS_OF_WEEK))
    .min(1)
    .required()
    .messages({
      "array.min": "At least one day of the week must be selected",
      "any.required": "Days of week is required",
    }),
  isEnabled: Joi.boolean().optional(),
  action: Joi.string().valid("LOCK_DEVICE").default("LOCK_DEVICE").optional(),
}).unknown(true);

export const updateRoutineSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  routineId: Joi.string().uuid().required().messages({
    "string.uuid": "Routine ID must be a valid UUID",
    "any.required": "Routine ID is required",
  }),
  name: Joi.string().trim().min(1).max(100).optional(),
  startTime: Joi.string().regex(TIME_REGEX).optional().messages({
    "string.pattern.base": "Start time must be in HH:mm format (e.g. 21:00)",
  }),
  endTime: Joi.string().regex(TIME_REGEX).optional().messages({
    "string.pattern.base": "End time must be in HH:mm format (e.g. 07:00)",
  }),
  daysOfWeek: Joi.array()
    .items(Joi.string().valid(...DAYS_OF_WEEK))
    .min(1)
    .optional(),
  isEnabled: Joi.boolean().optional(),
  action: Joi.string().valid("LOCK_DEVICE").optional(),
}).unknown(true);

export const deleteRoutineSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  routineId: Joi.string().uuid().required().messages({
    "string.uuid": "Routine ID must be a valid UUID",
    "any.required": "Routine ID is required",
  }),
}).unknown(true);

export const createTimeRequestSchema = Joi.object({
  requestedMinutes: Joi.number().integer().min(1).max(360).required().messages({
    "number.min": "Requested minutes must be at least 1",
    "number.max": "Requested minutes cannot exceed 360",
    "any.required": "Requested minutes is required",
  }),
  reason: Joi.string().trim().max(255).allow("", null).optional(),
}).unknown(true);

export const resolveTimeRequestSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  requestId: Joi.string().uuid().required().messages({
    "string.uuid": "Request ID must be a valid UUID",
    "any.required": "Request ID is required",
  }),
  status: Joi.string().valid("ACCEPTED", "REJECTED").required().messages({
    "any.only": "Status must be either ACCEPTED or REJECTED",
    "any.required": "Status is required",
  }),
  grantedMinutes: Joi.number().integer().min(1).max(360).optional().messages({
    "number.min": "Granted minutes must be at least 1",
    "number.max": "Granted minutes cannot exceed 360",
  }),
  responseNote: Joi.string().trim().max(255).allow("", null).optional(),
}).unknown(true);

export const syncScreenTimeTelemetrySchema = Joi.object({
  screenTimeSeconds: Joi.number().integer().min(0).required().messages({
    "number.min": "screenTimeSeconds cannot be negative",
    "any.required": "screenTimeSeconds is required",
  }),
  unlockCount: Joi.number().integer().min(0).optional(),
  date: Joi.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .messages({
      "string.pattern.base": "Date must be in YYYY-MM-DD format",
    }),
}).unknown(true);

