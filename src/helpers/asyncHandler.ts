import { Request, Response, NextFunction, RequestHandler } from 'express';

export type AsyncRequestHandler = (
    req: Request,
    res: Response,
    next: NextFunction
) => Promise<any> | void;

/**
 * Async Handler Middleware Wrapper:
 * Wraps asynchronous route handlers to automatically catch any thrown errors or rejected promises
 * and pass them to Express's next(error) global error handler. On success it calls next() itself
 * (unless the handler already sent a response) so control reaches responseMiddleware — controllers
 * only set res.locals.data/message, they never call next() themselves.
 */
export const asyncHandler = (fn: AsyncRequestHandler): RequestHandler => {
    return (req: Request, res: Response, next: NextFunction): void => {
        Promise.resolve(fn(req, res, next))
            .then(() => {
                if (!res.headersSent) {
                    next();
                }
            })
            .catch(next);
    };
};

export default asyncHandler;
