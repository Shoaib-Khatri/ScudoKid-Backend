import Joi from "joi";

export const sendEmergencyVoiceNoteSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  audioUrl: Joi.string().trim().max(500).allow("", null).optional(),
  title: Joi.string().trim().max(255).allow("", null).optional(),
  message: Joi.string().trim().allow("", null).optional(),
  durationSeconds: Joi.number().integer().min(1).max(600).optional(),
  overrideSilent: Joi.boolean().default(true).optional(),
  volume: Joi.number().integer().min(10).max(100).default(100).optional(),
}).unknown(true);

export const getChildVoiceNotesSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  page: Joi.number().integer().min(1).default(1).optional(),
  limit: Joi.number().integer().min(1).max(100).default(20).optional(),
}).unknown(true);

export const getVoiceNoteByIdSchema = Joi.object({
  id: Joi.string().uuid().required().messages({
    "string.uuid": "Voice Note ID must be a valid UUID",
    "any.required": "Voice Note ID is required",
  }),
}).unknown(true);

export const updateVoiceNoteStatusSchema = Joi.object({
  id: Joi.string().uuid().required().messages({
    "string.uuid": "Voice Note ID must be a valid UUID",
    "any.required": "Voice Note ID is required",
  }),
  status: Joi.string()
    .valid("DELIVERED", "PLAYING", "PLAYED", "FAILED")
    .required()
    .messages({
      "any.required": "status is required",
    }),
  failureReason: Joi.string().trim().max(255).allow("", null).optional(),
}).unknown(true);

