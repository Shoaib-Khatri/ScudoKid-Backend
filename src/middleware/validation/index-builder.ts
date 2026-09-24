import { match } from "path-to-regexp";
import Joi from "joi";
import { routeValidators } from "../../schema";
import { HTTPMethod, CompiledRoute, ValidationIndex } from "../../interfaces/validation";
import { API_PREFIX, METHODS, EMPTY_ROUTES, VALIDATION_DEBUG } from "../../constant/validation";

const debugLog = (...args: unknown[]) => {
  if (VALIDATION_DEBUG) {
    console.log("[Validation]", ...args);
  }
};

const isDynamicPath = (path: string): boolean =>
  path.includes(":") || path.includes("*") || path.includes("(");

export const normalizePath = (path: string): string => {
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

const withPaginationDefaults = (schema: Joi.Schema): Joi.Schema =>
  (schema as Joi.ObjectSchema).keys({
    offset: Joi.number().integer().min(0).default(0),
    limit: Joi.number().integer().min(1).default(10),
  });

const prepareSchema = (method: HTTPMethod, schema: Joi.Schema): Joi.Schema =>
  method === "GET" ? withPaginationDefaults(schema) : schema;

const extractRuntimeRoutes = (): Set<string> => {
  const runtimePaths = new Set<string>();
  try {
    // Lazy-require to avoid import graph side effects when debug is off.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const runtime = require("../../routes") as { default?: any; routes?: any[] };
    const router = runtime.default ?? runtime;
    const stack = router?.stack ?? [];

    for (const layer of stack) {
      const routePath = layer?.route?.path;
      if (typeof routePath === "string") {
        runtimePaths.add(normalizePath(routePath));
      }
    }
  } catch (error) {
    debugLog("Unable to collect runtime route paths for integrity checks.", error);
  }
  return runtimePaths;
};

const buildValidationIndex = (
  validators: Record<string, Record<string, Joi.Schema>>,
): ValidationIndex => {
  const staticByMethod = createMethodRecord<Record<string, Joi.Schema>>(() => ({}));
  const dynamicByMethodAndSegment = createMethodRecord<Record<string, CompiledRoute[]>>(() => ({}));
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
      if (firstSegment && !firstSegment.startsWith(":") && !firstSegment.includes("*")) {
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
      debugLog("Routes without validators:", missingValidators.sort().join(", "));
    } else {
      debugLog("All discovered runtime routes have validator path entries.");
    }
  }
}

/**
 * Resolves the Joi schema (and any dynamic path params) that applies to a
 * given method + normalized path, checking static routes first, then
 * segment-bucketed dynamic routes, then the dynamic catch-all.
 */
export const matchSchema = (
  method: HTTPMethod,
  pathToCheck: string,
): { schema: Joi.Schema; params: any } | null => {
  if (!METHODS.includes(method)) return null;

  const staticSchema = validationIndex.staticByMethod[method][pathToCheck];
  if (staticSchema) {
    return { schema: staticSchema, params: {} };
  }

  const firstSegment = getFirstSegment(pathToCheck);
  if (firstSegment) {
    const candidateRoutes =
      validationIndex.dynamicByMethodAndSegment[method][firstSegment] ?? EMPTY_ROUTES;
    const result = findDynamicMatch(candidateRoutes, pathToCheck);
    if (result) return result;
  }

  return findDynamicMatch(validationIndex.dynamicCatchAllByMethod[method], pathToCheck);
};
