import { HTTPMethod, CompiledRoute } from "../interfaces/validation";
import { isDev } from "../config/env";

export const API_PREFIX = "/api/v1";

export const METHODS: readonly HTTPMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

export const BODY_METHODS = new Set<HTTPMethod>(["POST", "PUT", "PATCH"]);

export const EMPTY_ROUTES: ReadonlyArray<CompiledRoute> = Object.freeze([]);

export const VALIDATION_DEBUG = isDev;
