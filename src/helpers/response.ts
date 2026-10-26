import { Response } from "express";
import { IStandardResponseBody } from "../interfaces/response.interface";

/**
 * Standardized API success responder. Serializes and sends the response
 * immediately so that the client receives the payload without delay.
 */
export const respond = <T extends { message?: string }>(
  res: Response,
  result: T,
  status = 200,
): Response => {
  res.locals.data = result;
  res.locals.message = result.message;

  const responseBody: IStandardResponseBody = {
    meta: {
      status,
      message: result.message || "success",
    },
    data: result,
  };

  return res.status(status).json(responseBody);
};

export default respond;
