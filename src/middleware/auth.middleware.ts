import { Request, Response, NextFunction } from "express";
import Boom from "@hapi/boom";
import { authenticateToken } from "../helpers/auth";

/**
 * HTTP Auth Middleware for Express routes.
 * Extracts Bearer token, verifies signature, and attaches user to req.
 */
export const authMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw Boom.unauthorized("Authorization token missing or malformed");
    }

    const token = authHeader.split(" ")[1];
    try {
      req.user = (await authenticateToken(token)).user;
    } catch (error) {
      // A raw jsonwebtoken error (verify-stage failure) isn't Boom-typed;
      // normalize it. A Boom error (resolve-stage failure) already carries
      // its own specific, safe-to-show message — let it pass through as-is.
      if (Boom.isBoom(error)) throw error;
      throw Boom.unauthorized("Invalid or expired token");
    }
    next();
  } catch (error) {
    next(error);
  }
};

export default authMiddleware;
