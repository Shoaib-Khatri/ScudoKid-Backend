import { Request, Response, NextFunction } from "express";
/// <reference path="../types/express.d.ts" />
import Boom from "@hapi/boom";
import { UserRoles } from "../constant/role";

import { RoleType } from "../interfaces/user.interface";
import { authMiddleware } from "./auth.middleware";

export { UserRoles };

export type RoleInput = UserRoles | RoleType | string;

export const authorizeRoles = (...rolesInput: Array<RoleInput | RoleInput[]>) => {
  const allowedRoles = rolesInput.flat().map((role) => String(role).toLowerCase().trim());

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user && !req.child) {
        await new Promise<void>((resolve, reject) => {
          authMiddleware(req, res, (err?: any) => {
            if (err) return reject(err);
            resolve();
          });
        });
      }

      const userRole = (req.user?.role || "").toLowerCase().trim();
      const hasChildContext = Boolean(req.child) || userRole === "child";

      const isAuthorized = allowedRoles.some((role) => {
        if (role === UserRoles.CHILD || role === "child") {
          return hasChildContext;
        }
        if (role === UserRoles.PARENT || role === "parent") {
          return userRole === "parent" || userRole === "admin";
        }
        if (role === UserRoles.ADMIN || role === "admin") {
          return userRole === "admin";
        }
        return userRole === role;
      });

      if (!isAuthorized) {
        throw Boom.forbidden(
          hasChildContext
            ? "Access denied. Parent privileges required."
            : `Access denied. Requires one of: ${allowedRoles.join(", ")}`,
        );
      }

      next();
    } catch (error) {
      if (Boom.isBoom(error)) {
        next(error);
      } else {
        next(Boom.forbidden("Access denied: insufficient permissions"));
      }
    }
  };
};

export default authorizeRoles;
