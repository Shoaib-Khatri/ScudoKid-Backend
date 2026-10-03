import { Request, Response, NextFunction } from "express";
import crypto from "node:crypto";
import Boom from "@hapi/boom";
import { CSRF_OPEN_TOKEN } from "../config/env";

export const verifyCsrfOpenToken = (token?: string | null): boolean => {
  if (!token || typeof token !== "string") {
    return false;
  }

  const expectedToken = CSRF_OPEN_TOKEN;
  if (!expectedToken) {
    return false;
  }

  const tokenBuffer = Buffer.from(token.trim());
  const expectedBuffer = Buffer.from(expectedToken.trim());

  if (tokenBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(tokenBuffer, expectedBuffer);
};

export const csrfOpenToken = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.method === "OPTIONS") {
    return next();
  }

  const rawHeader = req.headers["x-csrf-token"] ?? req.headers["csrf-token"];
  const token = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

  if (!token || !verifyCsrfOpenToken(token)) {
    return next(Boom.forbidden("Invalid or missing CSRF token"));
  }

  next();
};

export default csrfOpenToken;
