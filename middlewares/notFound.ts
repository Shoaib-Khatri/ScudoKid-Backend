import { Request, Response, NextFunction } from 'express';
import Boom from '@hapi/boom';

/**
 * 404 Not Found Middleware
 * Catches any incoming requests that do not match any defined routes
 * and forwards a Boom 404 error to the global error handler.
 */
export const notFoundHandler = (
    req: Request,
    _res: Response,
    next: NextFunction
): void => {
    next(Boom.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
};

export default notFoundHandler;
