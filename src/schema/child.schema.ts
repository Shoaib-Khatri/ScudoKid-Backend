import Joi from "joi";

export const getAllChildrenSchema = Joi.object().unknown(true);

export const getChildByIdSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.guid": "Child ID must be a valid UUID",
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
});

export const lockChildDeviceSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.guid": "Child ID must be a valid UUID",
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
  isLocked: Joi.boolean().required().messages({
    "any.required": "isLocked boolean flag is required",
  }),
  reason: Joi.string().trim().max(255).allow("", null).optional(),
}).unknown(true);

export const getChildPoliciesSchema = Joi.object({
  childId: Joi.string().uuid().optional(),
}).unknown(true);

export const getChildPoliciesByParentSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.guid": "Child ID must be a valid UUID",
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
}).unknown(true);
