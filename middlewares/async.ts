import { Request, Response, NextFunction, RequestHandler } from 'express';

export type AsyncRequestHandler = (
    req: Request,
    res: Response,
    next: NextFunction
) => Promise<any> | void;

/**
 * Async Handler Middleware Wrapper:
 * Wraps asynchronous route handlers to automatically catch any thrown errors or rejected promises
 * and pass them to Express's next(error) global error handler.
 */
export const asyncHandler = (fn: AsyncRequestHandler): RequestHandler => {
    return (req: Request, res: Response, next: NextFunction): void => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
};

export default asyncHandler;
