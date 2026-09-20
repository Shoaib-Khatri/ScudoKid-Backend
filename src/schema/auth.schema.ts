import Joi from "joi";

export const registerSchema = Joi.object({
  email: Joi.string().email().required().messages({
    "string.email": "Must be a valid email address",
    "any.required": "Email is required",
  }),
  password: Joi.string().min(6).max(128).required().messages({
    "string.min": "Password must be at least 6 characters",
    "string.max": "Password must not exceed 128 characters",
    "any.required": "Password is required",
  }),
  role: Joi.string().valid("parent", "child", "admin").required().messages({
    "any.only": "Role must be either parent, child, or admin",
    "any.required": "Role is required",
  }),
});

export const verifyOtpSchema = Joi.object({
  userId: Joi.string().required().messages({
    "any.required": "User ID is required",
  }),
  otp: Joi.string().min(4).max(10).required().messages({
    "any.required": "OTP is required",
    "string.min": "OTP must be at least 4 digits",
    "string.max": "OTP must not exceed 10 digits",
  }),
});

export const loginSchema = Joi.object({
  email: Joi.string().email().required().messages({
    "string.email": "Must be a valid email address",
    "any.required": "Email is required",
  }),
  password: Joi.string().required().messages({
    "any.required": "Password is required",
  }),
});

export const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().required().messages({
    "string.email": "Must be a valid email address",
    "any.required": "Email is required",
  }),
});

export const setNewPasswordSchema = Joi.object({
  password: Joi.string().min(6).max(128).required().messages({
    "string.min": "New password must be at least 6 characters",
    "string.max": "New password must not exceed 128 characters",
    "any.required": "New password is required",
  }),
  userId: Joi.string().optional(),
});

export const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().required().messages({
    "any.required": "Current password is required",
  }),
  newPassword: Joi.string().min(6).max(128).required().messages({
    "string.min": "New password must be at least 6 characters",
    "string.max": "New password must not exceed 128 characters",
    "any.required": "New password is required",
  }),
});
