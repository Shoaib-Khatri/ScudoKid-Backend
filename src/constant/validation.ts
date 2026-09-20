import { HTTPMethod, CompiledRoute } from "../interfaces/validation";

export const API_PREFIX = "/api/v1";

export const METHODS: readonly HTTPMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
] as const;

export const BODY_METHODS = new Set<HTTPMethod>(["POST", "PUT", "PATCH"]);

export const EMPTY_ROUTES: ReadonlyArray<CompiledRoute> = Object.freeze([]);

export const VALIDATION_DEBUG = process.env.NODE_ENV !== "production";
