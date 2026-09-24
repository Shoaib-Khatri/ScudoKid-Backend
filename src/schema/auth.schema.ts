import Joi from "joi";
import { emailField, passwordField } from "./fields";

export const registerSchema = Joi.object({
  email: emailField(),
  password: passwordField(),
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
  email: emailField(),
  password: Joi.string().required().messages({
    "any.required": "Password is required",
  }),
});

export const forgotPasswordSchema = Joi.object({
  email: emailField(),
});

export const setNewPasswordSchema = Joi.object({
  password: passwordField(6, 128, "New password"),
});

export const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().required().messages({
    "any.required": "Current password is required",
  }),
  newPassword: passwordField(6, 128, "New password"),
});
