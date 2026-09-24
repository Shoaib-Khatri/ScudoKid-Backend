import { Request, Response, NextFunction } from "express";
import Boom from "@hapi/boom";
import { verifyAccessToken } from "../helpers/auth";
import { Child } from "../models/Child";
import { CHILD_DEVICE_SESSION_PURPOSE } from "../constant/pairing";

export interface IChildContext {
  id: string;
  childId: string;
  parentId: string;
  name: string;
}

/**
 * Auth middleware for child-device routes. Verifies a Bearer token issued at
 * pairing time (`purpose: child_device_session`), loads the linked child, and
 * attaches it to `req.child`. Kept separate from `resolveAuthenticatedUser`,
 * which resolves against the `users` table and can't pass child JWTs.
 */
export const childAuthMiddleware = async (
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

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      throw Boom.unauthorized("Invalid or expired child device token");
    }

    if (decoded.purpose !== CHILD_DEVICE_SESSION_PURPOSE) {
      throw Boom.unauthorized("Invalid token purpose - child device token required");
    }

    const child = await Child.findByPk(decoded.childId || decoded.id);
    if (!child) {
      throw Boom.unauthorized("Child account not found or no longer active");
    }
    if (!child.isLinked) {
      throw Boom.unauthorized("Child device is not linked");
    }

    req.child = {
      id: child.id,
      childId: child.id,
      parentId: child.parentId,
      name: child.name,
    };

    next();
  } catch (error) {
    next(error);
  }
};

export default childAuthMiddleware;