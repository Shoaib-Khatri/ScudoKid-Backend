import { randomUUID } from "node:crypto";
import pino, { Logger } from "pino";
import pinoHttp, { HttpLogger } from "pino-http";

const isDev = process.env.NODE_ENV !== "production";

export const logger: Logger = pino({
  level: process.env.LOG_LEVEL || (isDev ? "debug" : "info"),
  transport: isDev
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:yyyy-mm-dd HH:MM:ss",
          ignore: "pid,hostname,req.headers,res.headers",
        },
      }
    : undefined,
});

// Pino HTTP Request Logging Middleware
export const httpLogger: HttpLogger = pinoHttp({
  logger,
  serializers: {
    req: (req) => ({
      id: req.id,
      method: req.method,
      url: req.url,
      query: req.query,
      params: req.params,
      remoteAddress: req.remoteAddress,
    }),
    res: (res) => ({
      statusCode: res.statusCode,
    }),
  },
  genReqId: (req, res) => {
    const existing =
      req.headers["x-request-id"] || req.headers["x-correlation-id"];
    const id =
      (typeof existing === "string"
        ? existing
        : Array.isArray(existing)
          ? existing[0]
          : undefined) || randomUUID();
    res.setHeader("x-request-id", id);
    return id;
  },
  customLogLevel: (_req, res, err) => {
    if (res.statusCode >= 500 || err) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
  customSuccessMessage: (req, res, responseTime) =>
    `${req.method} ${req.url} ${res.statusCode} (${responseTime}ms)`,
  customErrorMessage: (req, res, err) =>
    `${req.method} ${req.url} failed with ${res.statusCode}: ${err.message}`,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.body.password",
      "req.body.confirmPassword",
      "req.body.currentPassword",
      "req.body.newPassword",
      "req.body.otp",
    ],
    censor: "[REDACTED]",
  },
});

export default logger;
