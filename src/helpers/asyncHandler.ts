import { Request, Response, NextFunction, RequestHandler } from "express";
import { globalErrorHandler } from "../middleware/errorHandler.middleware";

export type AsyncRequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<any> | void;

export const asyncHandler = (fn: AsyncRequestHandler): RequestHandler => {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next))
      .then(() => {
        if (!res.headersSent && !res.writableEnded) {
          next();
        }
      })
      .catch((err) => {
        if (!res.headersSent && !res.writableEnded) {
          globalErrorHandler(err, req, res, next);
        }
      });
  };
};

export default asyncHandler;
