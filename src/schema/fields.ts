import Joi from "joi";

/**
 * Shared Joi field factories so common validation rules (and their messages)
 * are defined once instead of repeated across every schema that needs them.
 */

export const emailField = (): Joi.StringSchema =>
  Joi.string().trim().lowercase().email().required().messages({
    "string.email": "Must be a valid email address",
    "any.required": "Email is required",
  });

export const passwordField = (min = 6, max = 128, label = "Password"): Joi.StringSchema =>
  Joi.string()
    .min(min)
    .max(max)
    .required()
    .messages({
      "string.min": `${label} must be at least ${min} characters`,
      "string.max": `${label} must not exceed ${max} characters`,
      "any.required": `${label} is required`,
    });

export const phoneField = (required = true): Joi.StringSchema => {
  const base = Joi.string()
    .trim()
    .pattern(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]{6,20}$/)
    .messages({
      "string.empty": "Phone number cannot be empty",
      "string.pattern.base": "Must be a valid phone number",
      "any.required": "Phone number is required",
    });
  return required ? base.required() : base.allow("", null).optional();
};

export const pairingCodeField = (): Joi.StringSchema =>
  Joi.string().trim().length(6).required().messages({
    "string.empty": "Pairing code cannot be empty",
    "string.length": "Pairing code must be exactly 6 characters",
    "any.required": "Pairing code is required",
  });

export const nameField = (label: string, min = 2, max = 100): Joi.StringSchema =>
  Joi.string()
    .trim()
    .min(min)
    .max(max)
    .required()
    .messages({
      "string.empty": `${label} cannot be empty`,
      "any.required": `${label} is required`,
      "string.min": `${label} must be at least ${min} characters`,
      "string.max": `${label} must not exceed ${max} characters`,
    });
