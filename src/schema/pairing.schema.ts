import Joi from "joi";

export const initiatePairingSchema = Joi.object({
  code: Joi.string().trim().length(6).required().messages({
    "string.empty": "Pairing code cannot be empty",
    "string.length": "Pairing code must be exactly 6 characters",
    "any.required": "Pairing code is required",
  }),
  deviceInfo: Joi.object().optional(),
});

export const confirmPairingSchema = Joi.object({
  code: Joi.string().trim().length(6).required().messages({
    "string.empty": "Pairing code cannot be empty",
    "string.length": "Pairing code must be exactly 6 characters",
    "any.required": "Pairing code is required",
  }),
  pairingToken: Joi.string().required().messages({
    "string.empty": "Pairing session token cannot be empty",
    "any.required": "Pairing session token is required",
  }),
  deviceInfo: Joi.object({
    deviceName: Joi.string().optional(),
    model: Joi.string().optional(),
    os: Joi.string().optional(),
    deviceId: Joi.string().optional(),
    fcmToken: Joi.string().optional(),
  })
    .unknown(true)
    .optional(),
});

export const unpairChildSchema = Joi.object({
  childId: Joi.string().uuid().required().messages({
    "string.uuid": "Child ID must be a valid UUID",
    "any.required": "Child ID is required",
  }),
});
