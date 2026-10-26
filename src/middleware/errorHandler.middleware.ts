import { Request, Response, NextFunction, ErrorRequestHandler } from "express";
import { StatusCodes } from "http-status-codes";
import Boom from "@hapi/boom";
import { logger } from "../config/logger";
import { isDev } from "../config/env";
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
} from "sequelize";
import {
  IStackFrame,
  IErrorResponseBody,
  IValidationErrorItem,
  IMappedSequelizeError,
} from "../interfaces/error.interface";

/**
 * Parses raw stack trace strings into structured stack frame objects
 */
export const parseStackTrace = (
  stackStr?: string,
): { origin?: IStackFrame; frames: IStackFrame[] } => {
  if (!stackStr) return { frames: [] };

  const lines = stackStr.split("\n");
  const frames: IStackFrame[] = [];

  const stackRegex =
    /at\s+(?:(?<fn>[^\s()]+(?:\s+\[as\s+[^\s()]+\])?)\s+\()?(?:file:\/\/\/)?(?<path>.+?):(?<line>\d+):(?<col>\d+)\)?/;

  for (const line of lines) {
    const match = line.match(stackRegex);
    if (match && match.groups) {
      const filePath = match.groups.path.replace(/\\/g, "/");
      const fileName = filePath.split("/").pop() || filePath;
      const lineNumber = parseInt(match.groups.line, 10);
      const columnNumber = parseInt(match.groups.col, 10);
      const functionName = match.groups.fn || "anonymous";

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
    frames.find((f) => !f.filePath.includes("node_modules") && !f.filePath.includes("internal/")) ||
    frames[0];

  return { origin, frames };
};

const SEQUELIZE_ERROR_CLASSES = [
  SequelizeValidationError,
  UniqueConstraintError,
  ForeignKeyConstraintError,
  ExclusionConstraintError,
  ConnectionError,
  ConnectionRefusedError,
  ConnectionTimedOutError,
  TimeoutError,
  DatabaseError,
];

/**
 * Detects Sequelize ORM errors so they can be mapped to readable status codes
 * instead of leaking SQL/values into the stack payload.
 */
export const isSequelizeError = (err: any): boolean => {
  return (
    SEQUELIZE_ERROR_CLASSES.some((ErrorClass) => err instanceof ErrorClass) ||
    Boolean(err?.name && err.name.includes("Sequelize"))
  );
};

const mapConstraintItems = (items: any[] = []): IValidationErrorItem[] =>
  items.map((e) => ({
    message: e.message,
    path: e.path,
    type: e.type,
    value: e.value,
  }));

const DEFAULT_ERROR = {
  statusCode: StatusCodes.INTERNAL_SERVER_ERROR,
  message: "Internal Server Error",
};

/**
 * Maps a Sequelize error to { status, message, errors[] } with clean, user-safe output.
 */
export const mapSequelizeError = (err: any): IMappedSequelizeError => {
  if (
    err instanceof UniqueConstraintError ||
    err instanceof ForeignKeyConstraintError ||
    err instanceof ExclusionConstraintError
  ) {
    const items = mapConstraintItems((err as any).errors);
    return {
      statusCode: StatusCodes.CONFLICT,
      message: items[0]?.message || "Duplicate or conflicting record",
      errors: items,
    };
  }

  if (err instanceof SequelizeValidationError) {
    const items = mapConstraintItems(err.errors);
    return {
      statusCode: StatusCodes.BAD_REQUEST,
      message: items[0]?.message || "Validation error",
      errors: items,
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
      message: "Database connection failed",
    };
  }

  if (err instanceof DatabaseError) {
    return {
      statusCode: StatusCodes.BAD_REQUEST,
      message: err.message,
    };
  }

  return {
    statusCode: err.statusCode || err.status || DEFAULT_ERROR.statusCode,
    message: err.message || DEFAULT_ERROR.message,
  };
};

/**
 * Assembles the standardized error response body, attaching the dev-only
 * stack origin for unexpected (5xx) errors.
 */
const buildErrorResponse = (
  statusCode: number,
  message: string,
  errorName: string,
  fieldErrors: IValidationErrorItem[] | undefined,
  origin: IStackFrame | undefined,
): IErrorResponseBody => {
  const includeOrigin = isDev && statusCode >= 500;

  return {
    meta: {
      status: statusCode,
      message,
    },
    error: {
      name: errorName,
      ...(fieldErrors && { errors: fieldErrors }),
      ...(includeOrigin && {
        origin: origin
          ? {
              function: origin.functionName,
              file: origin.fileName,
              line: origin.lineNumber,
              column: origin.columnNumber,
              fullPath: origin.filePath,
            }
          : null,
      }),
    },
  };
};

/**
 * Global Error Handler featuring Boom + Sequelize HTTP error support and line-level stack origin parsing
 */
export const globalErrorHandler: ErrorRequestHandler = (
  err: any,
  req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  if (res.headersSent || res.writableEnded) {
    const stackInfo = parseStackTrace(err?.stack);
    const log = req.log || logger;
    log.error(
      { err, origin: stackInfo.origin },
      `[ErrorHandler] Connection already closed: ${err?.message || "Error"}`,
    );
    return;
  }

  let statusCode = DEFAULT_ERROR.statusCode;
  let message = DEFAULT_ERROR.message;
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
    statusCode = err.statusCode || err.status || DEFAULT_ERROR.statusCode;
    message = err.message || DEFAULT_ERROR.message;
  }

  const stackInfo = parseStackTrace(err?.stack);
  const log = req.log || logger;
  log.error({ err, origin: stackInfo.origin }, `[ErrorHandler] ${message}`);

  const errorName = err?.name || (Boom.isBoom(err) ? "BoomError" : "Error");
  const responseBody = buildErrorResponse(
    statusCode,
    message,
    errorName,
    fieldErrors,
    stackInfo.origin,
  );

  res.status(statusCode).json(responseBody);
};

export default globalErrorHandler;
