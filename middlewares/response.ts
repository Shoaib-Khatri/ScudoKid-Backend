import { Request, Response, NextFunction } from 'express';
import { translateMessage } from '../src/i18n/messages';
import { Locale } from '../src/i18n';
import { IStandardResponseBody } from '../interfaces/response.interface';

/**
 * Standardized Response Middleware
 * Formats API responses from res.locals into a clean structure containing meta (status, message) and data.
 */
export const responseMiddleware = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    if (res.headersSent) {
        return next();
    }

    const data = res.locals.data;
    const rawMessage = res.locals.message;

    if (data === undefined && !rawMessage) {
        return next();
    }

    const status = res.statusCode >= 200 && res.statusCode < 300 ? res.statusCode : 200;
    const lang = (req as Request & { lang?: Locale }).lang;

    const responseBody: IStandardResponseBody = {
        meta: {
            status,
            message: translateMessage(rawMessage || 'success', lang),
        },
        ...(data !== undefined && { data }),
    };

    res.status(status).json(responseBody);
};

export default responseMiddleware;
