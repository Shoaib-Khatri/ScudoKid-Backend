import { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import { StatusCodes } from 'http-status-codes';
import Boom from '@hapi/boom';
import {
    ValidationError as SequelizeValidationError,
    UniqueConstraintError,
    ForeignKeyConstraintError,
    ExclusionConstraintError,
    ConnectionError,
    ConnectionRefusedError,
    ConnectionTimedOutError,
    TimeoutError,
    DatabaseError,
} from 'sequelize';
import { IStackFrame, IErrorResponseBody, IValidationErrorItem } from '../interfaces/error.interface';

/**
 * Parses raw stack trace strings into structured stack frame objects
 */
export const parseStackTrace = (
    stackStr?: string
): { origin?: IStackFrame; frames: IStackFrame[] } => {
    if (!stackStr) return { frames: [] };

    const lines = stackStr.split('\n');
    const frames: IStackFrame[] = [];

    const stackRegex = /at\s+(?:(?<fn>[^\s()]+(?:\s+\[as\s+[^\s()]+\])?)\s+\()?(?:file:\/\/\/)?(?<path>.+?):(?<line>\d+):(?<col>\d+)\)?/;

    for (const line of lines) {
        const match = line.match(stackRegex);
        if (match && match.groups) {
            const filePath = match.groups.path.replace(/\\/g, '/');
            const fileName = filePath.split('/').pop() || filePath;
            const lineNumber = parseInt(match.groups.line, 10);
            const columnNumber = parseInt(match.groups.col, 10);
            const functionName = match.groups.fn || 'anonymous';

            frames.push({
                functionName,
                fileName,
                filePath,
                lineNumber,
                columnNumber,
            });
        }
    }

    const origin =
        frames.find(
            (f) => !f.filePath.includes('node_modules') && !f.filePath.includes('internal/')
        ) || frames[0];

    return { origin, frames };
};

/**
 * Detects Sequelize ORM errors so they can be mapped to readable status codes
 * instead of leaking SQL/values into the stack payload.
 */
export const isSequelizeError = (err: any): boolean => {
    return (
        err instanceof SequelizeValidationError ||
        err instanceof UniqueConstraintError ||
        err instanceof ForeignKeyConstraintError ||
        err instanceof ExclusionConstraintError ||
        err instanceof ConnectionError ||
        err instanceof ConnectionRefusedError ||
        err instanceof ConnectionTimedOutError ||
        err instanceof TimeoutError ||
        err instanceof DatabaseError ||
        Boolean(err?.name && err.name.includes('Sequelize'))
    );
};

export interface IMappedSequelizeError {
    statusCode: number;
    message: string;
    errors?: IValidationErrorItem[];
}

/**
 * Maps a Sequelize error to { status, message, errors[] } with clean, user-safe output.
 */
export const mapSequelizeError = (err: any): IMappedSequelizeError => {
    if (
        err instanceof UniqueConstraintError ||
        err instanceof ForeignKeyConstraintError ||
        err instanceof ExclusionConstraintError
    ) {
        const items: any[] = (err as any).errors || [];
        return {
            statusCode: StatusCodes.CONFLICT,
            message: items[0]?.message || 'Duplicate or conflicting record',
            errors: items.map((e: any) => ({
                message: e.message,
                path: e.path,
                type: e.type,
                value: e.value,
            })),
        };
    }

    if (err instanceof SequelizeValidationError) {
        return {
            statusCode: StatusCodes.BAD_REQUEST,
            message: err.errors?.[0]?.message || 'Validation error',
            errors: err.errors?.map((e: any) => ({
                message: e.message,
                path: e.path,
                type: e.type,
                value: e.value,
            })),
        };
    }

    if (
        err instanceof ConnectionError ||
        err instanceof ConnectionRefusedError ||
        err instanceof ConnectionTimedOutError ||
        err instanceof TimeoutError
    ) {
        return {
            statusCode: StatusCodes.SERVICE_UNAVAILABLE,
            message: 'Database connection failed',
        };
    }

    if (err instanceof DatabaseError) {
        return {
            statusCode: StatusCodes.BAD_REQUEST,
            message: err.message,
        };
    }

    return {
        statusCode: err.statusCode || err.status || StatusCodes.INTERNAL_SERVER_ERROR,
        message: err.message || 'Internal Server Error',
    };
};

/**
 * Global Error Handler featuring Boom + Sequelize HTTP error support and line-level stack origin parsing
 */
export const globalErrorHandler: ErrorRequestHandler = (
    err: any,
    req: Request,
    res: Response,
    _next: NextFunction
): void => {
    let statusCode = StatusCodes.INTERNAL_SERVER_ERROR;
    let message = 'Internal Server Error';
    let fieldErrors: IValidationErrorItem[] | undefined;

    if (Boom.isBoom(err)) {
        statusCode = err.output.statusCode;
        message = err.output.payload.message || err.message;
    } else if (isSequelizeError(err)) {
        const mapped = mapSequelizeError(err);
        statusCode = mapped.statusCode;
        message = mapped.message;
        fieldErrors = mapped.errors;
    } else {
        statusCode = err.statusCode || err.status || StatusCodes.INTERNAL_SERVER_ERROR;
        message = err.message || 'Internal Server Error';
    }

    if (process.env.NODE_ENV !== 'production') {
        console.error('❌', err);
    }

    const stackInfo = parseStackTrace(err.stack);

    const errorResponseBody: IErrorResponseBody = {
        meta: {
            status: statusCode,
            message,
        },
        error: {
            name: err.name || (Boom.isBoom(err) ? 'BoomError' : 'Error'),
            ...(fieldErrors && { errors: fieldErrors }),
            ...(process.env.NODE_ENV !== 'production' && statusCode >= 500 && {
                origin: stackInfo.origin
                    ? {
                        function: stackInfo.origin.functionName,
                        file: stackInfo.origin.fileName,
                        line: stackInfo.origin.lineNumber,
                        column: stackInfo.origin.columnNumber,
                        fullPath: stackInfo.origin.filePath,
                    }
                    : null,
            }),
        },
    };

    res.status(statusCode).json(errorResponseBody);
};

export default globalErrorHandler;
