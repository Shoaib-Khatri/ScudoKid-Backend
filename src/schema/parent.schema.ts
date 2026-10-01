import Joi from "joi";

/**
 * Validator schema for GET parent profile and details.
 */
export const getParentProfileSchema = Joi.object().unknown(true);
