import Joi from "joi";
import { MatchFunction } from "path-to-regexp";

export type HTTPMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface CompiledRoute {
  path: string;
  schema: Joi.Schema;
  matcher: MatchFunction<Record<string, any>>;
}

export interface ValidationIndexStats {
  totalPaths: number;
  totalMethodValidators: number;
  staticMethodValidators: number;
  dynamicMethodValidators: number;
  byMethod: Readonly<Record<HTTPMethod, number>>;
}

export interface ValidationIndex {
  readonly staticByMethod: Readonly<
    Record<HTTPMethod, Readonly<Record<string, Joi.Schema>>>
  >;
  readonly dynamicByMethodAndSegment: Readonly<
    Record<HTTPMethod, Readonly<Record<string, ReadonlyArray<CompiledRoute>>>>
  >;
  readonly dynamicCatchAllByMethod: Readonly<
    Record<HTTPMethod, ReadonlyArray<CompiledRoute>>
  >;
  readonly validatorPaths: ReadonlySet<string>;
  readonly stats: Readonly<ValidationIndexStats>;
}
