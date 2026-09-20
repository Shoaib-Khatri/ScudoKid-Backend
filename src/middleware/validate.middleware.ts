import { Request, Response, NextFunction } from "express";
import Boom from "@hapi/boom";
import { match } from "path-to-regexp";
import Joi from "joi";
import { routeValidators } from "../schema";
import {
  HTTPMethod,
  CompiledRoute,
  ValidationIndex,
} from "../interfaces/validation";
import {
  API_PREFIX,
  METHODS,
  BODY_METHODS,
  EMPTY_ROUTES,
  VALIDATION_DEBUG,
} from "../constant/validation";
import { upload } from "./upload.middleware";

const debugLog = (...args: unknown[]) => {
  if (VALIDATION_DEBUG) {
    console.log("[Validation]", ...args);
  }
};

const isDynamicPath = (path: string): boolean =>
  path.includes(":") || path.includes("*") || path.includes("(");

const normalizePath = (path: string): string => {
  let normalized = (path || "").split("?")[0];
  if (normalized.startsWith(API_PREFIX)) {
    normalized = normalized.slice(API_PREFIX.length);
  }
  if (!normalized.startsWith("/")) {
    normalized = `/${normalized}`;
  }
  if (normalized.length > 1 && normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
};

const getFirstSegment = (path: string): string | null => {
  const start = path.startsWith("/") ? 1 : 0;
  const nextSlash = path.indexOf("/", start);
  if (nextSlash === -1) {
    return path.slice(start) || null;
  }
  const segment = path.slice(start, nextSlash);
  return segment || null;
};

const createMethodRecord = <T>(factory: () => T): Record<HTTPMethod, T> =>
  METHODS.reduce(
    (acc, method) => {
      acc[method] = factory();
      return acc;
    },
    {} as Record<HTTPMethod, T>,
  );

const withGetDefaults = (schema: Joi.Schema): Joi.Schema =>
  (schema as Joi.ObjectSchema).keys({
    offset: Joi.number().integer().min(0).default(0),
    limit: Joi.number().integer().min(1).default(10),
  });

const prepareSchema = (method: HTTPMethod, schema: Joi.Schema): Joi.Schema =>
  method === "GET" ? withGetDefaults(schema) : schema;

const extractRuntimeRoutes = (): Set<string> => {
  const runtimePaths = new Set<string>();
  try {
    // Lazy-require to avoid import graph side effects when debug is off.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const runtime = require("../routes") as { default?: any; routes?: any[] };
    const router = runtime.default ?? runtime;
    const stack = router?.stack ?? [];

    for (const layer of stack) {
      const routePath = layer?.route?.path;
      if (typeof routePath === "string") {
        runtimePaths.add(normalizePath(routePath));
      }
    }
  } catch (error) {
    debugLog(
      "Unable to collect runtime route paths for integrity checks.",
      error,
    );
  }
  return runtimePaths;
};

const buildValidationIndex = (
  validators: Record<string, Record<string, Joi.Schema>>,
): ValidationIndex => {
  const staticByMethod = createMethodRecord<Record<string, Joi.Schema>>(
    () => ({}),
  );
  const dynamicByMethodAndSegment = createMethodRecord<
    Record<string, CompiledRoute[]>
  >(() => ({}));
  const dynamicCatchAllByMethod = createMethodRecord<CompiledRoute[]>(() => []);
  const byMethod = createMethodRecord<number>(() => 0);
  const validatorPaths = new Set<string>();

  let staticMethodValidators = 0;
  let dynamicMethodValidators = 0;

  for (const [rawPath, methodSchemas] of Object.entries(validators)) {
    const normalizedPath = normalizePath(rawPath);
    validatorPaths.add(normalizedPath);
    const dynamicPath = isDynamicPath(normalizedPath);

    for (const [rawMethod, schema] of Object.entries(methodSchemas)) {
      const method = rawMethod.toUpperCase() as HTTPMethod;
      if (!METHODS.includes(method) || !schema) continue;

      byMethod[method] += 1;
      const preparedSchema = prepareSchema(method, schema);

      if (!dynamicPath) {
        staticByMethod[method][normalizedPath] = preparedSchema;
        staticMethodValidators += 1;
        continue;
      }

      const compiledRoute: CompiledRoute = {
        path: normalizedPath,
        schema: preparedSchema,
        matcher: match(normalizedPath, { decode: decodeURIComponent }),
      };
      const firstSegment = getFirstSegment(normalizedPath);
      if (
        firstSegment &&
        !firstSegment.startsWith(":") &&
        !firstSegment.includes("*")
      ) {
        const bucket = dynamicByMethodAndSegment[method][firstSegment] ?? [];
        bucket.push(compiledRoute);
        dynamicByMethodAndSegment[method][firstSegment] = bucket;
      } else {
        dynamicCatchAllByMethod[method].push(compiledRoute);
      }
      dynamicMethodValidators += 1;
    }
  }

  const frozenStaticByMethod = METHODS.reduce(
    (acc, method) => {
      acc[method] = Object.freeze({ ...staticByMethod[method] });
      return acc;
    },
    {} as Record<HTTPMethod, Record<string, Joi.Schema>>,
  );

  const frozenDynamicByMethodAndSegment = METHODS.reduce(
    (acc, method) => {
      const segmentMap = dynamicByMethodAndSegment[method];
      const frozenSegmentMap = Object.keys(segmentMap).reduce(
        (segmentAcc, segment) => {
          segmentAcc[segment] = Object.freeze([...segmentMap[segment]]);
          return segmentAcc;
        },
        {} as Record<string, ReadonlyArray<CompiledRoute>>,
      );
      acc[method] = Object.freeze(frozenSegmentMap);
      return acc;
    },
    {} as Record<HTTPMethod, Record<string, ReadonlyArray<CompiledRoute>>>,
  );

  const frozenDynamicCatchAllByMethod = METHODS.reduce(
    (acc, method) => {
      acc[method] = Object.freeze([...dynamicCatchAllByMethod[method]]);
      return acc;
    },
    {} as Record<HTTPMethod, ReadonlyArray<CompiledRoute>>,
  );

  return Object.freeze({
    staticByMethod: Object.freeze(frozenStaticByMethod),
    dynamicByMethodAndSegment: Object.freeze(frozenDynamicByMethodAndSegment),
    dynamicCatchAllByMethod: Object.freeze(frozenDynamicCatchAllByMethod),
    validatorPaths: Object.freeze(validatorPaths),
    stats: Object.freeze({
      totalPaths: Object.keys(validators).length,
      totalMethodValidators: staticMethodValidators + dynamicMethodValidators,
      staticMethodValidators,
      dynamicMethodValidators,
      byMethod: Object.freeze(byMethod),
    }),
  });
};

const findDynamicMatch = (
  routes: ReadonlyArray<CompiledRoute>,
  path: string,
): { schema: Joi.Schema; params: any } | null => {
  for (const route of routes) {
    const matched = route.matcher(path);
    if (matched) {
      return { schema: route.schema, params: matched.params };
    }
  }
  return null;
};

const validationIndex = buildValidationIndex(routeValidators);

if (VALIDATION_DEBUG) {
  debugLog(
    "Index built.",
    `paths=${validationIndex.stats.totalPaths}`,
    `validators=${validationIndex.stats.totalMethodValidators}`,
    `static=${validationIndex.stats.staticMethodValidators}`,
    `dynamic=${validationIndex.stats.dynamicMethodValidators}`,
  );
  debugLog("Validators by method:", validationIndex.stats.byMethod);

  const runtimeRoutes = extractRuntimeRoutes();
  if (runtimeRoutes.size > 0) {
    const missingValidators = [...runtimeRoutes].filter(
      (route) => !validationIndex.validatorPaths.has(route),
    );
    if (missingValidators.length > 0) {
      debugLog(
        "Routes without validators:",
        missingValidators.sort().join(", "),
      );
    } else {
      debugLog("All discovered runtime routes have validator path entries.");
    }
  }
}

export const globalValidationMiddleware = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const method = req.method.toUpperCase() as HTTPMethod;
  const rawUrl = req.originalUrl || (req.baseUrl || "") + req.path || req.path;
  const pathToCheck = normalizePath(rawUrl);
  let matchedSchema: Joi.Schema | null = null;
  let pathParams: any = {};

  if (METHODS.includes(method)) {
    matchedSchema = validationIndex.staticByMethod[method][pathToCheck] ?? null;
    if (!matchedSchema) {
      const firstSegment = getFirstSegment(pathToCheck);
      if (firstSegment) {
        const candidateRoutes =
          validationIndex.dynamicByMethodAndSegment[method][firstSegment] ??
          EMPTY_ROUTES;
        const result = findDynamicMatch(candidateRoutes, pathToCheck);
        if (result) {
          matchedSchema = result.schema;
          pathParams = result.params;
        }
      }
      if (!matchedSchema) {
        const result = findDynamicMatch(
          validationIndex.dynamicCatchAllByMethod[method],
          pathToCheck,
        );
        if (result) {
          matchedSchema = result.schema;
          pathParams = result.params;
        }
      }
    }
  }

  if (!matchedSchema) return next(); // No schema -> skip validation

  const runValidation = () => {
    // If a file was uploaded under 'image', attach its URL to req.body.image
    if (req.file) {
      req.body.image = `/uploads/${req.file.filename}`;
    }

    // Determine what to validate: body for POST/PUT/PATCH, query for GET/DELETE
    // Include extracted path parameters in the validation target
    const target = {
      ...(BODY_METHODS.has(method) ? req.body : req.query),
      ...pathParams,
    };
    const { error, value } = matchedSchema!.validate(target || {}, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const message = error.details
        .map((d) => d.message.replace(/['"]/g, ""))
        .join(", ");
      return next(Boom.badRequest(message));
    }

    // Replace validated value
    if (BODY_METHODS.has(method)) {
      req.body = value;
    } else {
      // req.query is a getter in Express 5, so we must use defineProperty to override it
      Object.defineProperty(req, "query", {
        value,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }

    next();
  };

  // If request is multipart/form-data, parse fields and file with Multer first
  if (req.is("multipart/form-data")) {
    upload.single("image")(req, _res, (err: any) => {
      if (err) {
        return next(Boom.badRequest(err.message || "File upload error"));
      }
      runValidation();
    });
  } else {
    runValidation();
  }
};

export const validateRoute = globalValidationMiddleware;
export default globalValidationMiddleware;
