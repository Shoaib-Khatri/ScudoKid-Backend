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
  userId: Joi.string().optional().messages({
    "string.empty": "User ID cannot be empty",
  }),
  email: emailField().optional(),
  otp: Joi.string().length(6).required().messages({
    "any.required": "OTP is required",
    "string.length": "OTP must be exactly 6 digits",
  }),
})
  .or("userId", "email")
  .messages({
    "object.missing": "Either userId or email is required to verify OTP",
  });

export const resendOtpSchema = Joi.object({
  userId: Joi.string().optional().messages({
    "string.empty": "User ID cannot be empty",
  }),
  email: emailField().optional(),
  purpose: Joi.string().valid("verification", "password_reset").optional().messages({
    "any.only": "Purpose must be either 'verification' or 'password_reset'",
  }),
})
  .or("userId", "email")
  .messages({
    "object.missing": "Either userId or email is required to resend OTP",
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
