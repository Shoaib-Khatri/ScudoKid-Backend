import fs from "node:fs";
import { Request, Response, NextFunction } from "express";
import Boom from "@hapi/boom";
import { HTTPMethod } from "../interfaces/validation";
import { BODY_METHODS } from "../constant/validation";
import { upload, UPLOAD_URL_PREFIX } from "./upload.middleware";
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
    // If a file was uploaded, attach its URL to req.body.image, req.body.icon, and req.body.audioUrl
    if (req.file) {
      const publicUrl = `${UPLOAD_URL_PREFIX}/${req.file.filename}`;
      req.body.image = publicUrl;
      req.body.icon = publicUrl;
      req.body.audioUrl = publicUrl;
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
      // Clean up uploaded file if validation failed
      if (req.file?.path) {
        fs.promises.unlink(req.file.path).catch(() => {});
      }
      const message = error.details.map((d) => d.message.replace(/['"]/g, "")).join(", ");
      return next(Boom.badRequest(message));
    }

    applyValidatedValues(req, method, value);
    next();
  };

  // If request is multipart/form-data, parse fields and files with Multer first
  if (req.is("multipart/form-data")) {
    upload.any()(req, _res, (err: any) => {
      if (err) {
        return next(Boom.badRequest(err.message || "File upload error"));
      }
      if (req.files && Array.isArray(req.files) && req.files.length > 0) {
        req.file = req.files[0];
      }
      runValidation();
    });
  } else {
    runValidation();
  }
};

export const validateRoute = globalValidationMiddleware;
export default globalValidationMiddleware;
