import { Response } from "express";

/**
 * Populates res.locals for the response middleware to serialize, so
 * controllers don't repeat `res.locals.data = ...; res.locals.message = ...`.
 */
export const respond = <T extends { message?: string }>(
  res: Response,
  result: T,
  status = 200,
): void => {
  res.locals.data = result;
  res.locals.message = result.message;
  res.statusCode = status;
};

export default respond;
