import { Request, Response, NextFunction } from "express";
import Boom from "@hapi/boom";

export const notFoundHandler = (req: Request, res: Response, next: NextFunction): void => {
  if (res.headersSent || res.writableEnded) {
    return;
  }
  next(Boom.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
};

export default notFoundHandler;
