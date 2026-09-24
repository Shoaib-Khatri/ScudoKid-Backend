import { Request, Response, NextFunction } from "express";
import Boom from "@hapi/boom";
import { HTTPMethod } from "../interfaces/validation";
import { BODY_METHODS } from "../constant/validation";
import { upload, UPLOAD_FIELD_NAME, UPLOAD_URL_PREFIX } from "./upload.middleware";
import { matchSchema, normalizePath } from "./validation/index-builder";

/**
 * Writes the Joi-validated value back onto the request: body for
 * POST/PUT/PATCH, query otherwise.
 */
const applyValidatedValues = (req: Request, method: HTTPMethod, value: any): void => {
  if (BODY_METHODS.has(method)) {
    req.body = value;
  } else {
    // req.query is a getter in Express 5, so we must use defineProperty to override it
    Object.defineProperty(req, "query", {
      value,
      writable: true,
      enumerable: true,
      configurable: true,
    });
  }
};

export const globalValidationMiddleware = (req: Request, _res: Response, next: NextFunction) => {
  const method = req.method.toUpperCase() as HTTPMethod;
  const pathToCheck = normalizePath(req.originalUrl);
  const matched = matchSchema(method, pathToCheck);

  if (!matched) return next(); // No schema -> skip validation

  const { schema, params: pathParams } = matched;

  const runValidation = () => {
    // If a file was uploaded under the image field, attach its URL to req.body.image
    if (req.file) {
      req.body.image = `${UPLOAD_URL_PREFIX}/${req.file.filename}`;
    }

    // Determine what to validate: body for POST/PUT/PATCH, query for GET/DELETE
    // Include extracted path parameters in the validation target
    const target = {
      ...(BODY_METHODS.has(method) ? req.body : req.query),
      ...pathParams,
    };
    const { error, value } = schema.validate(target || {}, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const message = error.details.map((d) => d.message.replace(/['"]/g, "")).join(", ");
      return next(Boom.badRequest(message));
    }

    applyValidatedValues(req, method, value);
    next();
  };

  // If request is multipart/form-data, parse fields and file with Multer first
  if (req.is("multipart/form-data")) {
    upload.single(UPLOAD_FIELD_NAME)(req, _res, (err: any) => {
      if (err) {
        return next(Boom.badRequest(err.message || "File upload error"));
      }
      runValidation();
    });
  } else {
    runValidation();
  }
};

export const validateRoute = globalValidationMiddleware;
export default globalValidationMiddleware;
