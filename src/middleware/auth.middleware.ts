import { Request, Response, NextFunction } from "express";
import Boom from "@hapi/boom";
import { verifyAccessToken, resolveAuthenticatedUser, IAuthenticatedUser } from "../helpers/auth";
import { Child } from "../models/Child";
import { CHILD_DEVICE_SESSION_PURPOSE } from "../constant/pairing";

export type AuthRole = "parent" | "child" | "admin" | "any";
export interface IChildContext {
  id: string;
  childId: string;
  parentId: string;
  name: string;
}

const handleAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction,
  requiredRole?: AuthRole | AuthRole[],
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
    } catch (err: any) {
      if (Boom.isBoom(err)) throw err;
      throw Boom.unauthorized("Invalid or expired token");
    }

    const isChildSession =
      decoded.purpose === CHILD_DEVICE_SESSION_PURPOSE || decoded.role === "child";

    if (isChildSession) {
      const childId = decoded.childId || decoded.id;
      const child = await Child.findByPk(childId);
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

      req.user = {
        id: child.id,
        name: child.name,
        email: "",
        role: "child",
      };
    } else {
      const user = await resolveAuthenticatedUser(decoded.id);
      req.user = user;
    }

    if (requiredRole) {
      const roles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
      if (!roles.includes("any")) {
        const userRole = req.user?.role;
        const hasChildContext = Boolean(req.child);

        const isAuthorized = roles.some((role) => {
          if (role === "child") {
            return hasChildContext || userRole === "child";
          }
          if (role === "parent") {
            return userRole === "parent" || userRole === "admin";
          }
          if (role === "admin") {
            return userRole === "admin";
          }
          return userRole === role;
        });

        if (!isAuthorized) {
          throw Boom.forbidden(
            roles.includes("child")
              ? "Child device authentication required"
              : `Access denied. Requires one of: ${roles.join(", ")}`,
          );
        }
      }
    }

    next();
  } catch (error) {
    if (Boom.isBoom(error)) {
      next(error);
    } else {
      next(Boom.unauthorized("Invalid or expired token"));
    }
  }
};

export function authMiddleware(req: Request, res: Response, next: NextFunction): Promise<void>;
export function authMiddleware(
  role?: AuthRole | AuthRole[],
): (req: Request, res: Response, next: NextFunction) => Promise<void>;
export function authMiddleware(
  arg1?: Request | AuthRole | AuthRole[],
  arg2?: Response,
  arg3?: NextFunction,
): any {
  if (typeof arg3 === "function") {
    return handleAuth(arg1 as Request, arg2 as Response, arg3, undefined);
  }

  const role = arg1 as AuthRole | AuthRole[] | undefined;
  return (req: Request, res: Response, next: NextFunction) => handleAuth(req, res, next, role);
}

export default authMiddleware;
export { authorizeRoles, UserRoles } from "./role.middleware";
