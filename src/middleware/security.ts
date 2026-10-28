import express, { Application } from "express";
import helmet, { HelmetOptions } from "helmet";
import cors, { CorsOptions } from "cors";
import Boom from "@hapi/boom";
import { BODY_PARSER_LIMIT } from "../config/env";

const CORS_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const CORS_ALLOWED_HEADERS = [
  "Content-Type",
  "Authorization",
  "X-Requested-With",
  "X-CSRF-Token",
  "x-csrf-token",
];

const parseAllowedOrigins = (raw: string): string[] => {
  const trimmed = raw.trim();
  return trimmed ? trimmed.split(",").map((origin) => origin.trim()) : ["*"];
};

const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS ?? "*");

const isOriginAllowed = (origin?: string): boolean => {
  if (!origin) return true;
  // Browser sends literal string "null" for file:// local file requests
  if (origin === "null") return true;
  // In development, permit localhost and 127.0.0.1 on any port
  if (process.env.NODE_ENV !== "production") {
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return true;
    }
  }
  return allowedOrigins.includes("*") || allowedOrigins.includes(origin);
};

const helmetOptions: HelmetOptions = {
  contentSecurityPolicy: process.env.NODE_ENV === "production",
  crossOriginEmbedderPolicy: false,
};

const corsOptionsDelegate: cors.CorsOptionsDelegate<express.Request> = (req, callback) => {
  const origin = req.header("Origin");
  if (isOriginAllowed(origin)) {
    callback(null, {
      origin: true,
      methods: CORS_METHODS,
      allowedHeaders: CORS_ALLOWED_HEADERS,
      credentials: origin !== "null",
    });
  } else {
    callback(Boom.forbidden(`CORS Error: Origin ${origin} not allowed`));
  }
};

export const applySecurityMiddlewares = (app: Application): void => {
  app.use(helmet(helmetOptions));
  app.use(cors(corsOptionsDelegate));
  app.use(express.json({ limit: BODY_PARSER_LIMIT }));
  app.use(express.urlencoded({ extended: true, limit: BODY_PARSER_LIMIT }));
};

export default applySecurityMiddlewares;
