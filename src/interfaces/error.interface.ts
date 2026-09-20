import { IResponseMeta } from "./response.interface";

/**
 * Interface representing a single parsed stack frame line
 */
export interface IStackFrame {
  functionName: string;
  fileName: string;
  filePath: string;
  lineNumber: number;
  columnNumber: number;
}

/**
 * Interface representing the exact origin of an error in source code
 */
export interface IErrorOrigin {
  function: string;
  file: string;
  line: number;
  column: number;
  fullPath: string;
}

/**
 * Detailed error payload interface
 */
export interface IErrorDetails {
  name: string;
  origin?: IErrorOrigin | null;
  errors?: IValidationErrorItem[];
}

/**
 * Single validation/constraint error item (Sequelize ValidationErrorItem compatible)
 */
export interface IValidationErrorItem {
  message?: string;
  path?: string;
  type?: string;
  value?: unknown;
}

/**
 * Standardized Error Response Body Interface
 */
export interface IErrorResponseBody {
  meta: IResponseMeta;
  error: IErrorDetails;
}

/**
 * Mapped Sequelize error shape (see middleware/errorHandler.middleware.ts)
 */
export interface IMappedSequelizeError {
  statusCode: number;
  message: string;
  errors?: IValidationErrorItem[];
}
