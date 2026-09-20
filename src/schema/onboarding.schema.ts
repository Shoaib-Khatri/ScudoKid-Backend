import Joi from "joi";

export const parentOnboardingSchema = Joi.object({
  parentName: Joi.string().trim().min(2).max(100).required().messages({
    "string.empty": "Parent name cannot be empty",
    "any.required": "Parent name is required",
    "string.min": "Parent name must be at least 2 characters",
    "string.max": "Parent name must not exceed 100 characters",
  }),
  phoneNo: Joi.string()
    .trim()
    .pattern(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]{6,20}$/)
    .required()
    .messages({
      "string.empty": "Phone number cannot be empty",
      "string.pattern.base": "Must be a valid phone number",
      "any.required": "Phone number is required",
    }),
  country: Joi.string().trim().min(2).max(100).required().messages({
    "string.empty": "Country cannot be empty",
    "any.required": "Country is required",
  }),
  city: Joi.string().trim().min(2).max(100).required().messages({
    "string.empty": "City cannot be empty",
    "any.required": "City is required",
  }),
  relationship: Joi.string().trim().min(2).max(50).required().messages({
    "string.empty": "Relationship cannot be empty",
    "any.required": "Relationship (e.g. father, mother, guardian) is required",
  }),
  image: Joi.string().allow("", null).optional(),
});

export const childOnboardingSchema = Joi.object({
  childName: Joi.string().trim().min(2).max(100).required().messages({
    "string.empty": "Child name cannot be empty",
    "any.required": "Child name is required",
    "string.min": "Child name must be at least 2 characters",
    "string.max": "Child name must not exceed 100 characters",
  }),
  dob: Joi.date().iso().max("now").required().messages({
    "date.base": "Date of birth must be a valid date",
    "date.format": "Date of birth must be in YYYY-MM-DD format",
    "date.max": "Date of birth cannot be in the future",
    "any.required": "Date of birth is required",
  }),
  gender: Joi.string()
    .valid("male", "female", "other")
    .insensitive()
    .required()
    .messages({
      "any.only": "Gender must be either male, female, or other",
      "any.required": "Gender is required",
    }),
  phoneNo: Joi.string()
    .trim()
    .pattern(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]{6,20}$/)
    .allow("", null)
    .optional()
    .messages({
      "string.pattern.base": "Must be a valid phone number",
    }),
  image: Joi.string().allow("", null).optional(),
});
