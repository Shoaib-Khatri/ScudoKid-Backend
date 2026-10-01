import Joi from "joi";
import { nameField, phoneField } from "./fields";

export const parentOnboardingSchema = Joi.object({
  parentName: nameField("Parent name"),
  phoneNo: phoneField(),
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
  childName: nameField("Child name"),
  dob: Joi.date().iso().max("now").required().messages({
    "date.base": "Date of birth must be a valid date",
    "date.format": "Date of birth must be in YYYY-MM-DD format",
    "date.max": "Date of birth cannot be in the future",
    "any.required": "Date of birth is required",
  }),
  gender: Joi.string().valid("male", "female", "other").insensitive().required().messages({
    "any.only": "Gender must be either male, female, or other",
    "any.required": "Gender is required",
  }),
  phoneNo: phoneField(false),
  image: Joi.string().allow("", null).optional(),
});

export const childDeviceParamSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.guid": "Child ID must be a valid UUID",
    "string.uuid": "Child ID must be a valid UUID",
    "string.empty": "Child ID cannot be empty",
    "any.required": "Child ID is required",
  }),
});
