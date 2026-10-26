import { Request, Response, NextFunction } from "express";
import { IStandardResponseBody } from "../interfaces/response.interface";

export const responseMiddleware = (_req: Request, res: Response, next: NextFunction): void => {
  if (res.headersSent || res.writableEnded) {
    return;
  }

  const data = res.locals.data;
  const rawMessage = res.locals.message;

  if (data === undefined && !rawMessage) {
    return next();
  }

  const status = res.statusCode >= 200 && res.statusCode < 300 ? res.statusCode : 200;

  const responseBody: IStandardResponseBody = {
    meta: {
      status,
      message: rawMessage || "success",
    },
    ...(data !== undefined && { data }),
  };

  res.status(status).json(responseBody);
};

export default responseMiddleware;
