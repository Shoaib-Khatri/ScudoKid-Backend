import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import Boom from "@hapi/boom";
import { User, Role } from "../models";
import { IAuthResponse } from "../interfaces/auth.interface";
import { JWT_SECRET, JWT_EXPIRES_IN } from "../config/env";
import { roleNameOf } from "../constant/role";

export interface ITokenPayload extends JwtPayload {
  id: string;
  email?: string;
  role?: string;
  purpose?: string;
}

/**
 * Sign a new access token for a user.
 */
export const signAccessToken = (
  payload: {
    id: string;
    email?: string;
    role?: string;
    purpose?: string;
    [key: string]: any;
  },
  expiresIn: string | number = JWT_EXPIRES_IN,
): string => {
  const options: SignOptions = {
    expiresIn: expiresIn as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, JWT_SECRET, options);
};

/**
 * Verify and decode an access token. Throws an error if invalid or expired.
 */
export const verifyAccessToken = (token: string): ITokenPayload => {
  return jwt.verify(token, JWT_SECRET) as ITokenPayload;
};

export interface IAuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

/**
 * Re-resolves the user from the database given their decoded user ID.
 * Catches deactivated accounts or missing users immediately.
 */
export const resolveAuthenticatedUser = async (userId: string): Promise<IAuthenticatedUser> => {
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
    role: roleNameOf(user),
  };
};

/**
 * Verifies a raw bearer/socket token and re-resolves its user from the database.
 * Shared by both the HTTP auth middleware and the socket handshake — each of
 * those keeps its own error mapping on top of this.
 */
export const authenticateToken = async (
  rawToken: string,
): Promise<{ user: IAuthenticatedUser; decoded: ITokenPayload }> => {
  const decoded = verifyAccessToken(rawToken);
  const user = await resolveAuthenticatedUser(decoded.id);
  return { user, decoded };
};

/**
 * Strips sensitive fields (like password) and returns the public user object.
 */
export const toSafeUser = (user: User): IAuthResponse["user"] => {
  const { password: _, ...safeUser } = user.toJSON();
  return safeUser as IAuthResponse["user"];
};

/**
 * Standardizes JWT access token generation across auth flows.
 */
export const createAuthToken = (user: User, purpose?: string): string => {
  return signAccessToken({
    id: user.id,
    email: user.email,
    role: roleNameOf(user),
    ...(purpose ? { purpose } : {}),
  });
};
