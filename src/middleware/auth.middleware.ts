import { Request, Response, NextFunction } from "express";
import Boom from "@hapi/boom";
import { User } from "../models/User";
import { Role } from "../models/Role";
import { verifyAccessToken, ITokenPayload } from "../helpers/auth";

export interface IAuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

/**
 * Re-resolves the user from the database given their decoded user ID and token issued-at time.
 * Catches deactivated accounts or missing users immediately.
 */
export const resolveAuthenticatedUser = async (
  userId: string,
  _iat?: number,
): Promise<IAuthenticatedUser> => {
  if (!userId) {
    throw Boom.unauthorized("Invalid user identifier in token");
  }

  const user = await User.findByPk(userId, {
    include: [{ model: Role, as: "role" }],
  });
  if (!user) {
    throw Boom.unauthorized("Account not found or no longer active");
  }

  return {
    id: user.id,
    name: user.name || "",
    email: user.email,
    role: user.role?.name || "parent",
  };
};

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
    let decoded: ITokenPayload;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      throw Boom.unauthorized("Invalid or expired token");
    }

    const user = await resolveAuthenticatedUser(decoded.id, decoded.iat);
    (req as unknown as { user: IAuthenticatedUser }).user = user;
    next();
  } catch (error) {
    next(error);
  }
};

export default {
  resolveAuthenticatedUser,
  authMiddleware,
};
